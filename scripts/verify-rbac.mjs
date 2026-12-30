/**
 * End-to-end check of role boundaries, overlap prevention and the encounter gate.
 * Runs against a live dev or preview server using the synthetic seed accounts.
 *
 *   SEED_PASSWORD='<password used for the seed>' BASE_URL=http://localhost:3000 node scripts/verify-rbac.mjs
 *
 * Appointments it creates are cancelled afterwards. Synthetic data only.
 */
const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const PASSWORD = process.env.SEED_PASSWORD
if (!PASSWORD) {
  console.error('Set SEED_PASSWORD to the password used when seeding.')
  process.exit(2)
}

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

async function signIn(email) {
  const res = await fetch(`${BASE}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  if (!res.ok) throw new Error(`Sign-in failed for ${email}: ${res.status}`)
  return res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
}

function client(cookie) {
  return async (method, path, body) => {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { cookie, origin: BASE, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    let json = null
    try {
      json = await res.json()
    } catch {}
    return { status: res.status, json }
  }
}

const anon = await fetch(`${BASE}/api/patients`)
check('Unauthenticated request is rejected', anon.status === 401, `status ${anon.status}`)

const admin = client(await signIn('admin@nexora.test'))
const recep = client(await signIn('reception@nexora.test'))
const clara = client(await signIn('clara@nexora.test'))
const omar = client(await signIn('omar@nexora.test'))

// Administrator: staff management only, no clinical or scheduling data.
check('Admin can list staff', (await admin('GET', '/api/staff')).status === 200)
for (const path of ['/api/patients', '/api/appointments', '/api/encounters']) {
  const r = await admin('GET', path)
  check(`Admin is denied ${path}`, r.status === 403, `status ${r.status}`)
}

// Receptionist: patients and appointments, no clinical data, no staff admin.
const patientsRes = await recep('GET', '/api/patients?limit=12')
check('Receptionist can search patients', patientsRes.status === 200 && Array.isArray(patientsRes.json))
const patients = patientsRes.json ?? []
const apptsRes = await recep('GET', '/api/appointments?limit=50')
check('Receptionist can list appointments', apptsRes.status === 200)
check(
  'Receptionist appointment rows carry no encounter information',
  (apptsRes.json ?? []).every((a) => !('encounterId' in a)),
)
for (const path of ['/api/staff', '/api/encounters']) {
  const r = await recep('GET', path)
  check(`Receptionist is denied ${path}`, r.status === 403, `status ${r.status}`)
}

// Clinician: only assigned appointments.
const claraAppts = await clara('GET', '/api/appointments?limit=500')
check('Clinician can list appointments', claraAppts.status === 200)
const claraId = claraAppts.json?.[0]?.clinicianId
check(
  'Clinician sees only their own appointments',
  (claraAppts.json ?? []).length > 0 && claraAppts.json.every((a) => a.clinicianId === claraId),
  `${claraAppts.json?.length ?? 0} rows`,
)
const omarAppts = await omar('GET', '/api/appointments?limit=500')
const omarId = omarAppts.json?.[0]?.clinicianId
check(
  'Clinicians do not see each other\'s appointments',
  omarId && omarId !== claraId && omarAppts.json.every((a) => a.clinicianId === omarId),
)
check('Clinician cannot register patients', (await clara('POST', '/api/patients', {})).status === 403)
check('Clinician cannot create appointments', (await clara('POST', '/api/appointments', {})).status === 403)

// Overlap prevention. Far-future slot with a random day so reruns do not collide.
const created = []
const day = new Date()
day.setUTCDate(day.getUTCDate() + 200 + Math.floor(Math.random() * 3000))
day.setUTCHours(9, 0, 0, 0)
const at = (minutes) => new Date(day.getTime() + minutes * 60_000).toISOString()
const book = async (patient, clinicianId, minutes, duration = 30) => {
  const r = await recep('POST', '/api/appointments', {
    patientId: patient.id,
    clinicianId,
    startAt: at(minutes),
    durationMinutes: duration,
    reason: 'Synthetic verification',
  })
  if (r.status === 201) created.push(r.json.id)
  return r
}

const [pA, pB] = patients
const a1 = await book(pA, claraId, 0)
check('Receptionist creates an appointment', a1.status === 201, `status ${a1.status}`)
const clash = await book(pB, claraId, 15)
check('Overlapping booking for the same clinician is rejected', clash.status === 409, `status ${clash.status}`)
const patientClash = await book(pA, omarId, 10)
check('Overlapping booking for the same patient is rejected', patientClash.status === 409, `status ${patientClash.status}`)
const adjacent = await book(pB, claraId, 30)
check('Back-to-back appointments are allowed', adjacent.status === 201, `status ${adjacent.status}`)
const resched = await recep('PATCH', `/api/appointments/${adjacent.json?.id}`, { action: 'reschedule', startAt: at(10) })
check('Rescheduling into an overlap is rejected', resched.status === 409, `status ${resched.status}`)
const moved = await recep('PATCH', `/api/appointments/${adjacent.json?.id}`, { action: 'reschedule', startAt: at(60) })
check('Rescheduling to a free slot succeeds', moved.status === 200, `status ${moved.status}`)
const cancelled = await recep('PATCH', `/api/appointments/${a1.json?.id}`, { action: 'cancel' })
check('Receptionist cancels an appointment', cancelled.status === 200, `status ${cancelled.status}`)
const reuse = await book(pB, claraId, 0)
check('A cancelled slot can be booked again', reuse.status === 201, `status ${reuse.status}`)
const past = await recep('POST', '/api/appointments', {
  patientId: pA.id,
  clinicianId: claraId,
  startAt: new Date(Date.now() - 86_400_000).toISOString(),
  durationMinutes: 30,
})
check('Booking in the past is rejected', past.status === 400, `status ${past.status}`)

// Concurrent double-booking: many writers, one slot, exactly one winner.
const raceDay = at(60 * 24 * 3)
const racers = patients.slice(0, Math.min(10, patients.length))
const race = await Promise.all(
  racers.map((p) =>
    recep('POST', '/api/appointments', {
      patientId: p.id,
      clinicianId: omarId,
      startAt: raceDay,
      durationMinutes: 30,
    }),
  ),
)
for (const r of race) if (r.status === 201) created.push(r.json.id)
const wins = race.filter((r) => r.status === 201).length
const conflicts = race.filter((r) => r.status === 409).length
check(
  `Concurrent double-booking yields exactly one booking (${racers.length} simultaneous requests)`,
  wins === 1 && conflicts === racers.length - 1,
  `${wins} created, ${conflicts} conflicts`,
)

// Encounters: only the assigned clinician, only for completed appointments.
const futureId = reuse.json?.id
const early = await clara('PUT', `/api/appointments/${futureId}/encounter`, { notes: 'x', vitals: {} })
check('Encounter on a not-yet-completed appointment is rejected', early.status === 409, `status ${early.status}`)
const completeEarly = await clara('PATCH', `/api/appointments/${futureId}`, { action: 'complete' })
check('Appointment cannot be completed before its start time', completeEarly.status === 409, `status ${completeEarly.status}`)
const otherComplete = await omar('PATCH', `/api/appointments/${futureId}`, { action: 'complete' })
check('A non-assigned clinician cannot complete it', [403, 404].includes(otherComplete.status), `status ${otherComplete.status}`)

const done = (claraAppts.json ?? []).find((a) => a.status === 'completed')
if (done) {
  const save = await clara('PUT', `/api/appointments/${done.id}/encounter`, {
    notes: 'Synthetic verification note.',
    vitals: { heartRateBpm: 72, systolicMmhg: 118, diastolicMmhg: 76, temperatureC: 36.8, spo2Percent: 98 },
  })
  check('Assigned clinician saves an encounter with vitals', save.status === 200, `status ${save.status}`)
  const read = await clara('GET', `/api/appointments/${done.id}/encounter`)
  check('Assigned clinician reads it back', read.status === 200 && JSON.stringify(read.json).includes('Synthetic verification note.'))
  const badVitals = await clara('PUT', `/api/appointments/${done.id}/encounter`, { notes: '', vitals: { heartRateBpm: 9999 } })
  check('Out-of-range vitals are rejected', badVitals.status === 400, `status ${badVitals.status}`)
  for (const [who, c] of [['Receptionist', recep], ['Administrator', admin]]) {
    const r = await c('GET', `/api/appointments/${done.id}/encounter`)
    check(`${who} cannot read notes or vitals`, r.status === 403, `status ${r.status}`)
  }
  const other = await omar('GET', `/api/appointments/${done.id}/encounter`)
  check('A different clinician cannot read it', [403, 404].includes(other.status), `status ${other.status}`)
} else {
  check('Encounter checks (needs a completed seeded appointment)', false, 'none found')
}

for (const id of created) await recep('PATCH', `/api/appointments/${id}`, { action: 'cancel' })

const failed = results.filter((r) => !r.ok).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
