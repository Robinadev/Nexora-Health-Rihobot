import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { auditEvents, user } from '@/lib/db/schema'

export type AuditFilters = { entityType?: string; action?: string; limit: number }

export async function listAuditEvents(f: AuditFilters) {
  return db
    .select({
      id: auditEvents.id,
      at: auditEvents.at,
      actorName: user.name,
      actorRole: auditEvents.actorRole,
      action: auditEvents.action,
      entityType: auditEvents.entityType,
      entityId: auditEvents.entityId,
      detail: auditEvents.detail,
    })
    .from(auditEvents)
    .leftJoin(user, eq(user.id, auditEvents.actorId))
    .where(
      and(
        f.entityType ? eq(auditEvents.entityType, f.entityType) : undefined,
        f.action ? eq(auditEvents.action, f.action) : undefined,
      ),
    )
    .orderBy(desc(auditEvents.at), desc(auditEvents.id))
    .limit(f.limit)
}
