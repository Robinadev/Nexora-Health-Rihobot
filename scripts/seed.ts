/**
 * Seeds demo staff and a small SYNTHETIC dataset. No real patient data.
 *
 *   SEED_PASSWORD='<10+ chars>' pnpm seed
 *
 * Idempotent: existing staff emails and the synthetic seed patients are skipped.
 */
import { and, eq, like } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db, pool } from '@/lib/db'
import { appointments, encounters, patients, user, vitals } from '@/lib/db/schema'

const password = process.env.SEED_PASSWORD
if (!password || password.length < 10) {
  console.error('Set SEED_PASSWORD to a value of at least 10 characters.')
  process.exit(1)
}

const STAFF = [
  { name: 'Ada Admin', email: 'admin@nexora.test', role: 'administrator' },
  { name: 'Rene Reception', email: 'reception@nexora.test', role: 'receptionist' },
  { name: 'Dr. Clara Clinician', email: 'clara@nexora.test', role: 'clinician' },
  { name: 'Dr. Omar Clinician', email: 'omar@nexora.test', role: 'clinician' },
] as const

const FIRST = ['Alex', 'Sam', 'Jordan', 'Riley', 'Casey', 'Morgan', 'Taylor', 'Jamie', 'Avery', 'Quinn', 'Rowan', 'Skyler']
const LAST = ['Testpatient', 'Samplewood', 'Mockford', 'Demoson', 'Fakeman', 'Syntheton', 'Placeholder', 'Exampleby']

async function ensureStaff() {
  const ids: Record<string, string> = {}
  for (const s of STAFF) {
    let [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, s.email)).limit(1)
    if (!row) {
      const created = await auth.api.signUpEmail({ body: { name: s.name, email: s.email, password: password! } })
      ;[row] = await db.update(user).set({ role: s.role, active: true }).where(eq(user.id, created.user.id)).returning({ id: user.id })
      console.log(`created ${s.role}: ${s.email}`)
    } else {
      await db.update(user).set({ role: s.role, active: true }).where(eq(user.id, row.id))
      console.log(`exists  ${s.role}: ${s.email}`)
    }
    ids[s.email] = row.id
  }
  return ids
}

async function ensurePatients(createdBy: string) {
  const existing = await db.select({ id: patients.id }).from(patients).where(like(patients.mrn, 'NX-DEMO%'))
  if (existing.length > 0) return existing.map((p) => p.id)

  const rows = Array.from({ length: 24 }, (_, i) => ({
    mrn: `NX-DEMO${String(i + 1).padStart(3, '0')}`,
    firstName: FIRST[i % FIRST.length],
    lastName: `${LAST[i % LAST.length]}${i + 1}`,
    dateOfBirth: `${1950 + ((i * 7) % 55)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
    sex: (['female', 'male', 'other'] as const)[i % 3],
    phone: `555-01${String(i).padStart(2, '0')}`,
    isSynthetic: true,
    createdBy,
  }))
  const inserted = await db.insert(patients).values(rows).returning({ id: patients.id })
  console.log(`created ${inserted.length} synthetic patients`)
  return inserted.map((p) => p.id)
}

function at(dayOffset: number, hour: number, minute = 0) {
  const d = new Date()
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, minute, 0, 0)
  return d
}

async function ensureAppointments(patientIds: string[], clara: string, omar: string, receptionist: string) {
  const [any] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.createdBy, receptionist), like(appointments.reason, '[demo]%')))
    .limit(1)
  if (any) return

  const plan: Array<{ day: number; hour: number; clinician: string; status: 'scheduled' | 'completed'; reason: string }> = [
    { day: -2, hour: 9, clinician: clara, status: 'completed', reason: '[demo] Follow-up visit' },
    { day: -2, hour: 10, clinician: clara, status: 'completed', reason: '[demo] Blood pressure check' },
    { day: -1, hour: 9, clinician: omar, status: 'completed', reason: '[demo] Annual review' },
    { day: 1, hour: 9, clinician: clara, status: 'scheduled', reason: '[demo] New concern' },
    { day: 1, hour: 11, clinician: omar, status: 'scheduled', reason: '[demo] Medication review' },
    { day: 2, hour: 14, clinician: clara, status: 'scheduled', reason: '[demo] Routine check' },
  ]

  const created = await db
    .insert(appointments)
    .values(
      plan.map((p, i) => ({
        patientId: patientIds[i],
        clinicianId: p.clinician,
        startAt: at(p.day, p.hour),
        endAt: at(p.day, p.hour, 30),
        status: p.status,
        reason: p.reason,
        createdBy: receptionist,
      })),
    )
    .returning({ id: appointments.id, patientId: appointments.patientId, clinicianId: appointments.clinicianId, status: appointments.status })

  const done = created.find((a) => a.status === 'completed')
  if (done) {
    const [enc] = await db
      .insert(encounters)
      .values({ appointmentId: done.id, patientId: done.patientId, clinicianId: done.clinicianId, notes: 'Synthetic demo note. No real patient data.' })
      .returning({ id: encounters.id })
    await db.insert(vitals).values({ encounterId: enc.id, heartRateBpm: 72, systolicMmhg: 118, diastolicMmhg: 76, temperatureC: '36.8', spo2Percent: 98 })
  }
  console.log(`created ${created.length} synthetic appointments`)
}

async function main() {
  const ids = await ensureStaff()
  const patientIds = await ensurePatients(ids['reception@nexora.test'])
  await ensureAppointments(patientIds, ids['clara@nexora.test'], ids['omar@nexora.test'], ids['reception@nexora.test'])
  await pool.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
