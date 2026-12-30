import { PatientsPanel } from '@/components/patients-panel'
import { requireStaff } from '@/lib/session'

export default async function PatientsPage() {
  await requireStaff(['receptionist'])
  return <PatientsPanel />
}
