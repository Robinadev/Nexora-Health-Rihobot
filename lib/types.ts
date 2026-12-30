import type { Role } from '@/lib/roles'

export type PatientRow = {
  id: string
  mrn: string
  firstName: string
  lastName: string
  dateOfBirth: string
  sex: 'female' | 'male' | 'other'
  phone: string | null
  email: string | null
}

export type AppointmentRow = {
  id: string
  patientId: string
  clinicianId: string
  startAt: string
  endAt: string
  status: 'scheduled' | 'completed' | 'cancelled'
  reason: string | null
  patientFirstName: string
  patientLastName: string
  patientMrn: string
  clinicianName: string
  /** Present for clinicians only. */
  encounterId?: string | null
}

export type AuditRow = {
  id: number
  at: string
  actorName: string | null
  actorRole: Role
  action: string
  entityType: string
  entityId: string
  detail: Record<string, unknown>
}

export type ClinicianOption = { id: string; name: string }

export type StaffRow = {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  createdAt: string
}

export type VitalsValues = {
  heartRateBpm: number | null
  systolicMmhg: number | null
  diastolicMmhg: number | null
  temperatureC: string | null
  spo2Percent: number | null
  weightKg: string | null
  heightCm: string | null
  recordedAt: string
}

export type EncounterDetail = {
  appointment: {
    id: string
    startAt: string
    endAt: string
    status: 'scheduled' | 'completed' | 'cancelled'
    reason: string | null
    patientFirstName: string
    patientLastName: string
    patientMrn: string
    patientDob: string
    patientSex: string
  }
  encounter: { id: string; notes: string; updatedAt: string } | null
  vitals: VitalsValues | null
}
