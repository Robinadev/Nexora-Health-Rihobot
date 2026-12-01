import { AppointmentsPanel } from '@/components/appointments-panel'
import { requireStaff } from '@/lib/session'

export default async function AppointmentsPage() {
  await requireStaff(['receptionist'])
  return <AppointmentsPanel />
}
