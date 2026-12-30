# Test Report

Date: 2026-12-30. Environment: Next.js 16 dev server on `localhost:3000`, Neon Postgres branch `empty-thunder-40378002`, synthetic data, Vitest 5.1.2.

## Summary

| Check | Command | Result |
| --- | --- | --- |
| Type check | `pnpm typecheck` | Pass (0 errors) |
| Unit tests | `pnpm test:unit` | 11 / 11 passed (2 files) |
| Integration tests against real schema | `pnpm test:integration` | 13 / 13 passed (1 file) |
| Full test command | `pnpm test` | 24 / 24 passed |
| Role and overlap end-to-end script against running server | `SEED_PASSWORD=... pnpm verify:access` | 34 / 34 passed |
| Browser: administrator audit log | agent-browser, 1280x900 dark | Passed: nav item shown, rows rendered newest-first with actor, role, action, record id, detail |
| Browser: receptionist access boundary | agent-browser, second session | Passed: `/audit` redirects to `/appointments`; patients Edit modal opens prefilled (Alex / Benchsynth1) |
| Browser: patient edit submit | UI modal verified open/cancel; server path covered by integration test | Not clicked through end-to-end in the browser |

## Unit tests (`tests/unit`)

- `validation.test.ts` (9 tests): patient input trims and normalises, rejects future birth dates, malformed dates, unknown sex, bad email; appointment create rejects non-uuid patient, durations outside 5-240, fractional durations, missing offset; action union requires start for reschedule; encounter defaults and range rejects for HR, SpO2, temperature, note length; staff update needs at least one field.
- `session.test.ts` (2 tests): `staffFromSession` accepts active user with a known role and returns null for inactive users, unknown roles and missing roles.

`server-only` and `next/headers` are stubbed in tests via `vitest.config.ts` aliases (`tests/stubs/*`); no database is needed for these.

## Integration tests (`tests/integration/workflow.test.ts`)

Runs against the real Neon schema through the service layer (same code the API routes call), then deletes the rows it created. Audit rows are append-only and intentionally remain.

| Area | What is asserted |
| --- | --- |
| Patient | Create generates MRN `NX-XXXXX`, one `patient.created` audit row with actor and MRN; PATCH updates phone/email and adds `patient.updated`; unknown id → 404 |
| Booking | Creates appointment and audits `appointment.created` with clinician and times; same-clinician overlap → 409 mentioning clinician and leaves no audit row; adjacent slot allowed; same-patient overlap with another clinician → 409 mentioning patient |
| Actions | Clinician cannot cancel (403); receptionist cancel audits `appointment.cancelled`; rescheduling a cancelled appointment → 409 |
| Completion | Other clinician cannot complete (404); assigned clinician completes past appointment and audits `appointment.completed` |
| Encounter | Other clinician cannot save (404); save creates encounter+vitals and audits `encounter.saved` with only `appointmentId`; second save updates same encounter row (count stays 1); clinician encounter list returns patient MRN through the appointment join |
| Database guards | Encounter with mismatched clinician rejected by `encounters_appointment_clinician_fkey` (23503); SpO2 150 rejected by CHECK (23514); reversed appointment times rejected by `appt_time_order` (23514); UPDATE, DELETE and TRUNCATE on `audit_events` rejected with 42501 |

## End-to-end HTTP script (`scripts/verify-rbac.mjs`)

Unchanged script, re-run after the final changes. 34 / 34 checks passed, including: unauthenticated 401; administrator denied `/api/patients`, `/api/appointments`, `/api/encounters`; receptionist denied `/api/staff`, `/api/encounters`; clinician sees only own appointments; overlap and patient double-booking 409; back-to-back 201; reschedule into overlap 409; cancelled slot rebookable; past booking 400; 10-way concurrent double-booking yields exactly one booking; encounter blocked before completion 409; unassigned clinician 404; out-of-range vitals 400; note/vitals read denied to receptionist (403), administrator (403) and other clinician (404).

The script does not yet cover the new endpoints (`PATCH /api/patients/:id`, `GET /api/audit`, audit rows on mutations); those are covered by the integration tests and the browser check.

## Performance

From the single recorded run in `docs/benchmark-results.json` (production build, local load generator, remote Neon, 10 concurrent workers, 100 requests per operation, 1,000 synthetic patients and appointments):

| Operation | p95 | Target |
| --- | --- | --- |
| Search patients | 557 ms | 2000 ms (read) |
| List day of appointments | 207 ms | 2000 ms |
| Read encounter | 254 ms | 2000 ms |
| Create appointment | 318 ms | 3000 ms (write) |
| Save encounter with vitals | 437 ms | 3000 ms |
| Cancel appointment | 203 ms | 3000 ms |

Zero failures. The run predates the audit inserts and the composite FK; the added cost is one indexed insert per write inside the existing transaction and should be re-measured in the next benchmark run. This is lab data from one run, not a production capacity claim.

## Not covered

- Playwright browser automation (the proposal's test plan named Playwright; an explicit browser flow test was not added — browser checks above were run manually through agent-browser).
- Audit UI pagination/filtering, staff create/deactivate via API in tests.
- Failed-login throttling (not implemented).
- Formal accessibility audit and cross-browser matrix.
