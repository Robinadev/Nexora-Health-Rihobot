'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus, ShieldOff } from 'lucide-react'
import { fetcher, sendJson } from '@/lib/client-api'
import { ROLES, ROLE_LABEL, type Role } from '@/lib/roles'
import type { StaffRow } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FormError, Input, Select } from '@/components/ui/form-controls'
import { Modal } from '@/components/ui/modal'

export function StaffPanel({ currentUserId }: { currentUserId: string }) {
  const { data, error, isLoading, mutate } = useSWR<StaffRow[]>('/api/staff', fetcher)
  const [creating, setCreating] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  async function update(id: string, patch: { role?: Role; active?: boolean }) {
    setActionError(null)
    try {
      await sendJson('PATCH', `/api/staff/${id}`, patch)
      await mutate()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update staff member')
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-balance">Staff and roles</h1>
          <p className="text-sm text-muted-foreground">Changing a role or deactivating an account ends that person&apos;s sessions immediately.</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden />
          Add staff member
        </Button>
      </header>

      <p className="flex items-start gap-2 rounded-md border border-border bg-card p-3 text-sm">
        <ShieldOff className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>Administrators manage accounts only. They have no access to patients, appointments, encounters or vitals.</span>
      </p>

      <FormError message={error?.message ?? actionError} />

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Email</th>
              <th className="px-4 py-2 font-medium">Role</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data?.map((s) => (
              <tr key={s.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-medium">
                  {s.name}
                  {s.id === currentUserId ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}
                </td>
                <td className="px-4 py-2 break-all">{s.email}</td>
                <td className="px-4 py-2">
                  <Select
                    aria-label={`Role for ${s.name}`}
                    className="h-8 w-40"
                    value={s.role}
                    onChange={(e) => update(s.id, { role: e.target.value as Role })}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </Select>
                </td>
                <td className="px-4 py-2">{s.active ? <Badge value="scheduled" label="Active" /> : <Badge value="inactive" label="Inactive" />}</td>
                <td className="px-4 py-2 text-right">
                  <Button size="sm" variant="secondary" onClick={() => update(s.id, { active: !s.active })}>
                    {s.active ? 'Deactivate' : 'Reactivate'}
                  </Button>
                </td>
              </tr>
            ))}
            {isLoading && !data ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  Loading staff...
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <AddStaffModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false)
          void mutate()
        }}
      />
    </section>
  )
}

function AddStaffModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setPending(true)
    setError(null)
    try {
      await sendJson('POST', '/api/staff', {
        name: f.get('name'),
        email: f.get('email'),
        password: f.get('password'),
        role: f.get('role'),
      })
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create staff member')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add staff member">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="Full name">{(id) => <Input id={id} name="name" required maxLength={100} />}</Field>
        <Field label="Work email">{(id) => <Input id={id} name="email" type="email" required maxLength={120} />}</Field>
        <Field label="Temporary password" hint="At least 10 characters.">
          {(id) => <Input id={id} name="password" type="password" minLength={10} maxLength={128} autoComplete="new-password" required />}
        </Field>
        <Field label="Role">
          {(id) => (
            <Select id={id} name="role" defaultValue="receptionist">
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating...' : 'Create account'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
