import { requireStaff } from '@/lib/session'
import { listAuditEvents } from '@/lib/services/audit'
import { ROLE_LABEL, isRole } from '@/lib/roles'

export const metadata = { title: 'Audit log' }

export default async function AuditPage() {
  await requireStaff(['administrator'])
  const events = await listAuditEvents({ limit: 200 })

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-semibold text-balance">Audit log</h1>
        <p className="text-sm text-muted-foreground text-pretty">
          Append-only record of staff changes to patients, appointments, encounters and accounts. Newest first, up to 200
          entries. Times are UTC.
        </p>
      </header>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Time</th>
              <th className="px-4 py-2 font-medium">Actor</th>
              <th className="px-4 py-2 font-medium">Action</th>
              <th className="px-4 py-2 font-medium">Record</th>
              <th className="px-4 py-2 font-medium">Detail</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-mono text-xs whitespace-nowrap">
                  {e.at.toISOString().replace('T', ' ').slice(0, 19)}
                </td>
                <td className="px-4 py-2">
                  <span className="font-medium">{e.actorName ?? e.actorRole}</span>
                  <span className="block text-xs text-muted-foreground">
                    {isRole(e.actorRole) ? ROLE_LABEL[e.actorRole] : e.actorRole}
                  </span>
                </td>
                <td className="px-4 py-2 font-mono text-xs whitespace-nowrap">{e.action}</td>
                <td className="px-4 py-2">
                  <span className="capitalize">{e.entityType}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{e.entityId}</span>
                </td>
                <td className="px-4 py-2 font-mono text-xs break-all text-muted-foreground">
                  {Object.keys(e.detail as object).length > 0 ? JSON.stringify(e.detail) : '-'}
                </td>
              </tr>
            ))}
            {events.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No audit events recorded yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  )
}
