# Medical Pet Backend

API REST del núcleo clínico de **Medical Pet**: historia clínica veterinaria, vacunas, visitas, tratamientos, medicación, cirugías, laboratorios, control de peso, alergias, esterilización y desparasitación. Publica eventos de dominio a Google Cloud Pub/Sub que consume el servicio de notificaciones.

Un mismo endpoint atiende a dos tipos de usuario: el **dueño** de la mascota (app MyAnimaLog) y la **clínica** (app MyAnimaLogVet). El tipo de usuario lo define el token, nunca el body.

## Stack

- Next.js 16 (App Router), TypeScript estricto, Node 22
- Supabase (Postgres) con service role key
- Google Cloud Pub/Sub
- JWT RS256 validado con `jose` contra el JWKS del User service
- Jest 30 + ts-jest
- Docker (`node:22-alpine`) y Google Cloud Run

## Arquitectura

Clean Architecture por módulo: `app/api/**/route.ts` (HTTP) → casos de uso (`src/application`) → puertos (`src/domain/repositories`) → adaptadores (`src/infrastructure`: Supabase, Pub/Sub, clientes HTTP de Pets y Veterinary).

Autorización (`src/infrastructure/auth/clinical-access.ts`): el dueño actúa sobre sus mascotas (o las compartidas con rol EDITOR o VIEWER, según Pets); la clínica según su permiso en Veterinary. Si Pets o Veterinary no responden, la respuesta es **503**, nunca un acceso concedido.

## Endpoints principales

| Módulo | Rutas |
|---|---|
| Visitas | `/api/visits`, `/api/visits/[id]`, `/api/visits/[id]/corrections` |
| Vacunas | `/api/vaccines`, `/api/vaccines/[id]/corrections` |
| Tratamientos y medicación | `/api/treatments`, `/api/treatments/[id]/add-medication`, `/api/medications/[id]` |
| Cirugías | `/api/surgery`, `/api/surgery/[id]` (estado del ciclo de vida) |
| Laboratorio | `/api/lab` |
| Peso | `/api/weight` |
| Documentos (solo clínica) | `/api/documents`, `/api/documents/[id]` |
| Alergias | `/api/allergies`, `/api/allergies/[id]/confirm`, `/api/allergies/[id]/corrections` |
| Desparasitación | `/api/dewormings`, `/api/dewormings/[id]/corrections` |
| Perfil clínico | `/api/pets/[petId]/clinical-profile` |
| Resumen clínico | `/api/pets/[petId]/clinical-summary` |
| Cron (clave interna) | `/api/cron/visit-reminders`, `/api/cron/vaccine-reminders` |

Reglas generales:

- **Actos clínicos no se sobrescriben.** `PUT`/`PATCH` de campos responden 405. Una corrección es `POST .../corrections` con `reason` obligatorio; crea una versión y la auditoría en una sola transacción.
- **Mismo lado:** el dueño corrige sus propios registros; la clínica, los de su clínica emisora.
- **Errores** con formato `{ timestamp, status, error, message, code }`.

Detalle completo de cada endpoint: `MEDICAL_ENDPOINTS_Y_BODIES.md` y `FRONTEND_DATOS_CLINICOS.md`.

## Base de datos

Migraciones SQL en `db/scripts/`, aplicadas a mano en Supabase y en orden:

1. `001` a `004`: esquema base, autoría, auditoría y alineación con el mockup.
2. `005_integridad_actos.sql`: versiones de actos, función `apply_clinical_correction`, RLS.
3. `006_datos_clinicos_mascota.sql`: perfil clínico, alergias y desparasitaciones.
4. `007_desparasitacion_sin_proxima_dosis.sql`: quita la próxima dosis de desparasitación.

Las tablas clínicas tienen RLS activo; el backend escribe con la service role key.

## Eventos (Pub/Sub)

Cada evento usa el sobre común (`CONTRATOS_COMPARTIDOS.md` §4.1). La metadata incluye `version` `1.1`, `actorType` (`USER`, `VETERINARY`, `SYSTEM`) y `actorId`, y el payload incluye `source` y `originApp` (`MyAnimaLog` o `MyAnimaLogVet`).

- Se publica en escrituras (POST, PUT, PATCH). Los GET no publican.
- El destinatario es el dueño de la mascota, resuelto en Pets. Nunca sale del body.
- Si Pub/Sub falla, la respuesta HTTP sigue siendo exitosa.

Temas y eventos: `NOTIFICACIONES_PUBSUB_DESDE_MEDICAL.md`. Actores en eventos: `ACTOR_TYPE_EN_EVENTOS.md`.

## Variables de entorno

| Variable | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente Supabase (la anon key solo como respaldo) |
| `SUPABASE_SERVICE_ROLE_KEY` | Escrituras con RLS (secreta, solo runtime) |
| `JWT_JWKS_URI` | JWKS del User service para validar tokens |
| `PETS_SERVICE_URL`, `VETERINARY_SERVICE_URL` | Servicios internos |
| `INTERNAL_API_KEY` | Llamadas internas y cron |
| `GOOGLE_CLOUD_PROJECT` | Proyecto de Pub/Sub |

No se guardan secretos en el repo. `.env.local` está en `.gitignore`.

## Desarrollo local

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # tests
npx tsc --noEmit     # tipos
```

Para pruebas sin servicios reales: `node scripts/dev-auth/stub-services.mjs` (JWKS, Pets y Veterinary simulados en el puerto 8099).

## Pruebas

- 78 suites y 720 pruebas: reglas de negocio, casos de uso, repositorios, manejadores HTTP y publicadores de eventos.
- Colección de Postman en `postman/`, con el environment correspondiente. Requiere un environment con `baseUrl`, `user_url`, `owner_email`, `owner_password`, `clinic_owner`, `clinic_password` y `veterinaryId`.

## Despliegue

Google Cloud Run. Usar una etiqueta fija por versión (por ejemplo, el hash del commit) en lugar de `latest`. Las variables de entorno se actualizan con `--update-env-vars`, no con `--set-env-vars`, para no borrar las existentes.

## Documentación

- `AGENTS.md`: guía técnica y fuente de verdad del proyecto.
- `CONTRATOS_COMPARTIDOS.md`: contratos entre los servicios (JWT, sobre de eventos, API interna).
- `MEDICAL_ENDPOINTS_Y_BODIES.md`: endpoints y bodies.
- `CIRUGIAS_ESTADOS_Y_OUTCOME.md`: estados de cirugías.
- `FRONTEND_DATOS_CLINICOS.md`: guía para la app del dueño y el panel de la clínica.
- `NOTIFICACIONES_PUBSUB_DESDE_MEDICAL.md`: temas y eventos para el servicio de notificaciones.
- `ACTOR_TYPE_EN_EVENTOS.md`: campos `actorType` y `actorId`.
- `PETS_REQUERIMIENTOS_DESDE_MEDICAL.md`, `VETERINARY_REQUERIMIENTOS_DESDE_MEDICAL.md`: requerimientos para otros equipos.
