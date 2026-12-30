import Link from 'next/link'
import { CalendarDays, ClipboardList, ExternalLink, ScrollText, Users, UserCog } from 'lucide-react'
import { SignOutButton } from '@/components/sign-out-button'
import { Badge } from '@/components/ui/badge'
import { ROLE_LABEL, type Role, type Staff } from '@/lib/roles'
import { REPO_URL } from '@/lib/utils'

const NAV: Record<Role, { href: string; label: string; icon: typeof Users }[]> = {
  administrator: [
    { href: '/staff', label: 'Staff and roles', icon: UserCog },
    { href: '/audit', label: 'Audit log', icon: ScrollText },
  ],
  receptionist: [
    { href: '/appointments', label: 'Appointments', icon: CalendarDays },
    { href: '/patients', label: 'Patients', icon: Users },
  ],
  clinician: [{ href: '/schedule', label: 'My schedule', icon: ClipboardList }],
}

export function AppShell({ staff, children }: { staff: Staff; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex flex-col gap-6 border-b border-border bg-card p-4 md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-primary">Nexora Health</p>
          <p className="text-sm text-muted-foreground">Staff console</p>
        </div>
        <nav aria-label="Primary" className="flex flex-row gap-1 md:flex-col">
          {NAV[staff.role].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              <Icon className="size-4 text-primary" aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">{staff.name}</p>
            <p className="break-all text-xs text-muted-foreground">{staff.email}</p>
            <div>
              <Badge value={staff.role} label={ROLE_LABEL[staff.role]} />
            </div>
          </div>
          <SignOutButton />
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline underline-offset-4"
          >
            GitHub repository
            <ExternalLink className="size-3" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8">
        <p className="mb-4 rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-foreground">
          Synthetic data only. Never enter real patient information.
        </p>
        {children}
      </main>
    </div>
  )
}
