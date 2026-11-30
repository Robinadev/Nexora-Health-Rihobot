import { redirect } from 'next/navigation'
import { ExternalLink, ShieldCheck } from 'lucide-react'
import { SignInForm } from '@/components/sign-in-form'
import { getStaff } from '@/lib/session'
import { ROLE_HOME } from '@/lib/roles'
import { REPO_URL } from '@/lib/utils'

export default async function SignInPage() {
  const staff = await getStaff()
  if (staff) redirect(ROLE_HOME[staff.role])

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-lg border border-border bg-card p-6 shadow-sm">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-xs uppercase tracking-widest text-primary">Nexora Health</p>
          <h1 className="text-2xl font-semibold text-balance">Staff sign in</h1>
          <p className="text-sm text-muted-foreground text-pretty">
            Accounts are issued by a clinic administrator.
          </p>
        </div>
        <SignInForm />
        <p className="flex items-start gap-2 rounded-md bg-muted p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span>Development build. Contains synthetic data only. Never enter real patient information.</span>
        </p>
      </div>
      <a
        href={REPO_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 text-sm font-medium text-primary underline underline-offset-4"
      >
        View the GitHub repository
        <ExternalLink className="size-4" aria-hidden />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </main>
  )
}
