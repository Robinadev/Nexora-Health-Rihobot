'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ArrowLeft } from 'lucide-react'
import { fetcher, sendJson } from '@/lib/client-api'
import type { EncounterDetail } from '@/lib/types'
import { fmtDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Field, FormError, Input, Textarea } from '@/components/ui/form-controls'

const VITAL_FIELDS = [
  { name: 'heartRateBpm', label: 'Heart rate (bpm)', step: '1', min: 20, max: 300 },
  { name: 'systolicMmhg', label: 'Systolic (mmHg)', step: '1', min: 40, max: 300 },
  { name: 'diastolicMmhg', label: 'Diastolic (mmHg)', step: '1', min: 20, max: 200 },
  { name: 'temperatureC', label: 'Temperature (C)', step: '0.1', min: 30, max: 45 },
  { name: 'spo2Percent', label: 'SpO2 (%)', step: '1', min: 50, max: 100 },
  { name: 'weightKg', label: 'Weight (kg)', step: '0.1', min: 1, max: 500 },
  { name: 'heightCm', label: 'Height (cm)', step: '0.1', min: 20, max: 260 },
] as const

type VitalName = (typeof VITAL_FIELDS)[number]['name']

export function EncounterForm({ appointmentId }: { appointmentId: string }) {
  const { data, error, isLoading, mutate } = useSWR<EncounterDetail>(`/api/appointments/${appointmentId}/encounter`, fetcher)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)

  if (isLoading) return <p className="text-muted-foreground">Loading encounter...</p>
  if (error) return <FormError message={error.message} />
  if (!data) return null

  const { appointment: a, encounter, vitals } = data
  const completed = a.status === 'completed'

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const vitalsPayload: Record<string, number | null> = {}
    for (const field of VITAL_FIELDS) {
      const raw = String(f.get(field.name) ?? '').trim()
      vitalsPayload[field.name] = raw === '' ? null : Number(raw)
    }
    setPending(true)
    setSaveError(null)
    setSaved(false)
    try {
      await sendJson('PUT', `/api/appointments/${appointmentId}/encounter`, {
        notes: String(f.get('notes') ?? ''),
        vitals: vitalsPayload,
      })
      await mutate()
      setSaved(true)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save encounter')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="flex max-w-3xl flex-col gap-5">
      <Link href="/schedule" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4">
        <ArrowLeft className="size-4" aria-hidden />
        Back to schedule
      </Link>

      <header className="rounded-lg border border-border bg-card p-4">
        <h1 className="text-2xl font-semibold text-balance">
          {a.patientLastName}, {a.patientFirstName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="font-mono">{a.patientMrn}</span> &middot; born {a.patientDob} &middot; <span className="capitalize">{a.patientSex}</span>
        </p>
        <p className="mt-1 text-sm">
          Appointment {fmtDateTime(a.startAt)}
          {a.reason ? ` - ${a.reason}` : ''}
        </p>
      </header>

      {!completed ? (
        <p className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm">
          This appointment is {a.status}. Encounters can only be recorded once an appointment is completed.
        </p>
      ) : (
        <form key={encounter?.updatedAt ?? 'new'} onSubmit={onSubmit} className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
            <legend className="px-1 text-sm font-semibold">Basic vitals</legend>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {VITAL_FIELDS.map((field) => (
                <Field key={field.name} label={field.label}>
                  {(id) => (
                    <Input
                      id={id}
                      name={field.name}
                      type="number"
                      inputMode="decimal"
                      step={field.step}
                      min={field.min}
                      max={field.max}
                      defaultValue={vitals?.[field.name as VitalName] ?? ''}
                    />
                  )}
                </Field>
              ))}
            </div>
          </fieldset>

          <Field label="Clinical notes (synthetic data only)">
            {(id) => <Textarea id={id} name="notes" maxLength={10000} defaultValue={encounter?.notes ?? ''} />}
          </Field>

          <FormError message={saveError} />
          {saved ? (
            <p role="status" className="text-sm font-medium text-primary">
              Encounter saved.
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving...' : encounter ? 'Update encounter' : 'Save encounter'}
            </Button>
            {encounter ? <span className="text-xs text-muted-foreground">Last saved {fmtDateTime(encounter.updatedAt)}</span> : null}
          </div>
        </form>
      )}
    </section>
  )
}
