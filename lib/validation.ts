import { z } from 'zod'
import { ROLES } from '@/lib/roles'

const text = (max: number) => z.string().trim().min(1).max(max)
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null))

export const patientInput = z.object({
  firstName: text(80),
  lastName: text(80),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
    .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v) <= new Date(), 'Date of birth cannot be in the future'),
  sex: z.enum(['female', 'male', 'other']),
  phone: optionalText(30),
  email: z
    .string()
    .trim()
    .max(120)
    .optional()
    .refine((v) => !v || z.email().safeParse(v).success, 'Invalid email')
    .transform((v) => (v ? v.toLowerCase() : null)),
})
export type PatientInput = z.infer<typeof patientInput>

const isoInstant = z.iso.datetime({ offset: true })
const duration = z.number().int().min(5).max(240)

export const appointmentCreate = z.object({
  patientId: z.uuid(),
  clinicianId: text(64),
  startAt: isoInstant,
  durationMinutes: duration,
  reason: optionalText(200),
})
export type AppointmentCreate = z.infer<typeof appointmentCreate>

export const appointmentAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('reschedule'), startAt: isoInstant, durationMinutes: duration.optional() }),
  z.object({ action: z.literal('cancel') }),
  z.object({ action: z.literal('complete') }),
])
export type AppointmentAction = z.infer<typeof appointmentAction>

const nullableInt = (min: number, max: number) => z.number().int().min(min).max(max).nullable().optional()
const nullableDec = (min: number, max: number) => z.number().min(min).max(max).nullable().optional()

export const encounterInput = z.object({
  notes: z.string().max(10_000),
  vitals: z
    .object({
      heartRateBpm: nullableInt(20, 300),
      systolicMmhg: nullableInt(40, 300),
      diastolicMmhg: nullableInt(20, 200),
      temperatureC: nullableDec(30, 45),
      spo2Percent: nullableInt(50, 100),
      weightKg: nullableDec(1, 500),
      heightCm: nullableDec(20, 260),
    })
    .default({}),
})
export type EncounterInput = z.infer<typeof encounterInput>

export const staffCreate = z.object({
  name: text(100),
  email: z.email().max(120),
  password: z.string().min(10).max(128),
  role: z.enum(ROLES),
})

export const staffUpdate = z
  .object({
    role: z.enum(ROLES).optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => v.role !== undefined || v.active !== undefined, 'Provide role or active')
