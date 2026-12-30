/**
 * Seeds the NFR benchmark dataset: 1,000 SYNTHETIC patients and 1,000 SYNTHETIC appointments.
 * Requires the demo staff from `pnpm seed`. No real patient data. Idempotent.
 *
 *   pnpm seed:benchmark
 */
import { eq, like } from 'drizzle-orm'
import { db, pool } from '@/lib/db'
import { appointments, patients, user } from '@/lib/db/schema'

const PATIENTS = 1000
const APPOINTMENTS = 1000
const COMPLETED_PAST = 120
const SLOTS_PER_DAY = 16
const CHUNK = 250

const FIRST = ['Alex', 'Sam', 'Jordan', 'Riley', 'Casey', 'Morgan', 'Taylor', 'Jamie', 'Avery', 'Quinn', 'Rowan', 'Skyler']

function slot(dayOffset: number, index: number, minutes = 0) {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + dayOffset)
  d.setUTCHours(8 + Math.floor(index / 2), (index % 2) * 30 + minutes, 0, 0)
  return d
}

async function staffId(email: string) {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1)
  if (!row) throw new Error(`Missing ${email}. Run \`pnpm seed\` first.`)
  return row.id
}

async function main() {
  const receptionist = await staffId('reception@nexora.test')
  const clinicians = [await staffId('clara@nexora.test'), await staffId('omar@nexora.test')]

  const existing = await db.select({ id: patients.id }).from(patients).where(like(patients.mrn, 'NX-BENCH%'))
  if (existing.length >= PATIENTS) {
    console.log(`Benchmark dataset already present (${existing.length} patients). Nothing to do.`)
    await pool.end()
    return
  }

  const patientRows = Array.from({ length: PATIENTS }, (_, i) => ({
    mrn: `NX-BENCH${String(i + 1).padStart(4, '0')}`,
    firstName: FIRST[i % FIRST.length],
    lastName: `Benchsynth${i + 1}`,
    dateOfBirth: `${1940 + (i % 65)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
    sex: (['female', 'male', 'other'] as const)[i % 3],
    phone: `555-${String(1000 + (i % 9000))}`,
    isSynthetic: true,
    createdBy: receptionist,
  }))

  const patientIds: string[] = []
  for (let i = 0; i < patientRows.length; i += CHUNK) {
    const inserted = await db.insert(patients).values(patientRows.slice(i, i + CHUNK)).returning({ id: patients.id })
    patientIds.push(...inserted.map((p) => p.id))
  }
  console.log(`created ${patientIds.length} synthetic patients`)

  // Every patient has one appointment, so a patient never overlaps with themselves.
  // The first block is completed history for the first clinician; the rest is future work split across both clinicians.
  const appointmentRows = Array.from({ length: APPOINTMENTS }, (_, i) => {
    if (i < COMPLETED_PAST) {
      const day = -90 + Math.floor(i / SLOTS_PER_DAY)
      const index = i % SLOTS_PER_DAY
      return {
        patientId: patientIds[i],
        clinicianId: clinicians[0],
        startAt: slot(day, index),
        endAt: slot(day, index, 30),
        status: 'completed' as const,
        reason: '[bench] Completed visit',
        createdBy: receptionist,
      }
    }
    const j = i - COMPLETED_PAST
    const k = Math.floor(j / 2)
    const day = 30 + Math.floor(k / SLOTS_PER_DAY)
    const index = k % SLOTS_PER_DAY
    return {
      patientId: patientIds[i],
      clinicianId: clinicians[j % 2],
      startAt: slot(day, index),
      endAt: slot(day, index, 30),
      status: 'scheduled' as const,
      reason: '[bench] Scheduled visit',
      createdBy: receptionist,
    }
  })

  let created = 0
  for (let i = 0; i < appointmentRows.length; i += CHUNK) {
    const inserted = await db.insert(appointments).values(appointmentRows.slice(i, i + CHUNK)).returning({ id: appointments.id })
    created += inserted.length
  }
  console.log(`created ${created} synthetic appointments`)
  await pool.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
