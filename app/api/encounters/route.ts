import { parseLimit, route } from '@/lib/api'
import { listEncounters } from '@/lib/services/encounters'

export const GET = route(['clinician'], ({ req, staff }) =>
  listEncounters(staff, parseLimit(new URL(req.url).searchParams.get('limit'), 50, 200)),
)
