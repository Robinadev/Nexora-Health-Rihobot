import { parseLimit, route } from '@/lib/api'
import { listAuditEvents } from '@/lib/services/audit'

export const GET = route(['administrator'], ({ req }) => {
  const p = new URL(req.url).searchParams
  return listAuditEvents({
    entityType: p.get('entityType') || undefined,
    action: p.get('action') || undefined,
    limit: parseLimit(p.get('limit'), 100, 500),
  })
})
