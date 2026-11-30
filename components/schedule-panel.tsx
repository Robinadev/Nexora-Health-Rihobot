'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { CheckCircle2, FileText } from 'lucide-react'
import { fetcher, sendJson } from '@/lib/client-api'
import type { AppointmentRow } from '@/lib/types'
import { dayRange, fmtTime, toLocalDateInput } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FormError, Input } from '@/components/ui/form-controls'

export function SchedulePanel() {
  const [day, setDay] = useState(() => toLocalDateInput(new Date()))
  const [actionError, setActionError] = useState<string | null>(null)
  const { from, to } = dayRange(day)
  const { data, error, isLoading, mutate } = useSWR<AppointmentRow[]>(
    `/api/appointments?${new URLSearchParams({ from, to, limit: '300' })}`,
    fetcher,
    { keepPreviousData: true },
  )

  async function complete(a: AppointmentRow) {
    setActionError(null)
    try {
      await sendJson('PATCH', `/api/appointments/${a.id}`, { action: 'complete' })
      await mutate()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not complete appointment')
    }
  }

  const now = Date.now()

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-semibold text-balance">My schedule</h1>
        <p className="text-sm text-muted-foreground text-pretty">
          Only appointments assigned to you. Complete an appointment after it starts to record the encounter and vitals.
        </p>
      </header>

      <div>
        <Field label="Day">{(id) => <Input id={id} type="date" className="w-auto" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />}</Field>
      </div>

      <FormError message={error?.message ?? actionError} />

      <ul className="flex flex-col gap-3">
        {data?.map((a) => {
          const started = new Date(a.startAt).getTime() <= now
          return (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
              <div className="flex flex-col gap-1">
                <p className="font-medium">
                  {fmtTime(a.startAt)} - {fmtTime(a.endAt)}
                  <span className="ml-3">
                    <Badge value={a.status} />
                  </span>
                </p>
                <p className="text-sm">
                  {a.patientLastName}, {a.patientFirstName}{' '}
                  <span className="font-mono text-xs text-muted-foreground">{a.patientMrn}</span>
                </p>
                {a.reason ? <p className="text-sm text-muted-foreground">{a.reason}</p> : null}
              </div>
              <div className="flex gap-2">
                {a.status === 'scheduled' ? (
                  <Button size="sm" disabled={!started} onClick={() => complete(a)} title={started ? undefined : 'Available once the appointment has started'}>
                    <CheckCircle2 className="size-4" aria-hidden />
                    Mark completed
                  </Button>
                ) : null}
                {a.status === 'completed' ? (
                  <Link
                    href={`/schedule/${a.id}`}
                    className="inline-flex h-8 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                  >
                    <FileText className="size-4" aria-hidden />
                    {a.encounterId ? 'Open encounter' : 'Record encounter'}
                  </Link>
                ) : null}
              </div>
            </li>
          )
        })}
        {data && data.length === 0 ? (
          <li className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">
            No appointments assigned to you on this day.
          </li>
        ) : null}
        {isLoading && !data ? <li className="p-8 text-center text-muted-foreground">Loading schedule...</li> : null}
      </ul>
    </section>
  )
}
