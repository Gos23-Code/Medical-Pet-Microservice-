# Pub/Sub de Medical para el microservicio de notificaciones

> Para: equipo de `notification-microservice-pubsub`.
> Revisado el 25 de noviembre de 2026 contra GCP (proyecto `project-ea0d4de8-cedf-4542-8fa`) y contra el código de Medical (`main`).
> Resumen: los 7 temas de Medical y sus 7 suscripciones existen. Hay eventos declarados que Medical nunca publica, uno que va por un tema que no le corresponde, y faltan temas para alergias, esterilización y desparasitación.

## 1. Cómo publica Medical

Todo evento llega con el mismo sobre (contrato compartido §4.1):

```json
{
  "eventType": "VACCINE_APPLIED",
  "userId": "uuid-del-dueño o null",
  "recipient": null,
  "payload": { "...": "..." },
  "occurredAt": "2026-11-25T10:00:00.000Z",
  "metadata": { "version": "1.0", "source": "medical-pet-backend", "veterinaryId": "uuid o null", "correlationId": "uuid" }
}
```

Reglas que notificaciones puede dar por ciertas:

- **Destinatario:** siempre es el **dueño de la mascota**, resuelto por Medical en Pets. Nunca sale del body.
- **Dueño sin cuenta** (`claimStatus = UNCLAIMED`): `userId = null` y `recipient = { name, email, phone }`.
- **Sin destinatario:** si no hay `userId` ni `recipient.email` / `recipient.phone`, Medical **no publica**.
- **Clínica:** si el acto lo hizo una clínica, `payload.veterinaryId`, `payload.veterinaryName` y `metadata.veterinaryId` vienen llenos. Si lo hizo el dueño, van en `null`.
- **Fallos:** si Pub/Sub falla, la API de Medical igual responde bien. Un evento perdido solo deja rastro en los logs de Medical.

## 2. Temas y suscripciones que existen hoy en GCP

Todas las suscripciones son **pull**, con `ackDeadline` de 10 s.

| Tema | Suscripción | Estado en Medical |
|---|---|---|
| `medical-pet-visits` | `sub-notificaciones-visits` | En uso |
| `medical-pet-vaccine` | `sub-notificaciones-vaccine` | En uso |
| `medical-pet-treatments` | `sub-notificaciones-treatments` | En uso (incluye `MEDICATION_ADDED`, ver §4) |
| `medical-pet-surgery` | `sub-notificaciones-surgery` | En uso |
| `medical-pet-lab-test` | `sub-notificaciones-lab-test` | En uso (solo `LAB_TEST_CREATED`) |
| `medical-pet-weight-record` | `sub-notificaciones-weight` | En uso |
| `medical-pet-medications` | `sub-notificaciones-medications` | **Existe pero Medical no publica nada aquí** |

Los demás temas del proyecto (`user-*`, `pet-*`, `calendar-event`, `container-analysis-*`) no son de Medical.

## 3. Eventos por tema: qué publica Medical y cuándo

**Publicado** = alguna ruta lo envía hoy. **No publicado** = el método existe en el código, pero ninguna ruta lo llama. Notificaciones puede tener su handler, pero el evento no llegará.

### `medical-pet-visits`

| Evento | Estado | Cuándo | Campos del payload |
|---|---|---|---|
| `VISIT_SCHEDULED` | Publicado | `POST /api/visits` | veterinaryId, veterinaryName, visitId, petId, userId, scheduledDate, reason, veterinarian |
| `VISIT_DUE_REMINDER` | Publicado | Cron `/api/cron/visit-reminders` | veterinaryId, veterinaryName, visitId, petId, userId, scheduledDate, reason, veterinarian, reminderType |
| `VISIT_OVERDUE_REMINDER` | Publicado | Cron `/api/cron/visit-reminders` | mismos campos que `VISIT_DUE_REMINDER` |
| `VISIT_COMPLETED` | No publicado | — | veterinaryId, veterinaryName, visitId, petId, userId, diagnosis, prescriptions, notes, completedAt |

### `medical-pet-vaccine`

