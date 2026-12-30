import { readBody, route } from '@/lib/api'
import { applyAppointmentAction } from '@/lib/services/appointments'
import { appointmentAction } from '@/lib/validation'

export const PATCH = route<{ id: string }>(['receptionist', 'clinician'], async ({ req, staff, params }) =>
  applyAppointmentAction(staff, params.id, await readBody(req, appointmentAction)),
)
