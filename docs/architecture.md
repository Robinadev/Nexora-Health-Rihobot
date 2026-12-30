# System Architecture

Final state after Days 1-14. Companion documents: [system-overview.md](system-overview.md) (context and trust boundaries), [database-design.md](database-design.md), [api.md](api.md).

## Shape

One deployable: a Next.js 16 App Router application on Vercel with server components, client components, route handlers and server-only service modules. One data store: PostgreSQL on Neon via Drizzle ORM and a shared `pg` Pool (`lib/db`). One identity provider: Better Auth mounted inside the same app.

```
app/(auth)/sign-in            public
app/(app)/layout.tsx          requireStaff + role-aware navigation
app/(app)/appointments        receptionist + clinician
app/(app)/patients            receptionist + clinician (scoped)
app/(app)/schedule            clinician
app/(app)/staff               administrator
app/(app)/audit               administrator
app/api/**                    route handlers (lib/api.ts route wrapper)

components/**                 client panels: patients, appointments, schedule/encounter, staff, app shell
lib/api.ts                    session → staff → role gate → JSON content-type → Zod body
lib/session.ts                requireStaff for pages; staffFromSession for requests
lib/services/**               authorization per record, transactions, queries
lib/audit.ts                  recordAudit(writer, actor, action, entity, id, detail)
lib/validation.ts             Zod schemas shared by API and forms
lib/pg-errors.ts              maps 23P01 / 23505 / 23503 to 409 / 409 / 400
lib/db/schema.ts              Drizzle table definitions
db/schema.sql                 reference DDL incl. triggers
```

## Layers

1. **Presentation** (`app/**/page.tsx`, `components/*`): server components load initial data through session helpers; client panels call the JSON API with SWR and `sendJson`. UI never decides access.
2. **Transport** (`app/api/**/route.ts`): thin handlers that only name allowed roles and call a service.
3. **Domain** (`lib/services/*`): re-checks the resource rule for the acting staff member, performs the write and its audit insert inside one `db.transaction`, and returns plain rows.
4. **Persistence** (`lib/db/*`, `db/schema.sql`): constraints are the last line of defence (overlap exclusion, composite FK, ranges, append-only audit triggers).

## Request path

```
fetch -> route(roles) -> auth.api.getSession(headers) -> staffFromSession
      -> role gate -> JSON check -> Zod body
      -> service: ownership/state check -> db.transaction( change + recordAudit )
      -> pg-errors mapping -> JSON response (no-store)
```

## Patient, appointment and encounter workflow

- A patient is created by a receptionist with a generated MRN; demographics can be corrected later and each change is audited.
- An appointment is created by a receptionist for an active clinician and an existing patient. Overlaps are impossible because two GiST exclusion constraints reject them inside PostgreSQL, including concurrent bookings.
- A clinician completes their own appointment after `start_at` (conditional UPDATE), then saves one encounter with optional vitals. The encounter, its vitals row, and the `encounter.saved` audit row commit together. The encounter's clinician is pinned to the appointment's clinician by a composite foreign key, and its patient is read from the appointment rather than stored again.
- Completing an appointment and creating its encounter remain two separate user actions, not one transaction as the proposal described; both are individually atomic and audited.

## Audit trail

`lib/audit.ts` exposes one function, `recordAudit`, called from every mutating service with the active transaction as the writer. The table is append-only: a BEFORE UPDATE/DELETE trigger, a BEFORE TRUNCATE trigger and revoked UPDATE/DELETE/TRUNCATE privileges all raise `42501`. Only administrators can read it (`GET /api/audit`, `/audit` page). Audit detail carries identifiers, statuses and timestamps only.

## Decisions taken in the final week

| Decision | Outcome |
| --- | --- |
| Add `audit_events` with triggers instead of a separate-role insert-only grant | Database is self-protecting regardless of which role connects; documented in `db/schema.sql` and `database-design.md` |
| Drop `encounters.patient_id` | Removes a second source of truth; patient is derived through the appointment join; seed script and queries updated |
| Add composite FK `(appointment_id, clinician_id)` | Enforces the clinician match in the database, not only in code |
| Test tooling: Vitest over the existing Node script only | Adds 24 unit/integration tests against the real schema; `verify:access` kept as the HTTP-level end-to-end check |

## Not part of this architecture yet

- Versioned migrations (schema is `db/schema.sql` plus an applied-changes list).
- Rate limiting and account lockout on sign-in.
- Password reset.
- Audit-log pagination beyond newest 200/500 rows.
- Production cookie hardening (currently tuned for the preview iframe).
- Accessibility and cross-browser audit.