| Evento | Estado | Cuándo | Campos del payload |
|---|---|---|---|
| `VACCINE_APPLIED` | Publicado | `POST /api/vaccines` | veterinaryId, veterinaryName, vaccineId, petId, userId, name, batch, applicationDate, nextDoseDate, veterinarian |
| `VACCINE_DUE_REMINDER` | Publicado | Cron `/api/cron/vaccine-reminders` | veterinaryId, veterinaryName, petId, userId, vaccineName, dueDate, reminderSentAt, reminderType |
| `VACCINE_OVERDUE_REMINDER` | Publicado | Cron `/api/cron/vaccine-reminders` | mismos campos que `VACCINE_DUE_REMINDER` |
| `VACCINE_UPDATED` | **Ya no se publica** | Lo enviaba el `PUT` de vacunas, que ahora responde 405 (los actos se corrigen con versiones) | veterinaryId, veterinaryName, vaccineId, petId, userId, name, oldStatus, newStatus, changes, updatedAt |

### `medical-pet-treatments`

| Evento | Estado | Cuándo | Campos del payload |
|---|---|---|---|
| `TREATMENT_STARTED` | Publicado | `POST /api/treatments` | veterinaryId, veterinaryName, treatmentId, petId, userId, type, protocol, startedAt |
| `MEDICATION_ADDED` | Publicado | `POST /api/treatments/{id}/add-medication` | veterinaryId, veterinaryName, treatmentId, treatmentName, petId, userId, medicationId, name, dosage, frequency, duration, addedAt |
| `TREATMENT_UPDATED` | No publicado | — | veterinaryId, veterinaryName, treatmentId, petId, userId, progress, status, updatedAt |
| `TREATMENT_COMPLETED` | No publicado | — | veterinaryId, veterinaryName, treatmentId, petId, userId, outcome, completedAt |

### `medical-pet-surgery`

| Evento | Estado | Cuándo | Campos del payload |
|---|---|---|---|
| `SURGERY_SCHEDULED` | Publicado | `POST /api/surgery` | veterinaryId, veterinaryName, surgeryId, petId, userId, type, scheduledDate, veterinarian |
| `SURGERY_COMPLETED` | Publicado | `PATCH /api/surgery/{id}` cuando el estado pasa a `COMPLETED` | veterinaryId, veterinaryName, surgeryId, petId, userId, outcome, notes, completedAt |

### `medical-pet-lab-test`

| Evento | Estado | Cuándo | Campos del payload |
|---|---|---|---|
| `LAB_TEST_CREATED` | Publicado | `POST /api/lab` | veterinaryId, veterinaryName, labTestId, petId, userId, testType, results, veterinarian |
| `LAB_TEST_UPDATED` | No publicado | — | veterinaryId, veterinaryName, labTestId, petId, userId, updates |
| `LAB_TEST_RESULT_UPDATED` | No publicado | — | veterinaryId, veterinaryName, labTestId, petId, userId, result, isNormal, normalRange |
| `LAB_TEST_IS_NORMAL_CHECKED` | No publicado | — | veterinaryId, veterinaryName, labTestId, petId, userId, name, result, normalRange, isNormal |

### `medical-pet-weight-record`

| Evento | Estado | Cuándo | Campos del payload |
|---|---|---|---|
| `WEIGHT_RECORDED` | Publicado | `POST /api/weight` | veterinaryId, veterinaryName, weightId, petId, userId, weight, unit, recordedAt, notes |
| `WEIGHT_ALERT` | Publicado | `POST /api/weight`, cuando el cambio frente al peso anterior es grande | veterinaryId, veterinaryName, petId, userId, currentWeight, previousWeight, percentageChange, alertType, alertedAt |
| `WEIGHT_UPDATED` | No publicado | — | veterinaryId, veterinaryName, weightId, petId, userId, oldWeight, newWeight, unit, updatedAt, notes |

### `medical-pet-medications`

| Evento | Estado | Campos del payload |
|---|---|---|
| `MEDICATION_PRESCRIBED` | No publicado | veterinaryId, veterinaryName, medicationId, petId, userId, name, dosage, frequency, duration, prescribedAt |
| `MEDICATION_ADMINISTERED` | No publicado | veterinaryId, veterinaryName, medicationId, petId, userId, administeredBy, administeredAt, notes |
| `MEDICATION_UPDATED` | No publicado | veterinaryId, veterinaryName, medicationId, treatmentId, treatmentName, petId, userId, name, oldDosage, newDosage, oldFrequency, newFrequency, changeMessage, updatedAt |

