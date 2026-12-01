# System Architecture

One Next.js application backed by PostgreSQL. There is no separately deployed backend or service tier.

```mermaid
flowchart TD
  B["Staff browser<br/>administrator, receptionist, clinician"]
  UI["Next.js App Router UI<br/>React, TypeScript, Tailwind CSS"]
  RH["Route Handlers (app/api)<br/>session check, role allow-list, Zod validation"]
  SV["Service layer (lib/services)<br/>scoped queries, workflow rules"]
  DB[("PostgreSQL on Neon<br/>constraints and exclusion rules")]
  AU["Better Auth<br/>email and password, database sessions"]

  B -->|HTTPS| UI
  UI -->|JSON requests| RH
  RH --> SV
  SV -->|Drizzle ORM, pg Pool| DB
  RH --> AU
  AU --> DB
```

## Layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| UI | `app/(app)`, `app/sign-in`, `components` | Screens per role. Hiding a screen is not access control. |
| Route Handlers | `app/api/**/route.ts`, wrapper in `lib/api.ts` | Read the session, check the role allow-list, validate input with Zod (`lib/validation.ts`), map errors to 401, 403, 404, 409 |
| Services | `lib/services/*` | Scope every query to the signed-in staff member and apply workflow rules |
| Data access | `lib/db` | Drizzle ORM over a shared `pg` Pool |
| Authentication | `lib/auth.ts`, `lib/session.ts` | Better Auth sessions; inactive accounts are rejected |
| Database | `db/schema.sql` | Foreign keys, unique keys, CHECKs, GiST exclusion constraints |

## Request path

1. The browser calls an API route with the session cookie.
2. The route wrapper loads the session. No session returns 401. A role not on the route's allow-list returns 403.
3. Input is validated with Zod. Invalid input is rejected without writing.
4. The service runs a query scoped to the actor, for example a clinician only sees appointments assigned to them.
5. PostgreSQL has the final say on overlaps. An exclusion violation is mapped to HTTP 409 (`lib/pg-errors.ts`).

## Patient, appointment and encounter workflow

1. A receptionist registers or searches a patient.
2. The receptionist books an appointment for a patient and clinician. An overlap is rejected by the database and returned as 409; no partial row is left.
3. The assigned clinician marks the appointment completed, then saves one encounter with notes and optional vitals. The encounter and vitals are written in one transaction. Completing the appointment is a separate step, not part of that transaction (the proposal asked for one).
4. A receptionist or an unassigned clinician asking for that encounter is denied.

## Not part of this architecture yet

Audit events, sign-in rate limiting, CSRF/origin checks beyond Better Auth defaults, OpenAPI documentation, and a migration tool are not built. See [`proposal-traceability.md`](proposal-traceability.md).

Development cookie settings differ from the proposal's `SameSite=Lax` baseline because the v0 preview runs in an iframe. Production hosting, data region, backups and retention are undecided and need Project Manager approval.
