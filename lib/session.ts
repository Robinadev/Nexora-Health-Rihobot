import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { isRole, ROLE_HOME, type Role, type Staff } from '@/lib/roles'

export function staffFromSession(
  user: { id: string; name: string; email: string } & Record<string, unknown>,
): Staff | null {
  if (user.active === false) return null
  if (!isRole(user.role)) return null
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}

export const getStaff = cache(async (): Promise<Staff | null> => {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null
  return staffFromSession(session.user as never)
})

export async function requireStaff(roles?: Role[]): Promise<Staff> {
  const staff = await getStaff()
  if (!staff) redirect('/sign-in')
  if (roles && !roles.includes(staff.role)) redirect(ROLE_HOME[staff.role])
  return staff
}
