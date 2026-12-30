import { redirect } from 'next/navigation'
import { getStaff } from '@/lib/session'
import { ROLE_HOME } from '@/lib/roles'

export default async function Home() {
  const staff = await getStaff()
  redirect(staff ? ROLE_HOME[staff.role] : '/sign-in')
}
