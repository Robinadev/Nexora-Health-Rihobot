import { describe, expect, it } from 'vitest'
import { staffFromSession } from '@/lib/session'

const base = { id: 'u1', name: 'Test User', email: 'test@nexora.test', role: 'clinician', active: true }

describe('staffFromSession', () => {
  it('accepts an active user with a known role', () => {
    expect(staffFromSession(base)).toEqual({ id: 'u1', name: 'Test User', email: 'test@nexora.test', role: 'clinician' })
  })

  it('rejects inactive users, unknown roles and missing roles', () => {
    expect(staffFromSession({ ...base, active: false })).toBeNull()
    expect(staffFromSession({ ...base, role: 'superadmin' })).toBeNull()
    expect(staffFromSession({ ...base, role: undefined })).toBeNull()
  })
})
