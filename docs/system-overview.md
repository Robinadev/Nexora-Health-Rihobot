# System Overview

## 1. What the system is

Nexora Health is a single Next.js 16 (App Router) application for clinic staff, backed by one PostgreSQL database on Neon. There is no separate backend service: React Server Components and client components call route handlers in the same deployment, and those handlers call server-only service modules that talk to Postgres through Drizzle ORM.

```
Staff browser
   |  HTTPS, Better Auth session cookie
   v
Next.js app (Vercel)
   |-- app/(auth)/sign-in           sign-in screen
   |-- app/(app)/appointments       receptionist + clinician views
   |-- app/(app)/patients           receptionist + clinician (scoped) views
   |-- app/(app)/schedule           clinician view
   |-- app/(app)/staff              administrator: staff + roles
   |-- app/(app)/audit              administrator: append-only audit log
   |-- app/api/*                    JSON endpoints wrapped by lib/api.ts `route()`
   |-- lib/services/*               authorization + business rules + transactions
   v
PostgreSQL on Neon (Drizzle ORM, pg Pool, constraints in db/schema.sql)
```

## 2. Request path

1. `lib/api.ts` `route(roles, handler)` reads the Better Auth session from the request cookies, builds a `Staff` object with `staffFromSession` (rejects inactive accounts and unknown roles), and returns 401 when there is no session.
2. It checks the role allow-list for that endpoint and returns 403 otherwise.
3. It requires `Content-Type: application/json` for mutating requests (415 otherwise).
4. It parses and validates the body with the Zod schema from `lib/validation.ts` (400 on failure).
5. The service in `lib/services/*` re-checks ownership and state for the specific record (for example a clinician only sees appointments where `clinician_id = staff.id`), performs the change and its audit insert in one database transaction, and translates database constraint violations into precise 4xx errors (`lib/pg-errors.ts`).
6. Responses always carry `Cache-Control: no-store`.

Authorization is therefore enforced twice on purpose: coarse role gate at the route, resource-level rule in the service. Hiding UI is never the control.

## 3. Main workflows

**Register and schedule (receptionist).** Register a synthetic patient → search by name or MRN → pick an active clinician from `/api/clinicians` → book a slot. A conflict with the clinician or the patient is rejected by a PostgreSQL exclusion constraint even under concurrent requests; the conflict is returned as 409 with a message naming which side conflicted.

**Document the visit (clinician).** The clinician sees only their own appointments. An appointment can be completed only by its assigned clinician and only after `start_at`. The encounter form then accepts notes and optional vitals; saving writes the encounter, its vitals and the audit row in one transaction and updates in place on a second save.

**Audit (administrator).** Every mutation of patients, appointments, encounters and staff accounts appends a row to `audit_events` inside the same transaction as the change. The table rejects UPDATE, DELETE and TRUNCATE through triggers and revoked privileges. Administrators read the trail at `/audit` or `GET /api/audit`; no other role can.

## 4. Trust boundaries and security

| Boundary | Control |
| --- | --- |
| Browser to server | Better Auth session cookie; server-side session lookup on every request |
| Role to resource | Route allow-list plus service-level ownership filters; clinicians scoped to own appointments/encounters; patients scoped to patients with an appointment for that clinician |
| Write integrity | Database CHECK, UNIQUE, FOREIGN KEY and EXCLUDE constraints; transactions for multi-row writes |
| Audit trail | Append-only table, same-transaction inserts, no clinical text in audit detail |
| Secrets | Environment variables only; passwords hashed by Better Auth |

Known gaps before any hosted demo: cookies must be hardened for production, sign-in rate limiting and password reset are not built, and the audit UI shows the newest 200 entries only. See `final-report.md`.

## 5. Data ownership summary

| Data | Administrator | Receptionist | Clinician |
| --- | --- | --- | --- |
| Staff directory | read/write | none | none |
| Audit log | read | none | none |
| Patients | none | read/write (demographics) | read, only patients with own appointment |
| Appointments | none | read/write (create, reschedule, cancel) | read own, complete own after start |
| Encounters + vitals | none | none | read/write own completed appointments |

## 6. Related documents

- Requirements: [system-requirements.md](system-requirements.md)
- Database: [database-design.md](database-design.md), [erd.md](erd.md)
- Architecture decisions: [architecture.md](architecture.md)
- API: [api.md](api.md)
- Test report: [testing.md](testing.md)
- Final report: [final-report.md](final-report.md)
