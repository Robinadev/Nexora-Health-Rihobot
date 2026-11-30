import 'server-only'
import { headers } from 'next/headers'
import { ZodError, type ZodType } from 'zod'
import { auth } from '@/lib/auth'
import type { Role, Staff } from '@/lib/roles'
import { staffFromSession } from '@/lib/session'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

type Handler<P> = (args: { req: Request; staff: Staff; params: P }) => Promise<unknown> | unknown

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Wraps a route handler with server-side session validation and a role allow-list.
 * Authorization lives here and in the service layer, never in the UI.
 */
export function route<P = Record<string, never>>(
  roles: Role[],
  handler: Handler<P>,
  successStatus = 200,
) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    try {
      const session = await auth.api.getSession({ headers: await headers() })
      const staff = session?.user ? staffFromSession(session.user as never) : null
      if (!staff) throw new ApiError(401, 'Not signed in')
      if (!roles.includes(staff.role)) throw new ApiError(403, 'Your role cannot perform this action')

      if (MUTATING.has(req.method) && !req.headers.get('content-type')?.includes('application/json')) {
        throw new ApiError(415, 'Content-Type must be application/json')
      }

      const params = (await ctx.params) as P
      const result = await handler({ req, staff, params })
      return Response.json(result ?? { ok: true }, {
        status: successStatus,
        headers: { 'Cache-Control': 'no-store' },
      })
    } catch (err) {
      return toErrorResponse(err)
    }
  }
}

export async function readBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    throw new ApiError(400, 'Request body must be valid JSON')
  }
  return schema.parse(raw)
}

function toErrorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return Response.json({ error: err.message }, { status: err.status })
  }
  if (err instanceof ZodError) {
    const first = err.issues[0]
    const field = first?.path.join('.') || 'request'
    return Response.json(
      { error: `${field}: ${first?.message ?? 'invalid value'}`, issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
      { status: 400 },
    )
  }
  console.error('[api] unhandled error', err)
  return Response.json({ error: 'Internal server error' }, { status: 500 })
}

export function parseLimit(value: string | null, fallback: number, max: number) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return fallback
  return Math.min(Math.floor(n), max)
}