## 4. Puntos a revisar en notificaciones

1. **`MEDICATION_ADDED` llega por `sub-notificaciones-treatments`, no por `medications`.** Si el handler está en la suscripción de medicación, nunca lo recibe.
2. **La suscripción `sub-notificaciones-medications` está vacía.** Hoy ningún evento de Medical llega por ahí.
3. **`VACCINE_UPDATED` dejó de enviarse.** Las ediciones ahora son correcciones con versión y por ahora no generan evento.
4. **Los eventos "no publicados" de §3** no deben contarse como funcionalidad activa en las pruebas de notificaciones.

## 5. Lo nuevo: temas y suscripciones

> Estado (26 nov 2026): temas y suscripciones creados en GCP y verificados. Medical publica, en POST, PUT y PATCH (nunca en GET): `ALLERGY_ADDED_BY_CLINIC` / `ALLERGY_ADDED_BY_OWNER`, `ALLERGY_CONFIRMED`, `NEUTERING_CONFIRMED` / `NEUTERING_UPDATED_BY_OWNER` y `DEWORMING_APPLIED_BY_CLINIC` / `DEWORMING_APPLIED_BY_OWNER`. El destinatario es el dueño en todos los casos. `ALLERGY_ADDED_BY_OWNER` sigue pendiente (requiere la lista de clínicas con acceso, que tiene Veterinary).

Medical ya guarda alergias, esterilización y desparasitación, pero todavía **no publica eventos** de estos datos. La propuesta de abajo es el contrato para implementarlos. Los nombres siguen el patrón de los existentes.

| Tema nuevo | Suscripción nueva | Eventos | Destinatario |
|---|---|---|---|
| `medical-pet-allergies` | `sub-notificaciones-allergies` | `ALLERGY_ADDED_BY_CLINIC`, `ALLERGY_CONFIRMED`, `ALLERGY_ADDED_BY_OWNER` (implementado), `ALLERGY_SEVERE_ALERT` (pendiente) | Dueño (los dos primeros); clínicas con acceso (el tercero, ver nota) |
| `medical-pet-clinical-profile` | `sub-notificaciones-clinical-profile` | `NEUTERING_CONFIRMED` | Dueño |
| `medical-pet-dewormings` | `sub-notificaciones-dewormings` | `DEWORMING_APPLIED_BY_CLINIC` | Dueño |

Payloads propuestos (además de `veterinaryId` y `veterinaryName`):

| Evento | Campos |
|---|---|
| `ALLERGY_ADDED_BY_CLINIC` | allergyId, petId, userId, allergen, category, severity, reaction, recordedAt |
| `ALLERGY_CONFIRMED` | allergyId, petId, userId, allergen, severity, confirmedAt |
| `ALLERGY_SEVERE_ALERT` | allergyId, petId, allergen, severity, recordedAt |
| `NEUTERING_CONFIRMED` | petId, userId, neuteredStatus, neuteredAt, confirmedAt |
| `DEWORMING_APPLIED_BY_CLINIC` | dewormingId, petId, userId, kind (`INTERNAL`/`EXTERNAL`), product, applicationDate |

Notas:

- **`ALLERGY_SEVERE_ALERT` (alergia grave, pendiente):** el destinatario son las clínicas con acceso a la mascota, no el dueño. Medical no tiene esa lista; la tiene Veterinary. Hay que decidir si notificaciones la consulta a Veterinary o si este evento se deja para después.
- **Sin recordatorios de desparasitación:** se decidió guardar solo la fecha de la última dosis, sin próxima dosis. Por eso no hay `DEWORMING_DUE_SOON` ni `DEWORMING_OVERDUE`.
- **Correcciones de actos** (`POST .../corrections`): hoy no generan evento. Si se quiere avisar al dueño de una corrección, haría falta un tema aparte, por ejemplo `medical-pet-clinical-corrections`. Queda como decisión abierta.

Comandos para crear los recursos (mismo tipo pull y `ackDeadline` que los existentes):

