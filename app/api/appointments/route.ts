import { ApiError, parseLimit, readBody, route } from '@/lib/api'
import { createAppointment, listAppointments } from '@/lib/services/appointments'
import { appointmentCreate } from '@/lib/validation'

function parseDate(value: string | null, name: string) {
  if (!value) return undefined
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) throw new ApiError(400, `${name}: invalid date`)
  return d
}

export const GET = route(['receptionist', 'clinician'], ({ req, staff }) => {
  const p = new URL(req.url).searchParams
  return listAppointments(staff, {
    from: parseDate(p.get('from'), 'from'),
    to: parseDate(p.get('to'), 'to'),
    status: p.get('status') || undefined,
    clinicianId: p.get('clinicianId') || undefined,
    patientId: p.get('patientId') || undefined,
    limit: parseLimit(p.get('limit'), 100, 500),
  })
})

export const POST = route(
  ['receptionist'],
  async ({ req, staff }) => createAppointment(staff, await readBody(req, appointmentCreate)),
  201,
)
