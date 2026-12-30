/**
 * NFR benchmark runner. Use against a production build, after `pnpm seed` and `pnpm seed:benchmark`.
 *
 *   SEED_PASSWORD='...' BASE_URL=http://localhost:3100 node scripts/benchmark.mjs [--out results.json]
 *
 * Profile: 10 concurrent workers, 100 requests per operation, synthetic data only.
 * Targets under test: p95 <= 2000 ms for reads, p95 <= 3000 ms for writes.
 * Writes are cleaned up afterwards (created appointments are cancelled).
 */
import { writeFileSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const PASSWORD = process.env.SEED_PASSWORD
const CONCURRENCY = 10
const REQUESTS = 100
const READ_P95_MS = 2000
const WRITE_P95_MS = 3000

if (!PASSWORD) {
  console.error('Set SEED_PASSWORD to the password used when seeding.')
  process.exit(2)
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

const call = (cookie) => async (method, path, body) => {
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

function percentile(sorted, p) {
  if (sorted.length === 0) return NaN
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]
}

async function measure(name, kind, makeRequest) {
  const latencies = []
  let failures = 0
  let next = 0
  const started = performance.now()
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < REQUESTS) {
        const i = next++
        const t0 = performance.now()
        let ok = false
        try {
          ok = await makeRequest(i)
        } catch {}
        latencies.push(performance.now() - t0)
        if (!ok) failures++
      }
    }),
  )
  const wall = (performance.now() - started) / 1000
  const sorted = [...latencies].sort((a, b) => a - b)
  const target = kind === 'read' ? READ_P95_MS : WRITE_P95_MS
  const p95 = percentile(sorted, 95)
  return {
    operation: name,
    kind,
    requests: latencies.length,
    failures,
    p50_ms: Math.round(percentile(sorted, 50)),
    p95_ms: Math.round(p95),
    p99_ms: Math.round(percentile(sorted, 99)),
    max_ms: Math.round(sorted.at(-1)),
    throughput_rps: Number((latencies.length / wall).toFixed(1)),
    target_p95_ms: target,
    verdict: failures > 0 ? 'INVALID (failed requests)' : p95 <= target ? 'within target' : 'exceeds target',
  }
}

const recep = call(await signIn('reception@nexora.test'))
const clara = call(await signIn('clara@nexora.test'))

const count = await recep('GET', '/api/patients?q=Benchsynth&limit=100')
const benchPatients = (count.json ?? []).filter((p) => p.lastName?.startsWith('Benchsynth'))
if (benchPatients.length === 0) {
  console.error('Benchmark dataset not found. Run `pnpm seed:benchmark` first.')
  process.exit(2)
}

const completed = (await clara('GET', '/api/appointments?status=completed&limit=500')).json ?? []
const completedBench = completed.filter((a) => a.reason?.startsWith('[bench]'))
if (completedBench.length === 0) {
  console.error('No completed benchmark appointments found.')
  process.exit(2)
}
const clinicians = (await recep('GET', '/api/clinicians')).json ?? []

const created = []
const baseDay = Date.now() + 500 * 86_400_000 + Math.floor(Math.random() * 3000) * 86_400_000
const slotStart = (i) => new Date(baseDay + i * 30 * 60_000).toISOString()

const results = []
results.push(
  await measure('Search patients by name prefix', 'read', async (i) => {
    const r = await recep('GET', `/api/patients?q=Benchsynth${(i * 7) % 1000}&limit=25`)
    return r.status === 200
  }),
)
results.push(
  await measure('List day of appointments (receptionist)', 'read', async (i) => {
    const day = new Date(Date.now() + (30 + (i % 30)) * 86_400_000)
    const from = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()))
    const to = new Date(from.getTime() + 86_400_000)
    const r = await recep('GET', `/api/appointments?from=${from.toISOString()}&to=${to.toISOString()}&limit=100`)
    return r.status === 200
  }),
)
results.push(
  await measure('Read encounter (clinician)', 'read', async (i) => {
    const r = await clara('GET', `/api/appointments/${completedBench[i % completedBench.length].id}/encounter`)
    return r.status === 200
  }),
)
results.push(
  await measure('Create appointment (receptionist)', 'write', async (i) => {
    const r = await recep('POST', '/api/appointments', {
      patientId: benchPatients[i % benchPatients.length].id,
      clinicianId: clinicians[i % clinicians.length].id,
      startAt: slotStart(i),
      durationMinutes: 30,
      reason: 'Synthetic benchmark',
    })
    if (r.status === 201) created.push(r.json.id)
    return r.status === 201
  }),
)
results.push(
  await measure('Save encounter with vitals (clinician)', 'write', async (i) => {
    const r = await clara('PUT', `/api/appointments/${completedBench[i % completedBench.length].id}/encounter`, {
      notes: `Synthetic benchmark note ${i}`,
      vitals: { heartRateBpm: 60 + (i % 40), systolicMmhg: 110 + (i % 20), diastolicMmhg: 70 + (i % 15) },
    })
    return r.status === 200
  }),
)
const toCancel = [...created]
results.push(
  await measure('Cancel appointment (receptionist)', 'write', async (i) => {
    const id = toCancel[i]
    if (!id) return false
    const r = await recep('PATCH', `/api/appointments/${id}`, { action: 'cancel' })
    return r.status === 200
  }),
)

const summary = {
  measuredAt: new Date().toISOString(),
  baseUrl: BASE,
  node: process.version,
  profile: { concurrentUsers: CONCURRENCY, requestsPerOperation: REQUESTS },
  results,
}
console.table(results)
if (process.argv.includes('--out')) {
  const path = process.argv[process.argv.indexOf('--out') + 1]
  writeFileSync(path, JSON.stringify(summary, null, 2))
  console.log(`wrote ${path}`)
}
process.exit(results.some((r) => r.failures > 0) ? 1 : 0)
