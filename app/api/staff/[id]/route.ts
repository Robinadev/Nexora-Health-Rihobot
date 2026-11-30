import { readBody, route } from '@/lib/api'
import { updateStaff } from '@/lib/services/staff'
import { staffUpdate } from '@/lib/validation'

export const PATCH = route<{ id: string }>(['administrator'], async ({ req, staff, params }) =>
  updateStaff(staff, params.id, await readBody(req, staffUpdate)),
)
