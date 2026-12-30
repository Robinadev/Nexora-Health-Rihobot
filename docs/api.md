# API Reference

All application endpoints are JSON under `/api` in the same Next.js app. Every endpoint is wrapped by `route(roles, handler)` in `lib/api.ts`.

Common behaviour:

- Authentication: Better Auth session cookie. Missing/invalid session → `401 {"error":"Not signed in"}`.
- Role allow-list: role not permitted → `403 {"error":"Your role cannot perform this action"}`.
- Mutating methods (POST/PUT/PATCH/DELETE) require `Content-Type: application/json`, otherwise `415`.
- Request bodies are validated with Zod; failures → `400` with the first issue message.
- Validation errors from the database constraint mapper use precise statuses: overlap `409`, unique `409`, missing foreign record `400`, CHECK violation `400`.
- Responses carry `Cache-Control: no-store`.

## Staff and sessions

Better Auth mounts its own handlers at `/api/auth/[...all]` (sign-in, sign-out, session). The app never re-implements them.

| Method | Path | Roles | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/staff` | administrator | - | `200` array of `{ id, name, email, role, active }` |
| POST | `/api/staff` | administrator | `{ name, email, password(10-128), role }` | `201` staff row + audit `staff.created`; deletes the Better Auth user if the role update fails |
| PATCH | `/api/staff/:id` | administrator | `{ role?, active? }` (at least one) | `200` updated staff row + audit `staff.updated`; deactivating removes the user's sessions; an administrator cannot deactivate or demote themselves (`400`) |

## Patients

| Method | Path | Roles | Input | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/patients?q=&limit=` | receptionist, clinician | `q` prefix search over last name, first name, MRN (max 100 chars, up to 3 tokens); `limit` 1-100 (default 25) | `200` patient rows visible to the caller (clinician: only patients with an own appointment) |
| POST | `/api/patients` | receptionist | `{ firstName, lastName, dateOfBirth(YYYY-MM-DD, not future), sex(female|male|other), phone?, email? }` | `201` patient row with generated MRN + audit `patient.created` |
| GET | `/api/patients/:id` | receptionist, clinician | - | `200` patient row (`404` if not visible; clinicians 404 for patients without own appointment) |
| PATCH | `/api/patients/:id` | receptionist | Same schema as POST | `200` updated patient row + audit `patient.updated`; MRN unchanged |

## Appointments

| Method | Path | Roles | Input | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/appointments?from=&to=&status=&clinicianId=&patientId=&limit=` | receptionist, clinician | ISO dates; `limit` 1-500 (default 100). Clinicians are always filtered to own appointments; receptionist rows never include encounter information | `200` appointment rows with patient and clinician names |
| POST | `/api/appointments` | receptionist | `{ patientId(uuid), clinicianId, startAt(ISO with offset, not in past), durationMinutes(5-240), reason? }` | `201` appointment + audit `appointment.created`. Conflicts: `409` naming the clinician or patient overlap; unknown clinician/patient `400` |
| PATCH | `/api/appointments/:id` | receptionist, clinician | `{ action: 'reschedule', startAt, durationMinutes? }` (receptionist only) · `{ action: 'cancel' }` (receptionist only) · `{ action: 'complete' }` (assigned clinician only, appointment must have started) | `200` updated appointment + audit `appointment.rescheduled` / `appointment.cancelled` / `appointment.completed`. Clinician acting on another clinician's appointment → `404`; wrong state → `409` |
| GET | `/api/clinicians` | receptionist | - | `200` array of active clinicians `{ id, name }` |

## Encounters and vitals

| Method | Path | Roles | Input | Response |
| --- | --- | --- | --- | --- |
| PUT | `/api/appointments/:id/encounter` | clinician (assigned) | `{ notes(max 10000), vitals?: { heartRateBpm?, systolicMmhg?, diastolicMmhg?, temperatureC?, spo2Percent?, weightKg?, heightCm? } }` | `200` `{ encounter, vitals }`. Creates or updates in place; writes audit `encounter.saved` in the same transaction. Not completed → `409`; not own appointment → `404`; out-of-range vitals → `400` |
| GET | `/api/appointments/:id/encounter` | clinician (assigned) | - | `200` `{ appointment, encounter | null, vitals | null }` |
| GET | `/api/encounters?limit=` | clinician | `limit` 1-200 (default 50) | `200` own encounters joined to appointment and patient (`patientMrn`, name, `startAt`) |

## Audit trail

| Method | Path | Roles | Input | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/audit?entityType=&action=&limit=` | administrator | `limit` 1-500 (default 100) | `200` newest-first rows `{ id, at, actorName, actorRole, action, entityType, entityId, detail }` |

Audit actions: `patient.created`, `patient.updated`, `appointment.created`, `appointment.rescheduled`, `appointment.cancelled`, `appointment.completed`, `encounter.saved`, `staff.created`, `staff.updated`.

## Error shape

Errors are returned as `{ "error": "<message>" }` with the HTTP status described above. Unhandled server errors return `500` with a generic message; details stay in server logs.

## Pages (not JSON)

| Path | Roles | Purpose |
| --- | --- | --- |
| `/sign-in` | public | Staff sign-in |
| `/appointments` | receptionist, clinician | Booking board / own schedule |
| `/patients` | receptionist, clinician | Patient search, registration, edit (receptionist) |
| `/schedule` | clinician | Own appointments with encounter entry |
| `/staff` | administrator | Staff and roles |
| `/audit` | administrator | Audit log, newest 200 rows (UTC) |
