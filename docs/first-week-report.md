# Nexora Health: First-Week Development Report

**Repository:** [https://github.com/Robinadev/Nexora-Health-Rihobot](https://github.com/Robinadev/Nexora-Health-Rihobot)
**Working branch:** [`v0/staff-first-mvp`](https://github.com/Robinadev/Nexora-Health-Rihobot/tree/v0/staff-first-mvp) (nothing was pushed to `main`)
**Report date:** 2026-11-30
**Data policy:** synthetic data only. No real patient information was entered anywhere.

## 1. Summary

The repository started with only a README. In this first week the approved staff-first MVP was built as a single Next.js application on PostgreSQL (Neon) with Better Auth: staff sign-in with three roles, patient registration and search, appointment create, reschedule and cancel with database-enforced overlap prevention, and clinician encounters with basic vitals tied to completed, assigned appointments.

Automated checks run: type check, production build, a 34-check role and overlap integration script, and a single benchmark run. Browser checks covered sign-in and the landing screen for each role. Several things are not done or not verified; they are listed in section 7 and should be read before relying on this report.

## 2. Completed tasks

| Area | Delivered |
| --- | --- |
| Project setup | Next.js 16 (App Router), TypeScript, Tailwind CSS, pnpm. Feature branch created from `main`. |
| Database | Neon Postgres provisioned through the v0 Neon integration. Schema applied and saved as [`db/schema.sql`](../db/schema.sql). |
| Authentication | Better Auth email and password sign-in. Roles stored on the user: administrator, receptionist, clinician. Deactivated accounts flagged inactive. |
| Staff management | Administrator screen to add staff, change roles and deactivate accounts. |
| Patients | Register and search by name prefix. Each record carries a synthetic flag. |
| Appointments | Create, reschedule and cancel. Double-booking a clinician or a patient is rejected by database exclusion constraints, so concurrent requests cannot both succeed. |
| Encounters and vitals | A clinician records notes and vitals only for an appointment assigned to them that is completed. |
| Access control | Server-side allow-list per route plus scoped queries. See section 4. |
| Tooling | Seed script, access-and-overlap verification script, benchmark seeder and benchmark runner. |
| Documentation | README (stack, setup, roles, checks) and this report. |

## 3. Development activities

1. Inspected the repository: README only, no application code, no proposal document.
2. Requested the Neon integration and confirmed `DATABASE_URL` and `BETTER_AUTH_SECRET` were present before writing any database or auth code. No fake or localStorage persistence was used.
3. Applied the schema through the Neon MCP, one statement at a time, then confirmed the tables.
4. Wrote the data layer (Drizzle over a shared `pg` Pool), the Better Auth configuration (development cookie settings for the v0 preview iframe, trusted origins limited to exact preview origins), the service layer, the API routes and the UI.
5. Seeded four staff accounts and a small synthetic dataset.
6. Wrote and ran the verification script, the type check, the production build and the benchmark.
7. Checked sign-in and role landing pages in a real browser.

Issues met along the way:

- The dev server first failed to start because a v0 sandbox adapter module was missing. It starts correctly with the v0 runtime loader and the adapter variable unset. This is specific to the sandbox, not the application.
- The first browser sign-in attempt did not navigate. I changed the sign-in form, restarted the dev server and retried after waiting for hydration; sign-in then succeeded and the session survived a reload.

## 4. Roles, relationships and access

| Role | Allowed | Denied |
| --- | --- | --- |
| Administrator | Manage staff and roles | Patients, appointments, encounters, vitals |
| Receptionist | Patients, appointments | Encounter notes and vitals |
| Clinician | Own assigned appointments; encounters and vitals for those | Other clinicians' data; creating appointments |

Relationships: a patient has many appointments; an appointment has one patient and one clinician; a completed appointment has at most one encounter; an encounter has at most one vitals record. Administrators have no automatic clinical access: the roles are separate and the admin routes expose no clinical data. In the browser, an administrator opening `/patients` was redirected to `/staff`.

## 5. Checks run and results

| Check | Result |
| --- | --- |
| `tsc --noEmit` (type check) | Passed |
| `next build` (production) | Passed. 18 routes generated. The build printed Better Auth warnings about the secret and base URL because `next build` does not read `.env.development.local`; the runtime had both set. |
| `scripts/verify-rbac.mjs` against the running dev server | 34 of 34 checks passed. It signs in as each role over HTTP and checks role boundaries, overlap rejection, a concurrent double-booking race and the encounter gate. |
| Browser: sign-in page | Rendered correctly |
| Browser: receptionist sign-in, reload, cookie | Sign-in reached `/appointments`; the session survived a reload; the `__Secure-better-auth.session_token` cookie was present |
| Browser: clinician and administrator sign-in | Clinician landed on `/schedule`; administrator landed on `/staff`. Role navigation matched the role. |
| Unauthenticated API call | `GET /api/patients` returned 401 |

## 6. Performance (NFR) results

Setup: 1,000 synthetic patients and 1,000 synthetic appointments, 10 concurrent workers, 100 requests per operation. Production build (`next start`). Measured once at 2026-11-30T18:48:27Z with Node v24.16.0. Raw output: [`docs/benchmark-results.json`](benchmark-results.json).

| Operation | Kind | Requests | Failures | p50 ms | p95 ms | p99 ms | Target p95 ms | Result in this run |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Search patients by name prefix | read | 100 | 0 | 186 | 557 | 569 | 2000 | within target |
| List a day of appointments (receptionist) | read | 100 | 0 | 188 | 207 | 210 | 2000 | within target |
| Read encounter (clinician) | read | 100 | 0 | 245 | 254 | 263 | 2000 | within target |
| Create appointment (receptionist) | write | 100 | 0 | 305 | 318 | 326 | 3000 | within target |
| Save encounter with vitals (clinician) | write | 100 | 0 | 425 | 437 | 451 | 3000 | within target |
| Cancel appointment (receptionist) | write | 100 | 0 | 185 | 203 | 216 | 3000 | within target |

Read these numbers with the following limits:

- The load generator and the server ran on the same sandbox machine, so network latency between a real user and the server is not included. The database was a remote Neon instance.
- It is one run, so no variance is known. The search p95 is much higher than its p50; the cause was not investigated.
- It is not a deployed-environment measurement and not a capacity claim. The p95 targets (reads <= 2 s, writes <= 3 s) remain proposed targets until measured on a deployed environment.

## 7. Current status, gaps and blockers

Blockers: none outstanding. Neon, `DATABASE_URL` and `BETTER_AUTH_SECRET` are in place.

Not done or not verified:

- The approved technical proposal document is not in the repository, so the stack was taken from the project brief and is stated in the README as needing confirmation against the proposal.
- No automated unit-test suite and no lint run. The only automated functional check is the integration script.
- Patient registration, appointment forms, encounter and vitals forms, and sign-out were not exercised through the browser UI. Their server behaviour is covered by the integration script only.
- No mobile or responsive check and no accessibility audit.
- No audit trail, no password reset, no sign-in lockout policy and no confirmed rate-limiting behaviour.
- The administrator screen states that a role change or deactivation ends that person's sessions immediately. This was not independently tested.
- Schema is a SQL file applied manually, not a migration tool.
- The verification and benchmark runs created appointments (many later cancelled) and benchmark patients in the shared Neon database. All are synthetic.

## 8. Next steps

1. Confirm the stack against the approved proposal.
2. Add lint and unit tests; add browser-level tests for the main flows.
3. Repeat the benchmark on a deployed environment with several runs.
4. Add an audit trail, password reset and a lockout policy.
5. Add migrations in place of the manual SQL file.
