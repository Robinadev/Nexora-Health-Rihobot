import { SchedulePanel } from '@/components/schedule-panel'
import { requireStaff } from '@/lib/session'

export default async function SchedulePage() {
  await requireStaff(['clinician'])
  return <SchedulePanel />
}
