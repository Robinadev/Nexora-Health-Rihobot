import { route } from '@/lib/api'
import { listClinicians } from '@/lib/services/appointments'

export const GET = route(['receptionist'], () => listClinicians())
