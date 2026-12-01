# Datos clínicos de la mascota: guía para el frontend

> Para: app del dueño (móvil) y panel de la clínica (web).
> Alcance: alergias, estado de esterilización y desparasitación. Todo lo que aquí aparece ya está en el backend de Medical.

## 1. Token: quién es quién

Medical decide el rol con el token, no con la ruta ni con el body:

| Token | Claim `ctx` | Actor | Qué hace |
|---|---|---|---|
| Login del dueño | `USER` | Dueño (o editor de la mascota) | Registra, lee y corrige lo suyo |
| Token de clínica | `VETERINARY` | Empleado de la clínica | Lo anterior, más confirmar alergias y registrar con estado `CONFIRMED` |

Para obtener el token de clínica:

1. Login con la cuenta del empleado (`POST /auth/local`).
2. Con ese token base, `POST /auth/context/veterinary/{veterinaryId}`. La respuesta trae el token de clínica.

Importante: si una clínica usa el token base sin ese paso, Medical lo trata como dueño. Siempre usa el token de contexto en las pantallas de la clínica.

Todas las rutas van con `Authorization: Bearer <token>`.

## 2. Alergias

### Ver alergias y estado general
`GET /api/allergies?petId={petId}` — dueño o clínica.

```json
{
  "petId": "uuid",
  "allergyStatus": "UNKNOWN | NONE_KNOWN | HAS_ALLERGIES",
  "allergies": [
    {
      "id": "uuid",
      "allergen": "Penicilina",
      "category": "DRUG",
      "reaction": "Urticaria",
      "severity": "SEVERE",
      "status": "SUSPECTED | CONFIRMED | RESOLVED | ENTERED_IN_ERROR",
      "source": "OWNER | CLINIC",
      "isActive": true,
      "confirmedBy": { "userId": "uuid", "veterinaryId": "uuid|null", "at": "ISO" },
      "correctionCount": 0
    }
  ]
}
```

`allergyStatus` es `HAS_ALLERGIES` cuando hay alergias activas, aunque se haya declarado `NONE_KNOWN`. Muestra "Alergias sin preguntar" cuando sea `UNKNOWN`. Nunca muestres "sin alergias" en ese caso.

### Registrar alergia
`POST /api/allergies` — dueño o clínica (la clínica necesita permiso de escritura clínica).

```json
{
  "petId": "uuid",
  "allergen": "Penicilina",
  "category": "DRUG | FOOD | ENVIRONMENT | OTHER",
  "severity": "MILD | MODERATE | SEVERE",
  "reaction": "Urticaria",
  "notes": "opcional"
}
```

Respuesta `201`: `{ "id": "uuid", "status": "SUSPECTED" }` si la registró el dueño, o `"CONFIRMED"` si la registró la clínica. `category` es opcional (por defecto `OTHER`); `allergen` y `severity` son obligatorios.

### Confirmar alergia (solo clínica)
`POST /api/allergies/{id}/confirm` — body opcional `{ "reason": "texto" }`.

Respuesta `201`: `{ "version": 1, "allergyId": "uuid" }`. Solo confirma alergias que declaró el dueño y que siguen en `SUSPECTED`. El dueño no puede confirmar lo suyo: esa respuesta es correcta, no un error de la app.

### Corregir alergia (con motivo)
`POST /api/allergies/{id}/corrections`

```json
{ "reason": "mínimo 5 caracteres", "reaction": "Edema facial", "status": "RESOLVED" }
```

Campos que se pueden corregir: `allergen`, `category`, `reaction`, `severity`, `status`, `notes`. `status` acepta `SUSPECTED`, `RESOLVED` o `ENTERED_IN_ERROR`. El valor `CONFIRMED` no se envía aquí, porque la confirmación tiene su propio endpoint.

Respuesta `201`: `{ "version": 1, "recordId": "uuid" }`. La alergia original no cambia; la app debe mostrar el valor corregido (ver §5).

`GET /api/allergies/{id}/corrections` devuelve la lista de versiones, de la más antigua a la más nueva.

## 3. Estado general y esterilización

### Ver
`GET /api/pets/{petId}/clinical-profile` — dueño o clínica.

```json
{
  "petId": "uuid",
  "allergyStatus": "UNKNOWN | NONE_KNOWN | HAS_ALLERGIES",
  "neutered": {
    "status": "YES | NO | UNKNOWN",
    "at": "YYYY-MM-DD | null",
    "source": "OWNER | CLINIC | null",
    "confirmedByEmployeeId": "uuid | null",
    "confirmedAt": "ISO | null"
  }
}
```

### Cambiar
`PUT /api/pets/{petId}/clinical-profile` — dueño o clínica. Envía solo lo que cambia.

```json
{
  "allergyStatus": "UNKNOWN | NONE_KNOWN",
  "neuteredStatus": "YES | NO | UNKNOWN",
  "neuteredAt": "YYYY-MM-DD"
}
```

- `neuteredAt` solo se acepta con `neuteredStatus = YES`. No puede ser futura ni anterior al nacimiento de la mascota.
- Si la clínica escribe la esterilización, queda confirmada (`confirmedByEmployeeId`). Si el dueño la cambia después, la confirmación se borra.
- `allergyStatus` no acepta `HAS_ALLERGIES`: ese valor sale del servidor.
- No puedes poner `NONE_KNOWN` si hay alergias activas (409 `ACTIVE_ALLERGIES_EXIST`).

## 4. Desparasitación

Solo se guarda la fecha de la última dosis. No hay próxima dosis ni estados de vencimiento: el intervalo depende del producto.

### Ver
`GET /api/dewormings?petId={petId}` — dueño o clínica.

