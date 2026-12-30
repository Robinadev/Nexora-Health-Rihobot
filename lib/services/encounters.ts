import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appointments, encounters, patients, vitals } from '@/lib/db/schema'
import { ApiError } from '@/lib/api'
import { recordAudit } from '@/lib/audit'
import type { Staff } from '@/lib/roles'
import type { EncounterInput } from '@/lib/validation'

const vitalsColumns = {
  heartRateBpm: vitals.heartRateBpm,
  systolicMmhg: vitals.systolicMmhg,
  diastolicMmhg: vitals.diastolicMmhg,
  temperatureC: vitals.temperatureC,
  spo2Percent: vitals.spo2Percent,
  weightKg: vitals.weightKg,
  heightCm: vitals.heightCm,
  recordedAt: vitals.recordedAt,
}

/** Loads an appointment only if it is assigned to this clinician. */
async function ownAppointment(staff: Staff, appointmentId: string) {
  const [row] = await db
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
      patientDob: patients.dateOfBirth,
      patientSex: patients.sex,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(and(eq(appointments.id, appointmentId), eq(appointments.clinicianId, staff.id)))
    .limit(1)
  if (!row) throw new ApiError(404, 'Appointment not found')
  return row
}

export async function getEncounterForAppointment(staff: Staff, appointmentId: string) {
  const appointment = await ownAppointment(staff, appointmentId)

  const [encounter] = await db
    .select({ id: encounters.id, notes: encounters.notes, updatedAt: encounters.updatedAt })
    .from(encounters)
    .where(eq(encounters.appointmentId, appointmentId))
    .limit(1)

  const [vitalsRow] = encounter
    ? await db.select(vitalsColumns).from(vitals).where(eq(vitals.encounterId, encounter.id)).limit(1)
    : []

  return { appointment, encounter: encounter ?? null, vitals: vitalsRow ?? null }
}

const asDecimal = (n: number | null | undefined) => (n === null || n === undefined ? null : n.toFixed(1))

export async function saveEncounter(staff: Staff, appointmentId: string, input: EncounterInput) {
  const appointment = await ownAppointment(staff, appointmentId)
  if (appointment.status !== 'completed') {
    throw new ApiError(409, 'Encounters can only be recorded for completed appointments')
  }

  const v = input.vitals
  const vitalValues = {
    heartRateBpm: v.heartRateBpm ?? null,
    systolicMmhg: v.systolicMmhg ?? null,
    diastolicMmhg: v.diastolicMmhg ?? null,
    temperatureC: asDecimal(v.temperatureC),
    spo2Percent: v.spo2Percent ?? null,
    weightKg: asDecimal(v.weightKg),
    heightCm: asDecimal(v.heightCm),
  }

  return db.transaction(async (tx) => {
    const [encounter] = await tx
      .insert(encounters)
      .values({
        appointmentId,
        clinicianId: staff.id,
        notes: input.notes,
      })
      .onConflictDoUpdate({
        target: encounters.appointmentId,
        set: { notes: input.notes, updatedAt: new Date() },
      })
      .returning({ id: encounters.id, notes: encounters.notes, updatedAt: encounters.updatedAt })

    const [vitalsRow] = await tx
      .insert(vitals)
      .values({ encounterId: encounter.id, ...vitalValues })
      .onConflictDoUpdate({
        target: vitals.encounterId,
        set: { ...vitalValues, recordedAt: new Date() },
      })
      .returning(vitalsColumns)

    await recordAudit(tx, staff, 'encounter.saved', 'encounter', encounter.id, { appointmentId })
    return { encounter, vitals: vitalsRow }
  })
}

export async function listEncounters(staff: Staff, limit: number) {
  return db
    .select({
      id: encounters.id,
      appointmentId: encounters.appointmentId,
      updatedAt: encounters.updatedAt,
      startAt: appointments.startAt,
      patientFirstName: patients.firstName,
      patientLastName: patients.lastName,
      patientMrn: patients.mrn,
    })
    .from(encounters)
    .innerJoin(appointments, eq(appointments.id, encounters.appointmentId))
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(eq(encounters.clinicianId, staff.id))
    .orderBy(desc(appointments.startAt))
    .limit(limit)
}
