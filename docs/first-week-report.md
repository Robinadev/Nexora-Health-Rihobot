# First-Week Development Report Submission

**Nexora Technologies, Project Management Team**
**Project:** Nexora Health (staff-first MVP)
**Intern:** Robinadev
**Report date:** 2026-12-01
**Data policy:** synthetic data only. No real patient information was entered anywhere.

## Required submissions

| Deliverable | Where to find it |
| --- | --- |
| First-Week Development Report | This document: [`docs/first-week-report.md`](https://github.com/Robinadev/Nexora-Health-Rihobot/blob/v0/staff-first-mvp/docs/first-week-report.md) |
| GitHub Repository Link | **[https://github.com/Robinadev/Nexora-Health-Rihobot](https://github.com/Robinadev/Nexora-Health-Rihobot)** |

Work branch: [`v0/staff-first-mvp`](https://github.com/Robinadev/Nexora-Health-Rihobot/tree/v0/staff-first-mvp). Nothing was pushed to `main`; the branch is ready for review through a pull request.

---

## 1. Progress

The repository started with only a README: no application code and no proposal document. In the first week the approved staff-first MVP was built as one Next.js application on PostgreSQL (Neon) with Better Auth.

| MVP requirement | Progress |
| --- | --- |
| Staff sign-in with administrator, receptionist and clinician roles | Built and checked |
| Patient registration and search | Built; server behaviour checked, not clicked through in the browser |
| Appointment create, reschedule, cancel with overlap prevention | Built; overlap rejection and a concurrent double-booking race checked by script |
| Clinician encounters and basic vitals tied to completed, assigned appointments | Built; the gate was checked by script, the form was not clicked through in the browser |
| Admin manages staff and roles without clinical data access | Built; role boundaries checked by script |
| NFR benchmark (1,000 patients, 1,000 appointments, 10 concurrent users, 100 requests per operation) | Run once; results in section 4 |

## 2. Completed tasks

| Area | Delivered |
| --- | --- |
| Project setup | Next.js 16 (App Router), TypeScript, Tailwind CSS, pnpm. Feature branch created from `main`. |
| Database | Neon Postgres provisioned through the v0 Neon integration. Schema applied and saved as [`db/schema.sql`](../db/schema.sql). |
| Authentication | Better Auth email and password sign-in. Roles stored on the user. Deactivated accounts are flagged inactive. |
| Staff management | Administrator screen to add staff, change roles and deactivate accounts. |
| Patients | Register and search by name prefix. Each record carries a synthetic flag. |
| Appointments | Create, reschedule and cancel. Double-booking a clinician or a patient is rejected by database exclusion constraints, so concurrent requests cannot both succeed. |
| Encounters and vitals | A clinician records notes and vitals only for an appointment assigned to them that is completed. |
| Access control | Server-side role allow-list per route plus scoped queries (see Roles below). |
| Interface | Healthcare blue and white theme. The GitHub link was removed from the sign-in page at the request of the intern; it remains in the signed-in sidebar and in this report. |
| Tooling | Seed script, access-and-overlap verification script, benchmark seeder and benchmark runner. |
| Documentation | README (stack, setup, roles, checks), this report, the [ERD](erd.md), the [architecture](architecture.md) and the [proposal traceability and implementation plan](proposal-traceability.md). |

### Roles, relationships and access

| Role | Allowed | Denied |
| --- | --- | --- |
| Administrator | Manage staff and roles | Patients, appointments, encounters, vitals |
| Receptionist | Patients, appointments | Encounter notes and vitals |
| Clinician | Own assigned appointments; encounters and vitals for those | Other clinicians' data; creating appointments |

Relationships: a patient has many appointments; an appointment has one patient and one clinician; a completed appointment has at most one encounter; an encounter has at most one vitals record. Administrators get no automatic clinical access. In the browser, an administrator opening `/patients` was redirected to `/staff`.

## 3. Development activities

1. Inspected the repository: README only.
2. Requested the Neon integration and confirmed `DATABASE_URL` and `BETTER_AUTH_SECRET` were present before writing any database or auth code. No fake or localStorage persistence was used.
3. Applied the schema through the Neon MCP, one statement at a time, then confirmed the tables.
4. Wrote the data layer (Drizzle over a shared `pg` Pool), the Better Auth configuration (development cookie settings for the v0 preview iframe, trusted origins limited to exact preview origins), the service layer, the API routes and the UI.
5. Seeded four staff accounts and a small synthetic dataset.
6. Wrote and ran the verification script, the type check, the production build and the benchmark.
7. Checked sign-in and role landing pages in a real browser.
8. Changed the colour theme to blue and white, and removed the repository link from the sign-in page. Both were checked in the browser.

Issues met along the way:

- The dev server first failed to start because a v0 sandbox adapter module was missing. It starts correctly with the v0 runtime loader and the adapter variable unset. This is specific to the sandbox, not the application.
- The first browser sign-in attempt did not navigate. I changed the sign-in form, restarted the dev server and retried after waiting for hydration; sign-in then succeeded and the session survived a reload.

## 4. Current project status

**Overall:** the staff-first MVP is built and running. Sign-in, role separation and overlap prevention are checked. Several areas remain unverified (below), so this is a working first version and not a finished product.

**Blockers:** none outstanding. Neon, `DATABASE_URL` and `BETTER_AUTH_SECRET` are in place.

### Checks run and results

| Check | Result |
| --- | --- |
| `tsc --noEmit` (type check) | Passed |
| `next build` (production) | Passed. 18 routes generated. The build printed Better Auth warnings about the secret and base URL because `next build` does not read `.env.development.local`; the runtime had both set. |
| `scripts/verify-rbac.mjs` against the running dev server | 34 of 34 checks passed. It signs in as each role over HTTP and checks role boundaries, overlap rejection, a concurrent double-booking race and the encounter gate. |
| Browser: sign-in page | Rendered correctly |
| Browser: receptionist sign-in, reload, cookie | Sign-in reached `/appointments`; the session survived a reload; the `__Secure-better-auth.session_token` cookie was present |
| Browser: clinician and administrator sign-in | Clinician landed on `/schedule`; administrator landed on `/staff`. Role navigation matched the role. |
| Browser: blue theme | Sign-in page and the receptionist's patient list were viewed after the change |
| Unauthenticated API call | `GET /api/patients` returned 401 |

The type check was re-run on 2026-12-01 after the theme change and the sign-in page edit and passed. The production build and the verification script were run before those two edits and were not re-run afterwards.

### Performance (NFR) results

Setup: 1,000 synthetic patients and 1,000 synthetic appointments, 10 concurrent workers, 100 requests per operation. Production build (`next start`). Measured once at 2026-11-30T18:48:27Z with Node v24.16.0. Raw output: [`docs/benchmark-results.json`](benchmark-results.json).

| Operation | Kind | Requests | Failures | p50 ms | p95 ms | p99 ms | Target p95 ms | Result in this run |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Search patients by name prefix | read | 100 | 0 | 186 | 557 | 569 | 2000 | within target |
| List a day of appointments (receptionist) | read | 100 | 0 | 188 | 207 | 210 | 2000 | within target |
| Read encounter (clinician) | read | 100 | 0 | 245 | 254 | 263 | 2000 | within target |
| Create appointment (receptionist) | write | 100 | 0 | 305 | 318 | 326 | 3000 | within target |
| Save encounter with vitals (clinician) | write | 100 | 0 | 425 | 437 | 451 | 3000 | within target |
| Cancel appointment (receptionist) | write | 100 | 0 | 185 | 203 | 216 | 3000 | within target |

Limits of these numbers:

- The load generator and the server ran on the same sandbox machine, so network latency between a real user and the server is not included. The database was a remote Neon instance.
- It is one run, so no variance is known. The search p95 is much higher than its p50; the cause was not investigated.
- It is not a deployed-environment measurement and not a capacity claim. The p95 targets (reads <= 2 s, writes <= 3 s) remain proposed targets until measured on a deployed environment.

### Not done or not verified

- The technical proposal is now in `data/` and was compared with the build in [`proposal-traceability.md`](proposal-traceability.md). It is still a draft awaiting Project Manager approval, and it asks that substantial feature work wait for that approval. The MVP was built before approval was recorded, so this needs to be raised with the Project Manager.
- The build differs from the proposal in several places: Drizzle instead of Prisma, no `audit_events`, no composite foreign key between encounter and appointment clinician, `encounters.patient_id` stored, different status values, and no Vitest or Playwright tests.
- No automated unit-test suite and no lint run. The only automated functional check is the integration script.
- Patient registration, appointment forms, encounter and vitals forms, and sign-out were not exercised through the browser UI.
- No mobile or responsive check and no accessibility audit.
- No audit trail, no password reset, no sign-in lockout policy and no confirmed rate-limiting behaviour.
- The administrator screen states that a role change or deactivation ends that person's sessions immediately. This was not independently tested.
- Schema is a SQL file applied manually, not a migration tool.
- The verification and benchmark runs created appointments (many later cancelled) and benchmark patients in the shared Neon database. All are synthetic.

### Next steps

1. Get Project Manager decisions on the differences from the proposal; the full Days 8 to 14 plan is in [`proposal-traceability.md`](proposal-traceability.md).
2. Re-run the production build and the verification script on the current branch.
3. Add lint and unit tests; add browser-level tests for the main flows.
4. Repeat the benchmark on a deployed environment with several runs.
5. Add an audit trail, password reset and a lockout policy.
6. Add migrations in place of the manual SQL file.
