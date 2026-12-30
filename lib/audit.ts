import 'server-only'
import { db } from '@/lib/db'
import { auditEvents } from '@/lib/db/schema'
import type { Staff } from '@/lib/roles'

export const AUDIT_ACTIONS = [
  'patient.created',
  'patient.updated',
  'appointment.created',
  'appointment.rescheduled',
  'appointment.cancelled',
  'appointment.completed',
  'encounter.saved',
  'staff.created',
  'staff.updated',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]
export type AuditEntity = 'patient' | 'appointment' | 'encounter' | 'staff'

type AuditWriter = Pick<typeof db, 'insert'>

/**
 * Appends an audit row. Pass the transaction that performs the change so the audit row and the
 * change commit or roll back together. Keep detail to identifiers and status values: no names,
 * contact details or clinical text.
 */
export async function recordAudit(
  writer: AuditWriter,
  actor: Staff,
  action: AuditAction,
  entityType: AuditEntity,
  entityId: string,
  detail: Record<string, unknown> = {},
) {
  await writer.insert(auditEvents).values({
    actorId: actor.id,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    detail,
  })
}
