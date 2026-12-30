import { ApiError } from '@/lib/api'

type PgError = { code?: string; constraint?: string }

function findPgError(err: unknown): PgError | null {
  let current = err as { code?: unknown; cause?: unknown } | undefined
  while (current) {
    if (typeof current.code === 'string' && current.code.length === 5) return current as PgError
    current = current.cause as typeof current
  }
  return null
}

/** Translates database constraint violations into precise API errors. */
export function rethrowDbError(err: unknown): never {
  const pg = findPgError(err)
  if (pg?.code === '23P01') {
    if (pg.constraint === 'appt_no_clinician_overlap') {
      throw new ApiError(409, 'The clinician already has an appointment that overlaps this time')
    }
    if (pg.constraint === 'appt_no_patient_overlap') {
      throw new ApiError(409, 'The patient already has an appointment that overlaps this time')
    }
    throw new ApiError(409, 'This time overlaps an existing appointment')
  }
  if (pg?.code === '23505') throw new ApiError(409, 'A record with these details already exists')
  if (pg?.code === '23503') throw new ApiError(400, 'A referenced record does not exist')
  throw err
}

export function isUniqueViolation(err: unknown) {
  return findPgError(err)?.code === '23505'
}
