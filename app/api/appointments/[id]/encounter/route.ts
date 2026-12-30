import { readBody, route } from '@/lib/api'
import { getEncounterForAppointment, saveEncounter } from '@/lib/services/encounters'
import { encounterInput } from '@/lib/validation'

export const GET = route<{ id: string }>(['clinician'], ({ staff, params }) =>
  getEncounterForAppointment(staff, params.id),
)

export const PUT = route<{ id: string }>(['clinician'], async ({ req, staff, params }) =>
  saveEncounter(staff, params.id, await readBody(req, encounterInput)),
)