```bash
gcloud pubsub topics create medical-pet-allergies
gcloud pubsub topics create medical-pet-clinical-profile
gcloud pubsub topics create medical-pet-dewormings

gcloud pubsub subscriptions create sub-notificaciones-allergies --topic=medical-pet-allergies --ack-deadline=10
gcloud pubsub subscriptions create sub-notificaciones-clinical-profile --topic=medical-pet-clinical-profile --ack-deadline=10
gcloud pubsub subscriptions create sub-notificaciones-dewormings --topic=medical-pet-dewormings --ack-deadline=10
```

## 5 bis. Campo `source` y correcciones (27 nov 2026)

- **`metadata.actorType`** (`USER`, `VETERINARY` o `SYSTEM`) y **`metadata.actorId`** están en todos los eventos desde la versión `1.1` del sobre. Con eso se calcula `origin_app`: `VETERINARY` → `MyAnimaLogVet`; `USER` y `SYSTEM` → `MyAnimaLog`.
- **`payload.originApp`** está en todos los eventos: `MyAnimaLogVet` si la acción la hizo una clínica, `MyAnimaLog` si la hizo el dueño. Úsalo para guardar el origen en la BD de notificaciones.
- **`payload.source`** está en todos los eventos: `CLINIC` si lo hizo una clínica, `OWNER` si lo hizo el dueño. Con eso el mensaje puede decir "tu veterinaria cambió…" o "registraste…". `veterinaryName` puede venir vacío: en ese caso usa "tu veterinaria".
- **Correcciones** (POST `.../corrections`): cada cambio notifica al dueño, lo haga el dueño o la clínica. Tipos y temas:

| Recurso | Tema | Tipo |
|---|---|---|
| Vacunas | `medical-pet-vaccine` | `VACCINE_UPDATED` |
| Visitas | `medical-pet-visits` | `VISIT_UPDATED` |
| Tratamientos | `medical-pet-treatments` | `TREATMENT_UPDATED` |
| Medicación | `medical-pet-medications` | `MEDICATION_UPDATED` |
| Laboratorio | `medical-pet-lab-test` | `LAB_TEST_UPDATED` |
| Cirugías | `medical-pet-surgery` | `SURGERY_UPDATED` |
| Peso | `medical-pet-weight-record` | `WEIGHT_UPDATED` |
| Alergias | `medical-pet-allergies` | `ALLERGY_CORRECTED` |
| Desparasitación | `medical-pet-dewormings` | `DEWORMING_CORRECTED` |

  Payload de la corrección: `petId`, `recordId`, `table`, `version`, `reason`, `changedFields` (nombres de los campos, no valores), `changedAt`, `source` y datos de la clínica.
- Los eventos `DEWORMING_APPLIED_BY_OWNER`, `NEUTERING_UPDATED_BY_OWNER` y `ALLERGY_ADDED_BY_OWNER` ya se publican cuando el dueño actúa.

## 6. Orden sugerido

1. Notificaciones revisa los puntos de §4 (sobre todo `MEDICATION_ADDED`).
2. Se acuerdan los nombres y payloads de §5.
3. Se crean los temas y suscripciones.
4. Medical implementa los publishers nuevos.
5. Notificaciones agrega sus handlers y se prueba de punta a punta.

## 7. Columna para distinguir el origen (base de datos de notificaciones)

Para saber si una notificación vino de MyAnimaLog (dueño) o de MyAnimaLogVet (clínica), agrega una columna a la tabla `notifications`. Se ejecuta en su base de datos (Supabase `Notification-Pet-Database`), no en Medical:

```sql
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS origin_app text
  CHECK (origin_app IN ('MyAnimaLog', 'MyAnimaLogVet'));
```

Regla de llenado: al guardar cada notificación, copiar `payload.originApp` del evento a `origin_app`.

- `originApp = "MyAnimaLogVet"` → `origin_app = 'MyAnimaLogVet'` (la clínica lo hizo).
- `originApp = "MyAnimaLog"` → `origin_app = 'MyAnimaLog'` (lo hizo el dueño).
- Si el evento no trae `originApp` (mensajes de versiones anteriores), dejar `origin_app` en `NULL`.

Las filas que ya existen quedan en `NULL`. No hace falta un backfill: no se puede saber su origen con certeza.
