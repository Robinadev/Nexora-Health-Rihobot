# Proposal Traceability

Compares the repository with the Nexora Healthcare Week 1 Technical Proposal (revised draft, 20 November 2026, status "for Project Manager approval"). The proposal file is stored at `data/Nexora-Healthcare-Week-1-Technical-Proposal-revised_version-6a5e38.docx`.

Status values: **Met**, **Partly met**, **Not met**. "Met" means checked by the `verify:access` script or the type check unless stated. Nothing here is a claim of production readiness.

## Week 1 plan (proposal section 2.1)

| Item | Status | Where |
| --- | --- | --- |
| Requirements analysis and technical proposal | Done by the proposal itself | `data/` |
| Initial ERD | Done (as built, with differences listed) | [`erd.md`](erd.md) |
| Architecture | Done | [`architecture.md`](architecture.md) |
| Project scope, modules, development setup | Done | README, this file |
| Implementation plan | Done | Last section of this file |
| First-week package submission | Report and repository link | [`first-week-report.md`](first-week-report.md) |

**Approval gate.** The proposal says not to start substantial feature implementation until the Project Manager approves the stack and design. The MVP was built before that approval was recorded. This needs to be raised with the Project Manager rather than assumed acceptable.

## Functional requirements

| ID | Requirement | Status | Notes |
| --- | --- | --- | --- |
| AC1 | Sign-in and role checks; 401 unauthenticated, 403 disallowed | Partly met | 401 and role boundaries checked by script. Sign-out and revoked-session behaviour not tested. No role-matrix test suite. |
| AC2 | Patient create, search by number or name, correct demographics | Partly met | Create and search by name prefix are built. Searching by patient number and editing demographics were not confirmed. |
| AC3 | Appointment create, reschedule, cancel; no clinician overlap, adjacent allowed | Met for overlap | Exclusion constraint plus a 10-way concurrent race passed in the script. UI forms not clicked through. |
| AC4 | One encounter per completed appointment, notes and vitals, clinician match enforced by the database | Partly met | One encounter per appointment is enforced. The clinician match is checked in code, not by a composite foreign key. `encounters.patient_id` is stored, contrary to the proposal. |
| AC5 | End-to-end demo, rejected overlap, rejected unauthorized action | Partly met | Each step was checked by script or in the browser separately. A full recorded walkthrough was not done. |
| AC6 | Database integrity and append-only audit events | Partly met | Foreign keys, unique patient number, time-range CHECK, one encounter per appointment and overlap exclusion are in place. **Audit events are not built.** |
| AC7 | Final package by Day 14 | Not yet due | README, ERD, architecture and report exist. API documentation, test report and presentation do not. |

## Non-functional requirements

| ID | Status | Notes |
| --- | --- | --- |
| NFR-PERF-01 | Measured once, all within target | Local load generator, production build, remote Neon. One run only. See the report. |
| NFR-REL-01 | Partly met | Overlap rejection and the transactional encounter and vitals write exist. Persistence across re-authentication was only partly checked. |
| NFR-MAINT-01 | Partly met | Typed, modular code and a passing type check. No ESLint run, no tests, no versioned migrations. |
| NFR-SEC-01 | Partly met | Server-side session and role checks. No audit trail, no confirmed rate limiting. |
| NFR-PRIV-01 | Met so far | Synthetic data only; no secrets committed. |
| NFR-ACC-01 | Not verified | No keyboard, focus, contrast or narrow-screen audit. |

## Differences from the proposed technology

| Proposal | Built | Consequence |
| --- | --- | --- |
| Prisma | Drizzle ORM over `pg` | Needs Project Manager approval. Migrations are a SQL file instead of Prisma migrations. |
| Vitest and Playwright | A Node verification script and a benchmark script | The test plan in section 2.6 is not implemented. |
| Zod + OpenAPI documentation | Zod only | No API documentation yet. |
| Secure, HttpOnly, SameSite=Lax cookie | Development settings suited to the preview iframe | Must be tightened before any deployment. |
| `audit_events` with insert-only role and trigger | Not built | AC6 is open. |
| Status values `booked / confirmed / cancelled / completed` | `scheduled / completed / cancelled` | Confirm with the Project Manager. |
| Complete appointment and create encounter in one transaction | Two steps; only encounter and vitals are in one transaction | Differs from section 7.3. |
| Receptionist data minimisation: scheduling details only | Appointments include a free-text `reason` | Confirm that this is non-clinical. |

## Implementation plan (Days 8 to 14)

1. Get Project Manager decisions on the Prisma versus Drizzle difference, the patient field set, and the status values; record them here.
2. Build `audit_events` with insert-only permission and a rejecting trigger; test denied update and delete.
3. Add the composite foreign key for encounter and appointment clinician, and decide whether to drop `encounters.patient_id`.
4. Add Vitest unit and integration tests for AC1 to AC4 and AC6, and a Playwright flow for AC5, plus a keyboard and narrow-screen check.
5. Move the schema to versioned migrations; run ESLint.
6. Document implemented endpoints, produce a test report, and repeat the benchmark more than once on a deployed environment.
7. Tighten cookie and header settings and add sign-in rate limiting before any hosted demo.