```json
{
  "petId": "uuid",
  "dewormings": {
    "INTERNAL": { "registered": true, "lastApplicationDate": "2026-10-01" },
    "EXTERNAL": { "registered": false, "lastApplicationDate": null }
  },
  "items": [
    {
      "id": "uuid",
      "kind": "INTERNAL",
      "product": "Drontal",
      "activeIngredient": null,
      "dose": "1 tableta",
      "weightKg": 4.2,
      "applicationDate": "2026-10-01",
      "status": "ACTIVE | ENTERED_IN_ERROR",
      "source": "OWNER | CLINIC",
      "correctionCount": 0
    }
  ]
}
```

### Registrar
`POST /api/dewormings` — dueño o clínica.

```json
{
  "petId": "uuid",
  "kind": "INTERNAL | EXTERNAL",
  "product": "Drontal",
  "applicationDate": "YYYY-MM-DD",
  "activeIngredient": "opcional",
  "dose": "opcional",
  "weightKg": 4.2,
  "notes": "opcional"
}
```

Respuesta `201`: `{ "id": "uuid" }`. `applicationDate` no puede ser futura; `weightKg` va de 0 a 200.

### Corregir o anular
`POST /api/dewormings/{id}/corrections` — con `reason` (mínimo 5 caracteres). Para anular una dosis registrada por error, envía `"status": "ENTERED_IN_ERROR"`. `GET /api/dewormings/{id}/corrections` devuelve las versiones.

## 5. Mostrar valores corregidos

Las lecturas de alergias y dosis devuelven el registro original. Cada acto corregido también trae `correctionCount` y, en las lecturas de actos anteriores (vacunas, visitas, etc.), `correctedValues`. Usa `correctedValues` cuando la clave exista; si no, usa el campo original. La fila original nunca se modifica.

## 6. Resumen clínico (pantalla de recepción y prevención)

`GET /api/pets/{petId}/clinical-summary` — dueño o clínica. En `data` trae `allergyStatus`, `allergies` (solo las activas), `neutered` y `prevention` (el mismo formato de `dewormings` de §4).

## 7. Aviso al agregar medicación (solo clínica)

`POST /api/treatments/{id}/add-medication` devuelve `allergyWarnings`:

- `[]` si no hay coincidencias.
- Lista de `{ allergyId, allergen, severity }` si el nombre de la medicación coincide con una alergia activa. Muestra la alerta, pero no bloquees la acción.
- `null` si no se pudo verificar. No lo tomes como "sin alergias".

## 8. Errores

Todos siguen el formato `{ "timestamp", "status", "error", "message", "code" }`.

| Código HTTP | `code` | Qué mostrar |
|---|---|---|
| 400 | `VALIDATION_ERROR` | El campo marcado en `message` está mal |
| 400 | `REASON_REQUIRED` | Pide el motivo (mínimo 5 caracteres) |
| 400 | `NOTHING_TO_UPDATE` | No hay cambios que guardar |
| 401 | `TOKEN_EXPIRED` | Renueva el token y repite la petición |
| 401 | `TOKEN_INVALID` | Vuelve a iniciar sesión |
| 403 | `OWNER_CANNOT_CONFIRM` | El dueño no confirma alergias |
| 403 | `USE_CONFIRM_ENDPOINT` | Usa la confirmación, no la corrección |
| 403 | `NOT_CLINIC_ACT` | Esa alergia la registró el dueño: la clínica no la corrige |
| 403 | `NO_ACCESS_TO_PET` | La clínica no tiene acceso a esa mascota |
| 403 | `PET_NOT_OWNED` | La mascota no es del usuario ni se la compartieron |
| 403 | `INSUFFICIENT_PERMISSION` | Falta el permiso de la clínica |
| 404 | `ALLERGY_NOT_FOUND` | La alergia no existe |
| 409 | `ALLERGY_NOT_SUSPECTED` | Ya fue confirmada o corregida |
| 409 | `ACTIVE_ALLERGIES_EXIST` | Hay alergias activas: no se puede marcar "sin alergias" |
| 503 | `EXTERNAL_SERVICE_UNAVAILABLE` | Servicio no disponible: reintenta más tarde |

## 9. Quién puede hacer qué

| Acción | Dueño | Clínica |
|---|---|---|
| Ver alergias, estado y esterilización | Sí | Sí |
| Registrar alergia | Sí (SUSPECTED) | Sí (CONFIRMED) |
| Confirmar alergia | No | Sí |
| Corregir alergia | Solo las suyas | Solo las de su clínica |
| Cambiar estado de alergias | Sí | Sí |
| Cambiar esterilización | Sí | Sí (queda confirmada) |
| Registrar desparasitación | Sí | Sí |
| Corregir desparasitación | Solo las suyas | Solo las de su clínica |

## 10. Pendiente

- **Gateway:** las rutas `/api/allergies/**`, `/api/dewormings/**`, `/api/pets/{id}/clinical-profile` y `/api/pets/{id}/clinical-summary` deben estar enrutadas hacia Medical antes de la regla de Pets. Hasta que se configure, las llamadas desde la app fallarán con 404.
- **Notificaciones:** estos cambios todavía no generan eventos de Pub/Sub.

## 11. Documentos clínicos (solo clínica)

Rutas: `GET /api/documents?petId=`, `POST /api/documents` (multipart), `GET /api/documents/{id}` (URL firmada de 10 min) y `DELETE /api/documents/{id}` (solo la clínica que lo subió). El dueño recibe 403.

Valores válidos de `documentType` (el panel debe usar exactamente estos):

`LABORATORIO`, `IMAGEN`, `CONSENTIMIENTO`, `FORMULA`, `CERTIFICADO`, `VACUNAS`, `PROTOCOLO`, `OTRO`

Cualquier otro valor, como `IMAGEN_DIAGNOSTICA`, responde 400.
