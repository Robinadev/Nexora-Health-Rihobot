'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { CalendarClock, Plus } from 'lucide-react'
import { fetcher, sendJson } from '@/lib/client-api'
import type { AppointmentRow, ClinicianOption, PatientRow } from '@/lib/types'
import { dayRange, fmtTime, toLocalDateInput, toLocalInput } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FormError, Input, Select } from '@/components/ui/form-controls'
import { Modal } from '@/components/ui/modal'

const DURATIONS = [15, 30, 45, 60]

export function AppointmentsPanel() {
  const [day, setDay] = useState(() => toLocalDateInput(new Date()))
  const [clinicianId, setClinicianId] = useState('')
  const [creating, setCreating] = useState(false)
  const [rescheduling, setRescheduling] = useState<AppointmentRow | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { from, to } = dayRange(day)
  const params = new URLSearchParams({ from, to, limit: '300' })
  if (clinicianId) params.set('clinicianId', clinicianId)

  const { data, error, isLoading, mutate } = useSWR<AppointmentRow[]>(`/api/appointments?${params}`, fetcher, {
    keepPreviousData: true,
  })
  const { data: clinicians } = useSWR<ClinicianOption[]>('/api/clinicians', fetcher)

  async function cancel(a: AppointmentRow) {
    if (!window.confirm(`Cancel ${a.patientFirstName} ${a.patientLastName} at ${fmtTime(a.startAt)}?`)) return
    setActionError(null)
    try {
      await sendJson('PATCH', `/api/appointments/${a.id}`, { action: 'cancel' })
      await mutate()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not cancel')
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-balance">Appointments</h1>
          <p className="text-sm text-muted-foreground">
            Double-booking a clinician or a patient is rejected by the database.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden />
          New appointment
        </Button>
      </header>

      <div className="flex flex-wrap gap-4">
        <Field label="Day">{(id) => <Input id={id} type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />}</Field>
        <Field label="Clinician">
          {(id) => (
            <Select id={id} value={clinicianId} onChange={(e) => setClinicianId(e.target.value)}>
              <option value="">All clinicians</option>
              {clinicians?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <FormError message={error?.message ?? actionError} />

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Time</th>
              <th className="px-4 py-2 font-medium">Patient</th>
              <th className="px-4 py-2 font-medium">Clinician</th>
              <th className="px-4 py-2 font-medium">Reason</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data?.map((a) => (
              <tr key={a.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 whitespace-nowrap">
                  {fmtTime(a.startAt)} - {fmtTime(a.endAt)}
                </td>
                <td className="px-4 py-2">
                  <span className="font-medium">
                    {a.patientLastName}, {a.patientFirstName}
                  </span>{' '}
                  <span className="font-mono text-xs text-muted-foreground">{a.patientMrn}</span>
                </td>
                <td className="px-4 py-2">{a.clinicianName}</td>
                <td className="px-4 py-2 text-muted-foreground">{a.reason ?? '-'}</td>
                <td className="px-4 py-2">
                  <Badge value={a.status} />
                </td>
                <td className="px-4 py-2">
                  {a.status === 'scheduled' ? (
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setRescheduling(a)}>
                        <CalendarClock className="size-4" aria-hidden />
                        Reschedule
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => cancel(a)}>
                        Cancel
                      </Button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
            {data && data.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No appointments on this day.
                </td>
              </tr>
            ) : null}
            {isLoading && !data ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Loading appointments...
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <NewAppointmentModal
        open={creating}
        clinicians={clinicians ?? []}
        defaultDay={day}
        onClose={() => setCreating(false)}
        onSaved={() => {
          setCreating(false)
          void mutate()
        }}
      />
      <RescheduleModal
        appointment={rescheduling}
        onClose={() => setRescheduling(null)}
        onSaved={() => {
          setRescheduling(null)
          void mutate()
        }}
      />
    </section>
  )
}

function defaultStart(day: string) {
  const now = new Date()
  const today = toLocalDateInput(now) === day
  const base = today ? new Date(Math.ceil((now.getTime() + 15 * 60_000) / (15 * 60_000)) * 15 * 60_000) : new Date(`${day}T09:00`)
  return toLocalInput(base)
}

function NewAppointmentModal({
  open,
  clinicians,
  defaultDay,
  onClose,
  onSaved,
}: {
  open: boolean
  clinicians: ClinicianOption[]
  defaultDay: string
  onClose: () => void
  onSaved: () => void
}) {
  const [search, setSearch] = useState('')
  const [patient, setPatient] = useState<PatientRow | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const term = search.trim()
  const { data: matches } = useSWR<PatientRow[]>(
    open && !patient && term.length >= 2 ? `/api/patients?limit=8&q=${encodeURIComponent(term)}` : null,
    fetcher,
  )

  function close() {
    setSearch('')
    setPatient(null)
    setError(null)
    onClose()
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!patient) {
      setError('Select a patient first.')
      return
    }
    const f = new FormData(e.currentTarget)
    setPending(true)
    setError(null)
    try {
      await sendJson('POST', '/api/appointments', {
        patientId: patient.id,
        clinicianId: f.get('clinicianId'),
        startAt: new Date(String(f.get('startAt'))).toISOString(),
        durationMinutes: Number(f.get('durationMinutes')),
        reason: f.get('reason') || undefined,
      })
      setSearch('')
      setPatient(null)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create appointment')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal open={open} onClose={close} title="New appointment">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="Patient" hint={patient ? undefined : 'Type at least 2 characters of a name or MRN.'}>
          {(id) =>
            patient ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-input bg-muted px-3 py-2 text-sm">
                <span>
                  {patient.lastName}, {patient.firstName} <span className="font-mono text-xs">{patient.mrn}</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setPatient(null)}>
                  Change
                </Button>
              </div>
            ) : (
              <>
                <Input id={id} value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
                {matches && matches.length > 0 ? (
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {matches.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                          onClick={() => setPatient(m)}
                        >
                          <span>
                            {m.lastName}, {m.firstName}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">{m.mrn}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            )
          }
        </Field>
        <Field label="Clinician">
          {(id) => (
            <Select id={id} name="clinicianId" required defaultValue="">
              <option value="" disabled>
                Select clinician
              </option>
              {clinicians.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start">
            {(id) => <Input id={id} name="startAt" type="datetime-local" step={300} required defaultValue={defaultStart(defaultDay)} />}
          </Field>
          <Field label="Duration">
            {(id) => (
              <Select id={id} name="durationMinutes" defaultValue="30">
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} minutes
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Reason (optional)">{(id) => <Input id={id} name="reason" maxLength={200} />}</Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Booking...' : 'Book appointment'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function RescheduleModal({
  appointment,
  onClose,
  onSaved,
}: {
  appointment: AppointmentRow | null
  onClose: () => void
  onSaved: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!appointment) return
    const f = new FormData(e.currentTarget)
    setPending(true)
    setError(null)
    try {
      await sendJson('PATCH', `/api/appointments/${appointment.id}`, {
        action: 'reschedule',
        startAt: new Date(String(f.get('startAt'))).toISOString(),
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule')
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={appointment !== null}
      onClose={() => {
        setError(null)
        onClose()
      }}
      title="Reschedule appointment"
    >
      {appointment ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {appointment.patientFirstName} {appointment.patientLastName} with {appointment.clinicianName}. The original length is kept.
          </p>
          <Field label="New start">
            {(id) => (
              <Input id={id} name="startAt" type="datetime-local" step={300} required defaultValue={toLocalInput(new Date(appointment.startAt))} />
            )}
          </Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving...' : 'Reschedule'}
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  )
}
