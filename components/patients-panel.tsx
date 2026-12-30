'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { Plus, Search } from 'lucide-react'
import { fetcher, sendJson } from '@/lib/client-api'
import type { PatientRow } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Field, FormError, Input, Select } from '@/components/ui/form-controls'
import { Modal } from '@/components/ui/modal'

export function PatientsPanel() {
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<PatientRow | null>(null)
  const key = `/api/patients?limit=50&q=${encodeURIComponent(query.trim())}`
  const { data, error, isLoading, mutate } = useSWR<PatientRow[]>(key, fetcher, { keepPreviousData: true })

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-balance">Patients</h1>
          <p className="text-sm text-muted-foreground">Search by last name, first name or MRN. Synthetic records only.</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden />
          Register patient
        </Button>
      </header>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          aria-label="Search patients"
          placeholder="Search patients"
          className="pl-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <FormError message={error?.message} />

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">MRN</th>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-4 py-2 font-medium">Date of birth</th>
              <th className="px-4 py-2 font-medium">Sex</th>
              <th className="px-4 py-2 font-medium">Phone</th>
              <th className="px-4 py-2 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data?.map((p) => (
              <tr key={p.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-mono text-xs">{p.mrn}</td>
                <td className="px-4 py-2 font-medium">
                  {p.lastName}, {p.firstName}
                </td>
                <td className="px-4 py-2">{p.dateOfBirth}</td>
                <td className="px-4 py-2 capitalize">{p.sex}</td>
                <td className="px-4 py-2">{p.phone ?? '-'}</td>
                <td className="px-4 py-2 text-right">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(p)} aria-label={`Edit ${p.firstName} ${p.lastName}`}>
                    Edit
                  </Button>
                </td>
              </tr>
            ))}
            {data && data.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No patients match this search.
                </td>
              </tr>
            ) : null}
            {isLoading && !data ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Loading patients...
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <RegisterPatientModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false)
          void mutate()
        }}
      />

      {editing ? (
        <EditPatientModal
          key={editing.id}
          patient={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void mutate()
          }}
        />
      ) : null}
    </section>
  )
}

function PatientFields({ defaults }: { defaults?: Partial<PatientRow> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="First name">
        {(id) => <Input id={id} name="firstName" required maxLength={80} defaultValue={defaults?.firstName} />}
      </Field>
      <Field label="Last name">
        {(id) => <Input id={id} name="lastName" required maxLength={80} defaultValue={defaults?.lastName} />}
      </Field>
      <Field label="Date of birth">
        {(id) => <Input id={id} name="dateOfBirth" type="date" required defaultValue={defaults?.dateOfBirth} />}
      </Field>
      <Field label="Sex">
        {(id) => (
          <Select id={id} name="sex" required defaultValue={defaults?.sex ?? ''}>
            <option value="" disabled>
              Select
            </option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
          </Select>
        )}
      </Field>
      <Field label="Phone (optional)">
        {(id) => <Input id={id} name="phone" type="tel" maxLength={30} defaultValue={defaults?.phone ?? ''} />}
      </Field>
      <Field label="Email (optional)">
        {(id) => <Input id={id} name="email" type="email" maxLength={120} defaultValue={defaults?.email ?? ''} />}
      </Field>
    </div>
  )
}

function patientPayload(f: FormData) {
  return {
    firstName: f.get('firstName'),
    lastName: f.get('lastName'),
    dateOfBirth: f.get('dateOfBirth'),
    sex: f.get('sex'),
    phone: f.get('phone') || undefined,
    email: f.get('email') || undefined,
  }
}

function RegisterPatientModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setPending(true)
    setError(null)
    try {
      await sendJson('POST', '/api/patients', patientPayload(f))
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register patient')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Register synthetic patient">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="rounded-md bg-accent/10 px-3 py-2 text-xs">Use made-up details only. Never enter a real person&apos;s information.</p>
        <PatientFields />
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving...' : 'Register'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function EditPatientModal({
  patient,
  onClose,
  onSaved,
}: {
  patient: PatientRow
  onClose: () => void
  onSaved: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setPending(true)
    setError(null)
    try {
      await sendJson('PATCH', `/api/patients/${patient.id}`, patientPayload(f))
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update patient')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={`Edit patient ${patient.mrn}`}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="rounded-md bg-accent/10 px-3 py-2 text-xs">
          Correcting demographics is recorded in the audit log. The MRN does not change.
        </p>
        <PatientFields defaults={patient} />
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving...' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
