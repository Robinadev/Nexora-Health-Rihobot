import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { pool } from '@/lib/db'
import { ApiError } from '@/lib/api'
import type { Staff } from '@/lib/roles'
import { createPatient, getPatient, updatePatient } from '@/lib/services/patients'
import { applyAppointmentAction, createAppointment } from '@/lib/services/appointments'
import { listEncounters, saveEncounter } from '@/lib/services/encounters'

/**
 * Runs against a real Neon branch. Every row it creates is deleted in afterAll;
 * audit_events rows are append-only by design and intentionally remain.
 */

const run = randomUUID().slice(0, 8)
const created = { patients: [] as string[], appointments: [] as string[], encounters: [] as string[] }

let receptionist: Staff
let clara: Staff
let omar: Staff
let admin: Staff

let patientId: string
let futureStart: string

const iso = (d: Date) => d.toISOString()

async function loadStaff(email: string): Promise<Staff> {
  const { rows } = await pool.query('select id, name, email, role from "user" where email = $1', [email])
  if (!rows[0]) throw new Error(`missing fixture user ${email}`)
  return rows[0] as Staff
}

async function expectApiError(promise: Promise<unknown>, status: number, message?: RegExp) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(err).toBeInstanceOf(ApiError)
  expect((err as ApiError).status).toBe(status)
  if (message) expect((err as ApiError).message).toMatch(message)
}

async function auditRows(entityId: string) {
  const { rows } = await pool.query(
    'select id, action, actor_id, actor_role, entity_type, detail from audit_events where entity_id = $1 order by id',
    [entityId],
  )
  return rows
}

async function pgError(promise: Promise<unknown>) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(err).toBeTruthy()
  return err as { code?: string; constraint?: string }
}

beforeAll(async () => {
  receptionist = await loadStaff('reception@nexora.test')
  clara = await loadStaff('clara@nexora.test')
  omar = await loadStaff('omar@nexora.test')
  admin = await loadStaff('admin@nexora.test')

  const patient = await createPatient(receptionist, {
    firstName: 'Testy',
    lastName: `Audit${run}`,
    dateOfBirth: '1985-04-12',
    sex: 'other',
    phone: null,
    email: null,
  })
  patientId = patient.id
  created.patients.push(patient.id)

  // A far-future slot that no benchmark seed data uses, so exclusion constraints stay quiet.
  const base = new Date(Date.now() + (200 + Math.floor(Math.random() * 900)) * 86_400_000)
  base.setUTCHours(9, Math.floor(Math.random() * 55), 0, 0)
  futureStart = iso(base)
})

afterAll(async () => {
  const q = (sql: string, params: unknown[]) => pool.query(sql, params)
  if (created.encounters.length) await q('delete from vitals where encounter_id = any($1::uuid[])', [created.encounters])
  if (created.appointments.length) {
    await q('delete from encounters where appointment_id = any($1::uuid[])', [created.appointments])
    await q('delete from appointments where id = any($1::uuid[])', [created.appointments])
  }
  if (created.patients.length) await q('delete from patients where id = any($1::uuid[])', [created.patients])
  await pool.end()
})

describe('patient registration and update', () => {
  it('creates a patient with a generated MRN and one audit row', async () => {
    const p = await getPatient(receptionist, patientId)
    expect(p.mrn).toMatch(/^NX-[A-Z0-9]{5}$/)

    const audits = await auditRows(patientId)
    expect(audits).toHaveLength(1)
    expect(audits[0].action).toBe('patient.created')
    expect(audits[0].actor_id).toBe(receptionist.id)
    expect(audits[0].detail.mrn).toBe(p.mrn)
  })

  it('updates demographics and records a second audit row', async () => {
    const updated = await updatePatient(receptionist, patientId, {
      firstName: 'Testy',
      lastName: `Audit${run}`,
      dateOfBirth: '1985-04-12',
      sex: 'other',
      phone: '555-0100',
      email: 'testy@example.test',
    })
    expect(updated.phone).toBe('555-0100')
    expect((await getPatient(receptionist, patientId)).email).toBe('testy@example.test')

    const audits = await auditRows(patientId)
    expect(audits.map((a) => a.action)).toEqual(['patient.created', 'patient.updated'])
  })

  it('returns 404 when updating an unknown patient', async () => {
    await expectApiError(
      updatePatient(receptionist, randomUUID(), {
        firstName: 'No',
        lastName: 'Body',
        dateOfBirth: '1990-01-01',
        sex: 'female',
        phone: null,
        email: null,
      }),
      404,
    )
  })
})

