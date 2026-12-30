# Nexora Health

A staff-first clinic MVP covering the patient, appointment and clinical encounter journey. Single Next.js application; no separate backend service.

**Repository:** [github.com/Robinadev/Nexora-Health-Rihobot](https://github.com/Robinadev/Nexora-Health-Rihobot)
**Final report:** [docs/final-report.md](docs/final-report.md) · **First-week report:** [docs/first-week-report.md](docs/first-week-report.md)

## Status

Final package delivered. See the final report for completed work, challenges and remaining limitations.

**Project demonstration video (0:54, captioned walkthrough):** [nexora-health-demo.mp4](https://xog5usawzaaskxiv.public.blob.vercel-storage.com/demo/nexora-health-demo.mp4) — also served by the app at `/demo/nexora-health-demo.mp4`.

Documents:

- [System requirements](docs/system-requirements.md)
- [System overview](docs/system-overview.md)
- [Database design](docs/database-design.md) and [ERD](docs/erd.md)
- [System architecture](docs/architecture.md)
- [API reference](docs/api.md)
- [Test report](docs/testing.md)
- [Final report](docs/final-report.md) and [first-week report](docs/first-week-report.md)
- [Demo video script](docs/demo-script.md)
- [Presentation (PPTX)](docs/Nexora-Health-Final-Presentation.pptx)
- [Proposal traceability and implementation plan](docs/proposal-traceability.md)
- [Final completion checklist](docs/completion-checklist.md)

## MVP scope

- Staff sign-in (email and password) with administrator, receptionist and clinician roles
- Patient registration, search by name or MRN, and demographics edit
- Appointment create, reschedule and cancel, with database-enforced overlap prevention
- Clinician encounters and basic vitals, tied to completed appointments assigned to that clinician
- Append-only audit trail of every patient, appointment, encounter and staff change, readable by administrators only

## Role access

| Role | Can do | Cannot do |
| --- | --- | --- |
| Administrator | Add staff, change roles, deactivate accounts, read the audit log | Read patients, appointments, encounters or vitals |
| Receptionist | Register and edit patients, search patients, create, reschedule and cancel appointments | Read notes or vitals, or even whether an encounter exists; read the audit log |
| Clinician | See own assigned appointments, complete them after they start, record and read encounters and vitals for them | See other clinicians' appointments or encounters, create appointments |

Authorization is enforced on the server in the route wrapper (`lib/api.ts`) and again in the service queries (`lib/services/*`). Hiding a screen in the UI is never the access control.

## Technology

- Next.js 16 (App Router), React, TypeScript, Tailwind CSS
- PostgreSQL on Neon, accessed through Drizzle ORM and a shared `pg` Pool
- Better Auth for email and password sessions
- Overlap prevention is a database exclusion constraint (`btree_gist`), not just application logic

The technical proposal is stored in `data/`. It is a revised draft awaiting Project Manager approval, and it proposes Prisma where this repository uses Drizzle ORM. That and the other differences are listed in [docs/proposal-traceability.md](docs/proposal-traceability.md).

## Setup

Requirements: Node 20+, pnpm, a Neon Postgres database.

1. Install: `pnpm install`
2. Environment variables (never commit them):
   - `DATABASE_URL` Neon connection string
   - `BETTER_AUTH_SECRET` random string of at least 32 characters (`openssl rand -base64 32`)
   - `BETTER_AUTH_URL` optional; set it when the app has a stable public URL
3. Create the schema by running the statements in [`db/schema.sql`](db/schema.sql) against the database, one statement at a time.
4. Seed synthetic demo data: `SEED_PASSWORD='<choose 10+ characters>' pnpm seed`
   Creates `admin@`, `reception@`, `clara@` and `omar@nexora.test` accounts and a small synthetic dataset.
5. Optional, for a project-manager review: `REVIEWER_PASSWORD='<choose 12+ characters>' pnpm seed:reviewers`
   Creates `pm.admin@`, `pm.reception@` and `pm.clinician@nexora.test`. Share the password privately, never in the repository. After the review, run `pnpm seed:reviewers -- --revoke` to deactivate the accounts and end their sessions.
6. Run: `pnpm dev`

## Checks

| Command | What it does |
| --- | --- |
| `pnpm typecheck` | TypeScript check |
| `pnpm test` | Vitest unit tests plus integration tests against the real Neon schema (integration tests create and delete their own rows; audit rows remain by design) |
| `pnpm build` | Production build |
| `SEED_PASSWORD=... pnpm verify:access` | Signs in as each role against a running server and checks role boundaries, overlap rules, a 10-way concurrent double-booking race and the encounter gate |
| `pnpm seed:benchmark` | Loads 1,000 synthetic patients and 1,000 synthetic appointments |
| `SEED_PASSWORD=... BASE_URL=... pnpm benchmark -- --out docs/benchmark-results.json` | 10 concurrent workers, 100 requests per operation |

`pnpm test` needs `DATABASE_URL` (integration tests use the same branch as the app). Results and gaps are recorded in [docs/testing.md](docs/testing.md).

## Performance targets

Proposed p95 targets: reads <= 2 seconds, writes <= 3 seconds, at 10 concurrent users. Results from one run are in the report with the conditions that limit how far they can be generalised. They are not a production capacity claim.

## Security and data

- Synthetic data only. Never enter real patient information.
- No secrets in the repository. Passwords are hashed by Better Auth.
- The audit trail is append-only (`audit_events`, triggers and revoked privileges) and stores identifiers only, not names or clinical text.
- Not implemented yet: versioned migrations, password reset, sign-in lockout and rate limiting, Playwright browser tests, accessibility audit. See the final report.
