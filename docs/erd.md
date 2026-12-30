# Entity Relationship Diagram (final as-built)

Mirrors `db/schema.sql` after the final-week changes. Detailed notes are in [database-design.md](database-design.md).

## Relationships

```mermaid
erDiagram
  USER ||--o{ APPOINTMENT : "clinician_id"
  USER ||--o{ ENCOUNTER : "clinician_id"
  USER ||--o{ AUDIT_EVENT : "actor_id"
  PATIENT ||--o{ APPOINTMENT : "patient_id"
  APPOINTMENT ||--o| ENCOUNTER : "appointment_id unique"
  ENCOUNTER ||--o| VITALS : "encounter_id unique"

  USER {
    text id PK
    text name
    text email UK
    text role
    boolean active
  }
  PATIENT {
    uuid id PK
    text mrn UK
    text first_name
    text last_name
    date date_of_birth
    text sex
    text phone
    text email
    boolean is_synthetic
  }
  APPOINTMENT {
    uuid id PK
    uuid patient_id FK
    text clinician_id FK
    timestamptz start_at
    timestamptz end_at
    text status
    text reason
    text created_by
  }
  ENCOUNTER {
    uuid id PK
    uuid appointment_id FK "UNIQUE"
    text clinician_id FK
    text notes
  }
  VITALS {
    uuid id PK
    uuid encounter_id FK "UNIQUE"
    int heart_rate_bpm
    int systolic_mmhg
    int diastolic_mmhg
    numeric temperature_c
    int spo2_percent
  }
  AUDIT_EVENT {
    bigserial id PK
    timestamptz at
    text actor_id FK
    text actor_role
    text action
    text entity_type
    text entity_id
    jsonb detail
  }
```

`user`, `session`, `account` and `verification` are Better Auth tables. `encounters` deliberately has no patient reference: the patient is reached through `appointments`. `encounters (appointment_id, clinician_id)` references `appointments (id, clinician_id)`.

## Key constraints

| Constraint | Table | Purpose |
| --- | --- | --- |
| `appt_time_order` CHECK | appointments | End must follow start |
| `appt_no_clinician_overlap` EXCLUDE gist | appointments | One active appointment per clinician per overlapping range; half-open so adjacent slots are allowed |
| `appt_no_patient_overlap` EXCLUDE gist | appointments | A patient cannot be in two active overlapping appointments |
| `appt_id_clinician_key` UNIQUE (id, clinician_id) | appointments | Target of the encounter composite FK |
| `encounters_appointment_clinician_fkey` | encounters | Encounter clinician must equal appointment clinician |
| `mrn` UNIQUE | patients | Unique patient number |
| `appointment_id` UNIQUE | encounters | One encounter per appointment |
| `encounter_id` UNIQUE | vitals | One vitals record per encounter |
| Vitals range CHECKs | vitals | Plausible values |
| `role` CHECK | user | Three staff roles |
| Triggers `audit_events_no_change`, `audit_events_no_truncate` + revoked privileges | audit_events | Append-only audit trail |

## Resolved differences from the proposal's initial ERD

| Proposal | Final |
| --- | --- |
| `encounters` has no `patient_id` | `encounters.patient_id` dropped; patient derived through appointment |
| Composite FK encounter/appointment clinician | Implemented as `encounters_appointment_clinician_fkey` |
| `audit_events` append-only table | Implemented with triggers, revoked privileges and admin-only read endpoint |
| `staff_users`, `auth_sessions` | Better Auth tables |
| `patients.patient_number` | `patients.mrn` |
| Appointment status `booked / confirmed / cancelled / completed` | `scheduled / completed / cancelled` (needs PM confirmation) |
| Vitals as columns on `encounters` | Separate `vitals` table (kept from first week) |