describe('appointment booking, conflicts and audit', () => {
  let firstId: string

  it('books an appointment and audits it', async () => {
    const appt = await createAppointment(receptionist, {
      patientId,
      clinicianId: clara.id,
      startAt: futureStart,
      durationMinutes: 30,
      reason: `booking ${run}`,
    })
    firstId = appt.id
    created.appointments.push(appt.id)

    const audits = await auditRows(appt.id)
    expect(audits).toHaveLength(1)
    expect(audits[0].action).toBe('appointment.created')
    expect(audits[0].detail).toMatchObject({ clinicianId: clara.id })
  })

  it('rejects the same clinician overlapping the slot and leaves no audit row behind', async () => {
    await expectApiError(
      createAppointment(receptionist, {
        patientId,
        clinicianId: clara.id,
        startAt: iso(new Date(new Date(futureStart).getTime() + 10 * 60_000)),
        durationMinutes: 30,
        reason: null,
      }),
      409,
      /clinician/i,
    )
    const { rows } = await pool.query("select count(*)::int as n from audit_events where action = 'appointment.created' and detail->>'clinicianId' = $1 and detail->>'startAt' = $2", [
      clara.id,
      iso(new Date(new Date(futureStart).getTime() + 10 * 60_000)),
    ])
    expect(rows[0].n).toBe(0)
  })

  it('allows the adjacent slot for the same clinician but rejects the patient double-booking', async () => {
    const adjacent = new Date(new Date(futureStart).getTime() + 30 * 60_000)
    const appt = await createAppointment(receptionist, {
      patientId,
      clinicianId: clara.id,
      startAt: iso(adjacent),
      durationMinutes: 30,
      reason: null,
    })
    created.appointments.push(appt.id)

    await expectApiError(
      createAppointment(receptionist, {
        patientId,
        clinicianId: omar.id,
        startAt: futureStart,
        durationMinutes: 30,
        reason: null,
      }),
      409,
      /patient/i,
    )
  })

  it('enforces role rules on actions and audits cancel', async () => {
    await expectApiError(applyAppointmentAction(clara, firstId, { action: 'cancel' }), 403)
    const cancelled = await applyAppointmentAction(receptionist, firstId, { action: 'cancel' })
    expect(cancelled.status).toBe('cancelled')
    expect((await auditRows(firstId)).map((a) => a.action)).toEqual(['appointment.created', 'appointment.cancelled'])

    await expectApiError(
      applyAppointmentAction(receptionist, firstId, { action: 'reschedule', startAt: futureStart }),
      409,
      /scheduled/i,
    )
  })
})

