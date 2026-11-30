import { route } from '@/lib/api'
import { getPatient } from '@/lib/services/patients'

export const GET = route<{ id: string }>(['receptionist', 'clinician'], ({ staff, params }) =>
  getPatient(staff, params.id),
)
