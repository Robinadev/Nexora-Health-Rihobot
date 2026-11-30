import { AppShell } from '@/components/app-shell'
import { requireStaff } from '@/lib/session'

export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff()
  return <AppShell staff={staff}>{children}</AppShell>
}
