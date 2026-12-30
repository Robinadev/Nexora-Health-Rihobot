import { describe, expect, it } from 'vitest'
import { appointmentAction, appointmentCreate, encounterInput, patientInput, staffUpdate } from '@/lib/validation'

const validPatient = {
  firstName: '  Ada ',
  lastName: 'Lovelace',
  dateOfBirth: '1990-05-01',
  sex: 'female',
  phone: '',
  email: 'ADA@example.test',
}

describe('patientInput', () => {
  it('trims names and normalises empty optionals to null', () => {
    const p = patientInput.parse(validPatient)
    expect(p.firstName).toBe('Ada')
    expect(p.phone).toBeNull()
    expect(p.email).toBe('ada@example.test')
  })

  it('rejects a future date of birth', () => {
    const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    expect(patientInput.safeParse({ ...validPatient, dateOfBirth: future }).success).toBe(false)
  })

  it('rejects malformed dates, invalid sex values and bad emails', () => {
    expect(patientInput.safeParse({ ...validPatient, dateOfBirth: '01/05/1990' }).success).toBe(false)
    expect(patientInput.safeParse({ ...validPatient, sex: 'unknown' }).success).toBe(false)
    expect(patientInput.safeParse({ ...validPatient, email: 'not-an-email' }).success).toBe(false)
  })
})

describe('appointmentCreate', () => {
  const base = {
    patientId: '6f1c2a9e-3f4b-4a5e-9d7c-1b2a3c4d5e6f',
    clinicianId: 'clinician-1',
    startAt: '2030-01-15T09:00:00.000Z',
    durationMinutes: 30,
  }

  it('accepts a valid booking', () => {
    expect(appointmentCreate.safeParse(base).success).toBe(true)
  })

  it('rejects non-uuid patients, durations outside 5-240 and a missing offset', () => {
    expect(appointmentCreate.safeParse({ ...base, patientId: '123' }).success).toBe(false)
    expect(appointmentCreate.safeParse({ ...base, durationMinutes: 4 }).success).toBe(false)
    expect(appointmentCreate.safeParse({ ...base, durationMinutes: 241 }).success).toBe(false)
    expect(appointmentCreate.safeParse({ ...base, durationMinutes: 22.5 }).success).toBe(false)
    expect(appointmentCreate.safeParse({ ...base, startAt: '2030-01-15T09:00:00' }).success).toBe(false)
  })
})

describe('appointmentAction', () => {
  it('requires startAt for reschedule but not for cancel or complete', () => {
    expect(appointmentAction.safeParse({ action: 'reschedule', startAt: '2030-01-15T09:00:00Z' }).success).toBe(true)
    expect(appointmentAction.safeParse({ action: 'reschedule' }).success).toBe(false)
    expect(appointmentAction.safeParse({ action: 'cancel' }).success).toBe(true)
    expect(appointmentAction.safeParse({ action: 'complete' }).success).toBe(true)
    expect(appointmentAction.safeParse({ action: 'delete' }).success).toBe(false)
  })
})

describe('encounterInput', () => {
  it('defaults vitals to an empty object', () => {
    expect(encounterInput.parse({ notes: '' }).vitals).toEqual({})
  })

  it('rejects implausible vitals', () => {
    expect(encounterInput.safeParse({ notes: '', vitals: { heartRateBpm: 400 } }).success).toBe(false)
    expect(encounterInput.safeParse({ notes: '', vitals: { spo2Percent: 101 } }).success).toBe(false)
    expect(encounterInput.safeParse({ notes: '', vitals: { temperatureC: 20 } }).success).toBe(false)
    expect(encounterInput.safeParse({ notes: 'x'.repeat(10_001) }).success).toBe(false)
  })
})

describe('staffUpdate', () => {
  it('needs at least one field', () => {
    expect(staffUpdate.safeParse({}).success).toBe(false)
    expect(staffUpdate.safeParse({ active: false }).success).toBe(true)
    expect(staffUpdate.safeParse({ role: 'administrator' }).success).toBe(true)
  })
})
