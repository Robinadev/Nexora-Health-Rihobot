import { StaffPanel } from '@/components/staff-panel'
import { requireStaff } from '@/lib/session'

export default async function StaffPage() {
  const staff = await requireStaff(['administrator'])
  return <StaffPanel currentUserId={staff.id} />
}