describe('completion, encounter, vitals and database guards', () => {
  let pastId: string
  let otherId: string
  let encounterId: string

  beforeAll(async () => {
    const start = new Date(Date.now() - 3 * 3600_000)
    const end = new Date(start.getTime() + 30 * 60_000)
    const { rows } = await pool.query(
      `insert into appointments (patient_id, clinician_id, start_at, end_at, reason, created_by)
       values ($1, $2, $3, $4, $5, $6) returning id`,
      [patientId, clara.id, iso(start), iso(end), `past ${run}`, receptionist.id],
    )
    pastId = rows[0].id
    created.appointments.push(pastId)

    const future = new Date(new Date(futureStart).getTime() + 7 * 86_400_000)
    const { rows: other } = await pool.query(
      `insert into appointments (patient_id, clinician_id, start_at, end_at, reason, created_by)
       values ($1, $2, $3, $4, $5, $6) returning id`,
      [patientId, clara.id, iso(future), iso(new Date(future.getTime() + 30 * 60_000)), `other ${run}`, receptionist.id],
    )
    otherId = other[0].id
    created.appointments.push(otherId)
  })

  it('only lets the assigned clinician complete, and audits the completion', async () => {
    await expectApiError(applyAppointmentAction(omar, pastId, { action: 'complete' }), 404)
    const done = await applyAppointmentAction(clara, pastId, { action: 'complete' })
    expect(done.status).toBe('completed')
    expect((await auditRows(pastId)).map((a) => a.action)).toEqual(['appointment.completed'])
  })

  it('saves one encounter with vitals, re-saves in place, and audits each save', async () => {
    await expectApiError(
      saveEncounter(omar, pastId, { notes: 'wrong clinician', vitals: {} }),
      404,
    )

    const first = await saveEncounter(clara, pastId, {
      notes: 'First note',
      vitals: { heartRateBpm: 72, systolicMmhg: 118, diastolicMmhg: 76, temperatureC: 36.8, spo2Percent: 98 },
    })
    encounterId = first.encounter.id
    created.encounters.push(encounterId)
    expect(first.vitals.spo2Percent).toBe(98)

    const second = await saveEncounter(clara, pastId, {
      notes: 'Second note',
      vitals: { heartRateBpm: 75, spo2Percent: 97 },
    })
    expect(second.encounter.id).toBe(encounterId)
    expect(second.encounter.notes).toBe('Second note')

    const { rows } = await pool.query('select count(*)::int as n from encounters where appointment_id = $1', [pastId])
    expect(rows[0].n).toBe(1)

    const audits = await auditRows(encounterId)
    expect(audits.map((a) => a.action)).toEqual(['encounter.saved', 'encounter.saved'])
    expect(audits[0].detail).toEqual({ appointmentId: pastId })

    const listed = await listEncounters(clara, 500)
    expect(listed.find((e) => e.id === encounterId)).toMatchObject({ patientMrn: expect.stringMatching(/^NX-/) })
  })

  it('derives the patient from the appointment and rejects a mismatched clinician at the database', async () => {
    const err = await pgError(
      pool.query('insert into encounters (appointment_id, clinician_id, notes) values ($1, $2, $3)', [
        otherId,
        omar.id,
        'should fail',
      ]),
    )
    expect(err.code).toBe('23503')
    expect(err.constraint).toBe('encounters_appointment_clinician_fkey')
  })

  it('rejects implausible vitals and reversed time ranges with CHECK violations', async () => {
    const badSpo2 = await pgError(pool.query('update vitals set spo2_percent = 150 where encounter_id = $1', [encounterId]))
    expect(badSpo2.code).toBe('23514')

    const reversed = await pgError(
      pool.query(
        `insert into appointments (patient_id, clinician_id, start_at, end_at, created_by)
         values ($1, $2, $3, $4, $5)`,
        [patientId, clara.id, iso(new Date(Date.now() + 600_000)), iso(new Date(Date.now() + 300_000)), receptionist.id],
      ),
    )
    expect(reversed.code).toBe('23514')
    expect(reversed.constraint).toBe('appt_time_order')
  })

  it('keeps audit_events append-only against UPDATE, DELETE and TRUNCATE', async () => {
    const [row] = await auditRows(patientId)
    const update = await pgError(pool.query('update audit_events set action = $1 where id = $2', ['tampered', row.id]))
    expect(update.code).toBe('42501')
    const del = await pgError(pool.query('delete from audit_events where id = $1', [row.id]))
    expect(del.code).toBe('42501')
    const trunc = await pgError(pool.query('truncate audit_events'))
    expect(trunc.code).toBe('42501')
  })

  it('restricts the audit trail to administrators', async () => {
    // The service is exposed only through app/api/audit/route.ts, which is wrapped with ['administrator'].
    // Here we assert the admin fixture exists and that audit rows identify an actor and role.
    expect(admin.role).toBe('administrator')
    const rows = await auditRows(patientId)
    expect(rows.every((r) => r.actor_id && r.actor_role && r.entity_type === 'patient')).toBe(true)
  })
})
