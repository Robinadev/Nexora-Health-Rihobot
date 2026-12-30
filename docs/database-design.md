# Database Design

PostgreSQL on Neon. The reference DDL is [`db/schema.sql`](../db/schema.sql); the Drizzle mapping is [`lib/db/schema.ts`](../lib/db/schema.ts). Better Auth owns `user`, `session`, `account` and `verification`; `user` carries two application columns (`role`, `active`).

## 1. Logical model

```mermaid
erDiagram
  USER ||--o{ APPOINTMENT : "clinician_id"
  USER ||--o{ ENCOUNTER : "clinician_id"
  USER ||--o{ AUDIT_EVENT : "actor_id"
  PATIENT ||--o{ APPOINTMENT : "patient_id"
  APPOINTMENT ||--o| ENCOUNTER : "appointment_id (unique)"
  APPOINTMENT ||--o{ ENCOUNTER : "(id, clinician_id) composite FK"
  ENCOUNTER ||--o| VITALS : "encounter_id (unique)"

  USER {
    text id PK
    text email UK
    text role "administrator|receptionist|clinician"
    boolean active
  }
  PATIENT {
    uuid id PK
    text mrn UK "NX-XXXXX"
    text first_name
    text last_name
    date date_of_birth
    text sex "female|male|other"
    text phone
    text email
    boolean is_synthetic
    text created_by
  }
  APPOINTMENT {
    uuid id PK
    uuid patient_id FK
    text clinician_id FK
    timestamptz start_at
    timestamptz end_at
    text status "scheduled|completed|cancelled"
    text reason
    text created_by
    UK (id, clinician_id)
  }
  ENCOUNTER {
    uuid id PK
    uuid appointment_id FK,UK
    text clinician_id FK
    text notes "patient derived via appointment"
    timestamptz created_at
  }
  VITALS {
    uuid id PK
    uuid encounter_id FK,UK
    int heart_rate_bpm
    int systolic_mmhg
    int diastolic_mmhg
    numeric temperature_c
    int spo2_percent
    numeric weight_kg
    numeric height_cm
    timestamptz recorded_at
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

## 2. Design decisions

| Decision | Reason |
| --- | --- |
| `encounters` has no `patient_id` | The patient is always the appointment's patient. Storing it twice allowed a second source of truth; it was dropped in the final week. |
| `appointments` has `UNIQUE (id, clinician_id)` and `encounters` has a composite FK to it | Makes it impossible at database level for an encounter to name a clinician other than the appointment's. |
| Overlap prevention via GiST exclusion constraints | Application checks race under concurrency; the constraint holds under 10 simultaneous booking attempts. Half-open ranges allow back-to-back appointments. |
| `audit_events` append-only by trigger + revoked privileges | UPDATE, DELETE and TRUNCATE raise `insufficient_privilege` (42501). Rows are written in the same transaction as the change, so a rolled back change leaves no audit row and a committed change always has one. |
| `audit_events.detail` is jsonb limited to identifiers/status values | Audit trail is not a copy of clinical content; names, phone, email and notes are never written to it. |
| `entity_id` is `text`, not a foreign key | Audit rows must survive deletion of the referenced row, and entity ids span uuid and text keyed tables. |
| Patient MRN generated as `NX-XXXXX` with retry on unique violation | Short, human-readable, no sequence table. |

## 3. Constraints reference

| Constraint | Table | Effect |
| --- | --- | --- |
| `appt_time_order` CHECK | appointments | `end_at > start_at` |
| `appt_no_clinician_overlap` EXCLUDE USING gist | appointments | No overlapping non-cancelled appointments per clinician |
| `appt_no_patient_overlap` EXCLUDE USING gist | appointments | No overlapping non-cancelled appointments per patient |
| `appt_id_clinician_key` UNIQUE | appointments | Target for the encounter composite FK |
| `encounters_appointment_clinician_fkey` FOREIGN KEY `(appointment_id, clinician_id)` | encounters | Encounter clinician must equal appointment clinician |
| `encounter_id` UNIQUE | vitals | One vitals row per encounter |
| Vitals CHECK ranges | vitals | HR 20-300, systolic 40-300, diastolic 20-200, temp 30-45, SpO2 50-100, weight 1-500, height 20-260 |
| `role` CHECK | user | Three staff roles only |
| `actor_role` CHECK, `jsonb_typeof(detail) = 'object'` | audit_events | Well-formed audit rows |
| `audit_events_no_change`, `audit_events_no_truncate` triggers | audit_events | Reject UPDATE, DELETE, TRUNCATE |

## 4. Indexes

- `patients`: lower(last_name) and lower(first_name) prefix indexes for search.
- `appointments`: `start_at`; `(clinician_id, start_at)`; `patient_id`.
- `encounters`: `clinician_id`.
- `audit_events`: `at DESC`.

## 5. Migration history of the final week

Executed directly against the Neon branch with `neon_run_sql`, and mirrored in `db/schema.sql`:

1. `CREATE TABLE audit_events` with checks, index, revoke and append-only triggers.
2. `ALTER TABLE appointments ADD CONSTRAINT appt_id_clinician_key UNIQUE (id, clinician_id)`.
3. `ALTER TABLE encounters DROP COLUMN patient_id` after updating application code and seed script.
4. `ALTER TABLE encounters ADD CONSTRAINT encounters_appointment_clinician_fkey FOREIGN KEY (appointment_id, clinician_id) REFERENCES appointments (id, clinician_id)`.

There is still no versioned migration tool (drizzle-kit migrations); the SQL file plus this list is the current record. Moving to versioned migrations remains a follow-up.
