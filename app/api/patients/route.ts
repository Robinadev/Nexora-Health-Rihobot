import { parseLimit, readBody, route } from '@/lib/api'
import { createPatient, searchPatients } from '@/lib/services/patients'
import { patientInput } from '@/lib/validation'

export const GET = route(['receptionist', 'clinician'], ({ req, staff }) => {
  const url = new URL(req.url)
  const q = (url.searchParams.get('q') ?? '').slice(0, 100)
  return searchPatients(staff, q, parseLimit(url.searchParams.get('limit'), 25, 100))
})

export const POST = route(
  ['receptionist'],
  async ({ req, staff }) => createPatient(staff, await readBody(req, patientInput)),
  201,
)
