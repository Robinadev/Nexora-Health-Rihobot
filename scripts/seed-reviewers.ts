/**
 * Creates dedicated reviewer accounts so a project manager can sign in and check progress
 * without using a developer's own login. Accounts hold no patient data of their own.
 *
 *   REVIEWER_PASSWORD='<12+ chars>' pnpm seed:reviewers           create or re-enable
 *   pnpm seed:reviewers -- --revoke                                deactivate and end sessions
 *
 * Idempotent: existing reviewer emails are kept and only their role and status are corrected.
 * The password is read from the environment and is never written to the repository.
 */
import { eq, inArray } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db, pool } from '@/lib/db'
import { session, user } from '@/lib/db/schema'

const REVIEWERS = [
  { name: 'PM Reviewer (Administrator)', email: 'pm.admin@nexora.test', role: 'administrator' },
  { name: 'PM Reviewer (Receptionist)', email: 'pm.reception@nexora.test', role: 'receptionist' },
  { name: 'PM Reviewer (Clinician)', email: 'pm.clinician@nexora.test', role: 'clinician' },
] as const

const revoke = process.argv.includes('--revoke')

async function create(password: string) {
  for (const r of REVIEWERS) {
    const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, r.email)).limit(1)
    if (existing) {
      await db.update(user).set({ role: r.role, active: true, updatedAt: new Date() }).where(eq(user.id, existing.id))
      console.log(`exists  ${r.role}: ${r.email} (re-enabled; password unchanged)`)
      continue
    }
    const created = await auth.api.signUpEmail({ body: { name: r.name, email: r.email, password } })
    try {
      await db.update(user).set({ role: r.role, active: true, updatedAt: new Date() }).where(eq(user.id, created.user.id))
    } catch (err) {
      // Never leave an account holding the default role if the role assignment failed.
      await db.delete(user).where(eq(user.id, created.user.id))
      throw err
    }
    console.log(`created ${r.role}: ${r.email}`)
  }
}

async function revokeAccess() {
  const emails = REVIEWERS.map((r) => r.email)
  const rows = await db.select({ id: user.id, email: user.email }).from(user).where(inArray(user.email, emails))
  if (rows.length === 0) {
    console.log('No reviewer accounts found.')
    return
  }
  const ids = rows.map((r) => r.id)
  await db.update(user).set({ active: false, updatedAt: new Date() }).where(inArray(user.id, ids))
  await db.delete(session).where(inArray(session.userId, ids))
  for (const r of rows) console.log(`revoked ${r.email}`)
}

async function main() {
  if (revoke) {
    await revokeAccess()
  } else {
    const password = process.env.REVIEWER_PASSWORD
    if (!password || password.length < 12) {
      console.error('Set REVIEWER_PASSWORD to a value of at least 12 characters.')
      process.exit(1)
    }
    await create(password)
  }
  await pool.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
