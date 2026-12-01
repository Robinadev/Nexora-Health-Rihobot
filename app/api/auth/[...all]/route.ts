import { auth } from '@/lib/auth'
import { toNextJsHandler } from 'better-auth/next-js'

const handler = toNextJsHandler(auth)

export const GET = handler.GET

// Staff accounts are created only by administrators through /api/staff,
// so public self-registration is not exposed over HTTP.
export async function POST(request: Request) {
  const { pathname } = new URL(request.url)
  if (pathname.endsWith('/sign-up/email')) {
    return Response.json({ error: 'Not found' }, { status: 404 })
  }
  return handler.POST(request)
}
