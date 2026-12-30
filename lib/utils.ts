import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const REPO_URL = 'https://github.com/Robinadev/Nexora-Health-Rihobot'

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const timeOnly = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })

export const fmtDateTime = (iso: string) => dateTime.format(new Date(iso))
export const fmtTime = (iso: string) => timeOnly.format(new Date(iso))

/** Value for <input type="datetime-local"> in the browser's timezone. */
export function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function toLocalDateInput(date: Date) {
  return toLocalInput(date).slice(0, 10)
}

/** Start of the given YYYY-MM-DD day in the browser's timezone. */
export function dayRange(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  const from = new Date(y, m - 1, d)
  const to = new Date(y, m - 1, d + 1)
  return { from: from.toISOString(), to: to.toISOString() }
}
