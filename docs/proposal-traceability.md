# Proposal Traceability (final)

Compares the repository after Day 14 with the Nexora Healthcare Week 1 Technical Proposal (revised draft, 20 November 2026, status "for Project Manager approval"). Proposal file: `data/Nexora-Healthcare-Week-1-Technical-Proposal-revised_version-6a5e38.docx`.

Status values: **Met**, **Partly met**, **Not met**. Evidence is named per row; nothing here is a claim of production readiness.

## Week 1 plan (proposal section 2.1)

| Item | Status | Where |
| --- | --- | --- |
| Requirements analysis and technical proposal | Done by the proposal itself | `data/` |
| Initial ERD | Done, final as-built version | [`erd.md`](erd.md), [`database-design.md`](database-design.md) |
| Architecture | Done | [`architecture.md`](architecture.md), [`system-overview.md`](system-overview.md) |
| Project scope, modules, development setup | Done | [`system-requirements.md`](system-requirements.md), README |
| Implementation plan | Done | This file |
| First-week package | Submitted | [`first-week-report.md`](first-week-report.md) |
| Final package | Submitted | [`final-report.md`](final-report.md), [`api.md`](api.md), [`testing.md`](testing.md), [`demo-script.md`](demo-script.md), `Nexora-Health-Final-Presentation.pptx` |

**Approval gate.** The proposal asked for Project Manager approval of the stack before substantial implementation. Implementation went ahead before a recorded approval; this remains open for the Project Manager to confirm or direct changes.

## Functional requirements

| ID | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| AC1 | Sign-in and role checks; 401 unauthenticated, 403 disallowed | Met | `verify:access` 34/34 (401/403 matrix, inactive accounts rejected by `staffFromSession` unit test) |
| AC2 | Patient create, search by number or name, correct demographics | Met | `verify:access`; integration tests for create and edit; MRN prefix search |
| AC3 | Appointment create, reschedule, cancel; no clinician overlap, adjacent allowed | Met | Exclusion constraints; `verify:access` incl. 10-way concurrent race; integration tests for action role rules and audit |
| AC4 | One encounter per completed appointment, notes and vitals, clinician match enforced by the database | Met | `encounters_appointment_clinician_fkey` composite FK (23503 tested); `encounters.patient_id` dropped, patient derived through appointment |
| AC5 | End-to-end demo, rejected overlap, rejected unauthorized action | Met | Demo script; browser checks of the audit page and role redirect; `verify:access` |
| AC6 | Database integrity and append-only audit events | Met | FKs, unique MRN, time CHECK, exclusion constraints, composite FK; `audit_events` append-only triggers tested against UPDATE/DELETE/TRUNCATE (42501) |
| AC7 | Final package by Day 14 | Met | README, requirements, overview, database design, architecture, API, test report, final report, demo script, presentation |

## Non-functional requirements

| ID | Status | Notes |
| --- | --- | --- |
| NFR-PERF-01 | Met in one run | All operations within p95 targets in `docs/benchmark-results.json`; the run predates audit inserts and must be repeated |
| NFR-REL-01 | Met | Overlap rejection, transactional encounter+vitals+audit; cancellation rebooking allowed |
| NFR-MAINT-01 | Partly met | Typed and modular; `pnpm typecheck` clean; 24 Vitest tests. Schema still a SQL file, no versioned migrations; no ESLint run |
| NFR-SEC-01 | Partly met | Server-side role gate and resource checks; append-only audit trail exists and is admin-only. Sign-in rate limiting, lockout and password reset still missing; production cookie hardening pending |
| NFR-PRIV-01 | Met | Synthetic data only; no secrets committed; audit detail stores identifiers only |
| NFR-ACC-01 | Partly met | Labelled controls and keyboard-closable modals; no formal WCAG audit |

## Differences from the proposed technology

| Proposal | Built | Consequence |
| --- | --- | --- |
| Prisma | Drizzle ORM over `pg` | Needs Project Manager approval; schema is `db/schema.sql` not Prisma migrations |
| Vitest and Playwright | Vitest unit + integration against the real schema; Node HTTP access script; manual browser checks | No Playwright flow; part of section 2.4-2.6 test plan not implemented |
| Zod + OpenAPI documentation | Zod + Markdown API reference (`docs/api.md`) | No generated OpenAPI specification |
| Secure, HttpOnly, SameSite=Lax cookie | Development settings suited to the preview iframe | Must be tightened before any deployment |
| `audit_events` with insert-only role and trigger | Append-only triggers + revoked UPDATE/DELETE/TRUNCATE (table owner also blocked) | Equivalent guarantee without a separate database role |
| Status values `booked / confirmed / cancelled / completed` | `scheduled / completed / cancelled` | Confirm with the Project Manager |
| Complete appointment and create encounter in one transaction | Two user actions; encounter, vitals and audit are one transaction | Differs from section 7.3 |
| Receptionist data minimisation: scheduling details only | Appointments include a free-text `reason` | Confirm that this is non-clinical |

## Remaining implementation plan (post-MVP)

1. Obtain Project Manager decisions on Drizzle vs Prisma, status values, patient field set and free-text `reason`.
2. Add versioned migrations and baseline the existing schema.
3. Production cookie settings, sign-in rate limiting and lockout, password reset.
4. Extend `verify:access` for `PATCH /api/patients/:id`, `GET /api/audit` and audit-row assertions on each mutation.
5. Add a Playwright flow for AC5 and a keyboard/narrow-screen pass.
6. Repeat the benchmark on a deployed build with audit writes included.
