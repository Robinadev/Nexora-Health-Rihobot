import { readBody, route } from '@/lib/api'
import { getPatient, updatePatient } from '@/lib/services/patients'
import { patientInput } from '@/lib/validation'

export const GET = route<{ id: string }>(['receptionist', 'clinician'], ({ staff, params }) =>
  getPatient(staff, params.id),
)

export const PATCH = route<{ id: string }>(['receptionist'], async ({ req, staff, params }) =>
  updatePatient(staff, params.id, await readBody(req, patientInput)),
)
