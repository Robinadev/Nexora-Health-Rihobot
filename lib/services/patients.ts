import 'server-only'
import { and, asc, eq, exists, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appointments, patients } from '@/lib/db/schema'
import { ApiError } from '@/lib/api'
import { recordAudit } from '@/lib/audit'
import { isUniqueViolation } from '@/lib/pg-errors'
import type { Staff } from '@/lib/roles'
import type { PatientInput } from '@/lib/validation'

const patientColumns = {
  id: patients.id,
  mrn: patients.mrn,
  firstName: patients.firstName,
  lastName: patients.lastName,
  dateOfBirth: patients.dateOfBirth,
  sex: patients.sex,
  phone: patients.phone,
  email: patients.email,
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/** Clinicians may only see patients who have an appointment assigned to them. */
function visibleTo(staff: Staff): SQL | undefined {
  if (staff.role !== 'clinician') return undefined
  return exists(
    db
      .select({ one: sql`1` })
      .from(appointments)
      .where(and(eq(appointments.patientId, patients.id), eq(appointments.clinicianId, staff.id))),
  )
}

export async function searchPatients(staff: Staff, query: string, limit: number) {
  const tokens = query
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 3)

  const tokenFilters = tokens.map((token) => {
    const prefix = `${escapeLike(token)}%`
    return or(
      sql`lower(${patients.lastName}) like ${prefix}`,
      sql`lower(${patients.firstName}) like ${prefix}`,
      sql`lower(${patients.mrn}) like ${prefix}`,
    )
  })

  return db
    .select(patientColumns)
    .from(patients)
    .where(and(visibleTo(staff), ...tokenFilters))
    .orderBy(asc(patients.lastName), asc(patients.firstName))
    .limit(limit)
}

export async function getPatient(staff: Staff, id: string) {
  const [row] = await db
    .select(patientColumns)
    .from(patients)
    .where(and(eq(patients.id, id), visibleTo(staff)))
    .limit(1)
  if (!row) throw new ApiError(404, 'Patient not found')
  return row
}

function generateMrn() {
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')
  return `NX-${suffix}`
}

export async function createPatient(staff: Staff, input: PatientInput) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(patients)
          .values({ ...input, mrn: generateMrn(), createdBy: staff.id, isSynthetic: true })
          .returning(patientColumns)
        await recordAudit(tx, staff, 'patient.created', 'patient', row.id, { mrn: row.mrn })
        return row
      })
    } catch (err) {
      if (!isUniqueViolation(err)) throw err
    }
  }
  throw new ApiError(500, 'Could not allocate a medical record number')
}

export async function updatePatient(staff: Staff, id: string, input: PatientInput) {
  return db.transaction(async (tx) => {
    const [row] = await tx.update(patients).set(input).where(eq(patients.id, id)).returning(patientColumns)
    if (!row) throw new ApiError(404, 'Patient not found')
    await recordAudit(tx, staff, 'patient.updated', 'patient', row.id, { mrn: row.mrn })
    return row
  })
}
