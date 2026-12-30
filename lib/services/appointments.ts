import 'server-only'
import { and, asc, eq, gte, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appointments, encounters, patients, user } from '@/lib/db/schema'
import { ApiError } from '@/lib/api'
import { recordAudit } from '@/lib/audit'
import { rethrowDbError } from '@/lib/pg-errors'
import type { Staff } from '@/lib/roles'
import type { AppointmentAction, AppointmentCreate } from '@/lib/validation'

export type AppointmentFilters = {
  from?: Date
  to?: Date
  status?: string
  clinicianId?: string
  patientId?: string
  limit: number
}

export async function listAppointments(staff: Staff, f: AppointmentFilters) {
  const clinicianFilter = staff.role === 'clinician' ? staff.id : f.clinicianId

  const rows = await db
    .select({
      id: appointments.id,
      patientId: appointments.patientId,
      clinicianId: appointments.clinicianId,
      startAt: appointments.startAt,
      endAt: appointments.endAt,
      status: appointments.status,
      reason: appointments.reason,
      patientFirstName: patients.firstName,
      patientLastName: patients.lastName,
      patientMrn: patients.mrn,
      clinicianName: user.name,
      encounterId: encounters.id,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(user, eq(user.id, appointments.clinicianId))
    .leftJoin(encounters, eq(encounters.appointmentId, appointments.id))
    .where(
      and(
        clinicianFilter ? eq(appointments.clinicianId, clinicianFilter) : undefined,
        f.patientId ? eq(appointments.patientId, f.patientId) : undefined,
        f.status ? eq(appointments.status, f.status) : undefined,
        f.from ? gte(appointments.startAt, f.from) : undefined,
        f.to ? lt(appointments.startAt, f.to) : undefined,
      ),
    )
    .orderBy(asc(appointments.startAt))
    .limit(f.limit)

  // Whether a clinical encounter exists is clinical information; only clinicians receive it.
  return rows.map(({ encounterId, ...row }) =>
    staff.role === 'clinician' ? { ...row, encounterId } : row,
  )
}

async function assertBookable(patientId: string, clinicianId: string) {
  const [clinician] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, clinicianId), eq(user.role, 'clinician'), eq(user.active, true)))
    .limit(1)
  if (!clinician) throw new ApiError(400, 'clinicianId: not an active clinician')

  const [patient] = await db.select({ id: patients.id }).from(patients).where(eq(patients.id, patientId)).limit(1)
  if (!patient) throw new ApiError(400, 'patientId: patient not found')
}

function assertNotInPast(start: Date) {
  if (start.getTime() < Date.now() - 60_000) {
    throw new ApiError(400, 'startAt: appointments cannot be scheduled in the past')
  }
}

export async function createAppointment(staff: Staff, input: AppointmentCreate) {
  const start = new Date(input.startAt)
  assertNotInPast(start)
  await assertBookable(input.patientId, input.clinicianId)
  const end = new Date(start.getTime() + input.durationMinutes * 60_000)

  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(appointments)
        .values({
          patientId: input.patientId,
          clinicianId: input.clinicianId,
          startAt: start,
          endAt: end,
          reason: input.reason,
          createdBy: staff.id,
        })
        .returning()
      await recordAudit(tx, staff, 'appointment.created', 'appointment', row.id, {
        clinicianId: row.clinicianId,
        startAt: row.startAt.toISOString(),
        endAt: row.endAt.toISOString(),
      })
      return row
    })
  } catch (err) {
    rethrowDbError(err)
  }
}

async function explainFailure(id: string, staff: Staff, wanted: string): Promise<never> {
  const [row] = await db
    .select({ status: appointments.status, clinicianId: appointments.clinicianId, startAt: appointments.startAt })
    .from(appointments)
    .where(eq(appointments.id, id))
    .limit(1)
  if (!row || (staff.role === 'clinician' && row.clinicianId !== staff.id)) {
    throw new ApiError(404, 'Appointment not found')
  }
  if (row.status !== 'scheduled') {
    throw new ApiError(409, `Only scheduled appointments can be ${wanted}; this one is ${row.status}`)
  }
  throw new ApiError(409, 'This appointment cannot be completed before its start time')
}

export async function applyAppointmentAction(staff: Staff, id: string, input: AppointmentAction) {
  if (input.action === 'complete') {
    if (staff.role !== 'clinician') throw new ApiError(403, 'Only the assigned clinician can complete an appointment')
    return db.transaction(async (tx) => {
      const [row] = await tx
        .update(appointments)
        .set({ status: 'completed', updatedAt: new Date() })
        .where(
          and(
            eq(appointments.id, id),
            eq(appointments.clinicianId, staff.id),
            eq(appointments.status, 'scheduled'),
            sql`${appointments.startAt} <= now()`,
          ),
        )
        .returning()
      if (!row) return explainFailure(id, staff, 'completed')
      await recordAudit(tx, staff, 'appointment.completed', 'appointment', row.id, { clinicianId: row.clinicianId })
      return row
    })
  }

  if (staff.role !== 'receptionist') {
    throw new ApiError(403, 'Only receptionists can reschedule or cancel appointments')
  }

  if (input.action === 'cancel') {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .update(appointments)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(and(eq(appointments.id, id), eq(appointments.status, 'scheduled')))
        .returning()
      if (!row) return explainFailure(id, staff, 'cancelled')
      await recordAudit(tx, staff, 'appointment.cancelled', 'appointment', row.id, { clinicianId: row.clinicianId })
      return row
    })
  }

  const start = new Date(input.startAt)
  assertNotInPast(start)
  const end = input.durationMinutes
    ? sql`${start.toISOString()}::timestamptz + ${input.durationMinutes} * interval '1 minute'`
    : sql`${start.toISOString()}::timestamptz + (${appointments.endAt} - ${appointments.startAt})`

  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(appointments)
        .set({ startAt: start, endAt: end, updatedAt: new Date() })
        .where(and(eq(appointments.id, id), eq(appointments.status, 'scheduled')))
        .returning()
      if (!row) return explainFailure(id, staff, 'rescheduled')
      await recordAudit(tx, staff, 'appointment.rescheduled', 'appointment', row.id, {
        clinicianId: row.clinicianId,
        startAt: row.startAt.toISOString(),
        endAt: row.endAt.toISOString(),
      })
      return row
    })
  } catch (err) {
    rethrowDbError(err)
  }
}

export async function listClinicians() {
  return db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(and(eq(user.role, 'clinician'), eq(user.active, true)))
    .orderBy(asc(user.name))
}
