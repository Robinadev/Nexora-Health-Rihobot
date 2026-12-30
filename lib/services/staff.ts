import 'server-only'
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { session, user } from '@/lib/db/schema'
import { auth } from '@/lib/auth'
import { ApiError } from '@/lib/api'
import { recordAudit } from '@/lib/audit'
import type { Role, Staff } from '@/lib/roles'

const staffColumns = {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  active: user.active,
  createdAt: user.createdAt,
}

export async function listStaff() {
  return db.select(staffColumns).from(user).orderBy(asc(user.role), asc(user.name))
}

export async function createStaff(actor: Staff, input: { name: string; email: string; password: string; role: Role }) {
  const email = input.email.toLowerCase()
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1)
  if (existing) throw new ApiError(409, 'A staff account with this email already exists')

  // The server-side API bypasses the public HTTP route, which blocks self-registration.
  const created = await auth.api.signUpEmail({
    body: { name: input.name, email, password: input.password },
  })

  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .update(user)
        .set({ role: input.role, active: true, updatedAt: new Date() })
        .where(eq(user.id, created.user.id))
        .returning(staffColumns)
      await recordAudit(tx, actor, 'staff.created', 'staff', created.user.id, { role: input.role })
      return row
    })
  } catch (err) {
    // Never leave an account holding the default role if the role assignment failed.
    await db.delete(user).where(eq(user.id, created.user.id))
    throw err
  }
}

async function otherActiveAdmins(excludeId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(user)
    .where(and(eq(user.role, 'administrator'), eq(user.active, true), ne(user.id, excludeId)))
  return row?.n ?? 0
}

export async function updateStaff(actor: Staff, id: string, input: { role?: Role; active?: boolean }) {
  const [target] = await db.select(staffColumns).from(user).where(eq(user.id, id)).limit(1)
  if (!target) throw new ApiError(404, 'Staff member not found')

  const losesAdmin =
    target.role === 'administrator' &&
    target.active &&
    ((input.role !== undefined && input.role !== 'administrator') || input.active === false)

  if (id === actor.id && losesAdmin) {
    throw new ApiError(409, 'You cannot remove your own administrator access')
  }
  if (losesAdmin && (await otherActiveAdmins(id)) === 0) {
    throw new ApiError(409, 'At least one active administrator is required')
  }

  const [row] = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(user)
      .set({
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        updatedAt: new Date(),
      })
      .where(eq(user.id, id))
      .returning(staffColumns)
    await recordAudit(tx, actor, 'staff.updated', 'staff', id, {
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    })
    return [updated]
  })

  // Role or status changes take effect immediately by ending the member's sessions.
  await db.delete(session).where(eq(session.userId, id))
  return row
}
