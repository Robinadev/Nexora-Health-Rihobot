export const ROLES = ['administrator', 'receptionist', 'clinician'] as const
export type Role = (typeof ROLES)[number]

export type Staff = {
  id: string
  name: string
  email: string
  role: Role
}

export const ROLE_LABEL: Record<Role, string> = {
  administrator: 'Administrator',
  receptionist: 'Receptionist',
  clinician: 'Clinician',
}

export const ROLE_HOME: Record<Role, string> = {
  administrator: '/staff',
  receptionist: '/appointments',
  clinician: '/schedule',
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}
