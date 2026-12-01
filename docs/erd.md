# Entity Relationship Diagram

Describes the schema as built in [`db/schema.sql`](../db/schema.sql). It is the implemented ERD for the first week, not the proposal's initial ERD. Differences from the proposal are listed at the end and in [`proposal-traceability.md`](proposal-traceability.md).

```mermaid
erDiagram
  USER ||--o{ SESSION : "has"
  USER ||--o{ ACCOUNT : "has"
  USER ||--o{ APPOINTMENTS : "is clinician for"
  USER ||--o{ ENCOUNTERS : "authors"
  PATIENTS ||--o{ APPOINTMENTS : "books"
  PATIENTS ||--o{ ENCOUNTERS : "is subject of"
  APPOINTMENTS ||--o| ENCOUNTERS : "has at most one"
  ENCOUNTERS ||--o| VITALS : "has at most one"

  USER {
    text id PK
    text email UK
    text role "administrator | receptionist | clinician"
    boolean active
  }
  SESSION {
    text id PK
    text token UK
    timestamp expiresAt
    text userId FK
  }
  ACCOUNT {
    text id PK
    text userId FK
    text password "hashed by Better Auth"
  }
  PATIENTS {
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
  APPOINTMENTS {
    uuid id PK
    uuid patient_id FK
    text clinician_id FK
    timestamptz start_at
    timestamptz end_at
    text status "scheduled | completed | cancelled"
    text reason
  }
  ENCOUNTERS {
    uuid id PK
    uuid appointment_id FK,UK
    uuid patient_id FK
    text clinician_id FK
    text notes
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
  }
```

The `verification` table exists for Better Auth and has no relationships to application tables.

## Key constraints

| Constraint | Table | Purpose |
| --- | --- | --- |
| `appt_time_order` CHECK (`end_at > start_at`) | appointments | End must follow start |
| `appt_no_clinician_overlap` EXCLUDE gist (`clinician_id`, `tstzrange(start_at, end_at)`) WHERE status <> 'cancelled' | appointments | A clinician cannot hold two active overlapping appointments, including under concurrent writes. Default `tstzrange` is half-open, so back-to-back appointments are allowed. |
| `appt_no_patient_overlap` EXCLUDE gist (same shape on `patient_id`) | appointments | A patient cannot be in two active appointments at once. Not in the proposal. |
| `mrn` UNIQUE | patients | Unique patient number |
| `appointment_id` UNIQUE | encounters | One encounter per appointment |
| `encounter_id` UNIQUE | vitals | One vitals record per encounter |
| Range CHECKs | vitals | Plausible heart rate, blood pressure, temperature, SpO2, weight, height |
| `role` CHECK | user | Only the three staff roles |

## Differences from the proposal's initial ERD

| Proposal | As built |
| --- | --- |
| `staff_users`, `auth_sessions` | Better Auth's `user` and `session` tables, plus `account` and `verification` |
| `patients.patient_number` | `patients.mrn` |
| Minimum patient fields only | Also stores `sex`, `email` and `is_synthetic`. These need Project Manager confirmation as part of the minimum field set. |
| Appointment status `booked / confirmed / cancelled / completed` | `scheduled / completed / cancelled` |
| `encounters` has no `patient_id`; patient is derived through the appointment | `encounters.patient_id` is stored, so it could in principle disagree with the appointment's patient |
| Composite FK `(appointment_id, clinician_user_id)` to `appointments (id, clinician_user_id)` | Not implemented. The encounter clinician is checked in the service layer only, not by the database. |
| Vitals as columns on `encounters` (blood pressure, pulse, temperature) | Separate `vitals` table with more fields |
| `audit_events` append-only table | Not built |
