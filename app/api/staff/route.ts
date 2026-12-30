import { readBody, route } from '@/lib/api'
import { createStaff, listStaff } from '@/lib/services/staff'
import { staffCreate } from '@/lib/validation'

export const GET = route(['administrator'], () => listStaff())

export const POST = route(
  ['administrator'],
  async ({ req, staff }) => createStaff(staff, await readBody(req, staffCreate)),
  201,
)
