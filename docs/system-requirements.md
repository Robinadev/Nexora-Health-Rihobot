# System Requirements

Final requirements for the Nexora Health clinic MVP (Days 1-14), traced to the Week 1 Technical Proposal and the delivered implementation. Synthetic data only.

## 1. Purpose and scope

One Next.js application that lets clinic staff sign in with a role, register and find patients, book and manage appointments without double-booking, and let the assigned clinician record an encounter with vitals after the appointment is completed. Every change to a patient, appointment, encounter or staff account is recorded in an append-only audit trail.

Out of scope (not built, not required for the MVP): billing, prescriptions, messaging, patient portal, lab integrations, multi-clinic tenancy, password reset, sign-in lockout, real patient data.

## 2. Roles

| Role | Goal | Allowed | Explicitly denied |
| --- | --- | --- | --- |
| Administrator | Run the staff directory | List staff, create staff, change role, deactivate/reactivate, read the audit log | Any patient, appointment, encounter or vitals data (including `/api/audit` is theirs, everything clinical is not) |
| Receptionist | Front desk scheduling | Register patients, edit demographics, search patients, list clinicians, create/reschedule/cancel appointments, list appointments | Read notes or vitals, or learn whether an encounter exists; manage staff; read the audit log |
| Clinician | See own clinic and document it | List own appointments, complete own appointment after its start time, read/save encounter and vitals for own completed appointment, list own encounters, see patients with an appointment assigned to them | See other clinicians' appointments/encounters; create/reschedule/cancel appointments; register patients; manage staff; read the audit log |

## 3. Functional requirements

| ID | Requirement | Verification |
| --- | --- | --- |
| FR-1 | Email + password sign-in; unauthenticated requests receive 401; disallowed roles receive 403; inactive accounts cannot sign in or hold a valid session | `verify:access` (401/403 matrix), `tests/unit/session.test.ts` |
| FR-2 | Receptionist can register a patient (generated MRN `NX-XXXXX`) and search by last name, first name or MRN prefix | `tests/integration/workflow.test.ts`, `verify:access` |
| FR-3 | Receptionist can edit a patient's demographics (name, date of birth, sex, phone, email); the MRN never changes | `tests/integration/workflow.test.ts` |
| FR-4 | Receptionist can create, reschedule and cancel appointments; a clinician can complete their own appointment only once it has started | `verify:access`, `tests/integration/workflow.test.ts` |
| FR-5 | The database rejects overlapping appointments for the same clinician or the same patient; back-to-back appointments are allowed; a cancelled slot can be rebooked | `verify:access` (incl. 10-way concurrent race), `tests/integration/workflow.test.ts` |
| FR-6 | Clinician records one encounter (notes + optional vitals) per completed appointment assigned to them; re-saving updates in place; vitals are range-checked; the encounter clinician is forced to equal the appointment clinician by a composite foreign key; the patient is derived through the appointment | `tests/integration/workflow.test.ts`, `verify:access` |
| FR-7 | Every patient, appointment, encounter and staff mutation writes an `audit_events` row in the same transaction; rows cannot be updated, deleted or truncated; only administrators can read the audit trail | `tests/integration/workflow.test.ts` |
| FR-8 | Administrators can add staff, change roles and deactivate accounts; deactivation ends existing sessions | `verify:access`, manual browser check |

## 4. Non-functional requirements

| ID | Requirement | Target | Result |
| --- | --- | --- | --- |
| NFR-PERF-01 | Read endpoints under load | p95 <= 2 s at 10 concurrent users | Met in one benchmark run (production build, local generator, remote Neon): worst read p95 557 ms |
| NFR-PERF-02 | Write endpoints under load | p95 <= 3 s at 10 concurrent users | Met in the same run: worst write p95 437 ms. Single run, synthetic data; not a capacity claim |
| NFR-REL-01 | No lost or inconsistent clinical writes | Overlap prevention and encounter+vitals+audit atomic | Met: DB exclusion constraints, single-transaction encounter/vitals/audit writes |
| NFR-SEC-01 | Authorization on the server for every request; audit trail | Deny by default, audit every mutation | Met: role allow-list in `lib/api.ts`, per-resource checks in services, append-only `audit_events` |
| NFR-SEC-02 | No secrets in the repository; passwords hashed | - | Met: Better Auth hashing, environment variables only |
| NFR-PRIV-01 | Synthetic data only | No real patient data | Met: UI banner, `is_synthetic` flag, seeded synthetic records |
| NFR-MAINT-01 | Typed, modular, checked code | Type check clean; automated tests | Met: `pnpm typecheck` clean, 24 Vitest tests (unit + integration against the real schema). Schema is a SQL file, not versioned migrations |
| NFR-ACC-01 | Keyboard-operable forms, labelled controls, contrast | Basic checks | Partly met: semantic labels, focus states and keyboard-closable modals are in place; no formal WCAG audit |
| NFR-COMPAT-01 | Current desktop and mobile browsers | Responsive layout | Partly met: responsive Tailwind layout at 523 px and 1280 px checked; no cross-browser matrix |

## 5. Data and integrity rules

- A patient is identified by a unique MRN; demographics can be corrected, the MRN cannot.
- An appointment belongs to exactly one patient and one active clinician, `end_at > start_at`, status `scheduled | completed | cancelled`.
- At most one non-cancelled appointment per clinician and per patient may overlap in time (database exclusion constraints).
- An encounter belongs to one completed appointment, at most one per appointment; its clinician must equal the appointment's clinician (composite foreign key); the patient is always the appointment's patient.
- Vitals are one row per encounter with plausible ranges enforced by CHECK constraints.
- `audit_events` stores actor, actor role, action, entity reference, timestamp and a small identifier-only detail object. No names, contact details or clinical text are copied into the audit trail.

## 6. Assumptions and constraints

- Single clinic, staff-operated, English only, synthetic data.
- The proposal's approval gate was not recorded before implementation; raised in `proposal-traceability.md`.
- Differences from the proposed stack (Drizzle instead of Prisma, status names, test tooling) are listed in `proposal-traceability.md` and await Project Manager sign-off.
