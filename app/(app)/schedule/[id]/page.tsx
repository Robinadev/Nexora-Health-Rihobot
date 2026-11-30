import { EncounterForm } from '@/components/encounter-form'
import { requireStaff } from '@/lib/session'

export default async function EncounterPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff(['clinician'])
  const { id } = await params
  return <EncounterForm appointmentId={id} />
}
