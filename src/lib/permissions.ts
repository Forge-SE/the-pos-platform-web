import type { AccessTokenProfile } from "@/lib/auth-token"
import { manages, rolesOf } from "@/lib/roles"
import type { RoleHolder } from "@/lib/roles"

export const PERMISSIONS = [
  "ORDERS_CREATE",
  "ORDERS_ADVANCE",
  "PAYMENTS_RECORD",
  "PAYMENTS_RECORD_MANUAL",
  "SHIFTS_MANAGE",
  "MENU_MANAGE",
  "INVENTORY_VIEW",
  "INVENTORY_MANAGE",
  "STAFF_MANAGE",
  "REPORTS_VIEW",
  "SETTINGS_MANAGE",
  "OFFERS_SEND",
] as const

export type Permission = (typeof PERMISSIONS)[number]

export type StaffRole = "CASHIER" | "KITCHEN" | "MANAGER" | "OWNER"

export const ROLE_PERMISSIONS: Record<StaffRole, Permission[]> = {
  CASHIER: ["ORDERS_CREATE", "PAYMENTS_RECORD", "SHIFTS_MANAGE"],
  KITCHEN: ["ORDERS_ADVANCE", "SHIFTS_MANAGE"],
  MANAGER: [...PERMISSIONS],
  OWNER: PERMISSIONS.filter((permission) => permission !== "ORDERS_ADVANCE"),
}

export const PERMISSION_META: Record<
  Permission,
  { label: string; description: string }
> = {
  ORDERS_CREATE: {
    label: "Take orders",
    description: "Create orders, apply discounts, and void orders.",
  },
  ORDERS_ADVANCE: {
    label: "Advance kitchen tickets",
    description: "Move tickets from NEW → PREPARING → READY → COMPLETED.",
  },
  PAYMENTS_RECORD: {
    label: "Record payments",
    description: "Record cash, transfer, and MoMo payments.",
  },
  PAYMENTS_RECORD_MANUAL: {
    label: "Record MoMo to our number",
    description:
      "Mark MoMo sent straight to the restaurant’s number as Paid (manual). Also needs Record payments.",
  },
  SHIFTS_MANAGE: {
    label: "Manage shifts",
    description: "Open and close shifts and handle cash counts.",
  },
  MENU_MANAGE: {
    label: "Manage menu",
    description: "Create categories, items, modifiers, and availability.",
  },
  INVENTORY_VIEW: {
    label: "View inventory",
    description: "See stock balances, recipes, and movement history.",
  },
  INVENTORY_MANAGE: {
    label: "Manage inventory",
    description:
      "Receive stock, record waste and counts, and version meal recipes.",
  },
  STAFF_MANAGE: {
    label: "Manage staff",
    description: "View, create, and edit staff and their permissions.",
  },
  REPORTS_VIEW: {
    label: "View reports",
    description: "See sales totals, analytics, and staff performance.",
  },
  SETTINGS_MANAGE: {
    label: "Manage settings",
    description: "Edit branding, logo, and restaurant settings.",
  },
  OFFERS_SEND: {
    label: "Text offers",
    description:
      "Text offers to guests, which the restaurant pays for. Owners and managers only.",
  },
}

export function resolvePermissions(
  role: StaffRole,
  overrides?: { permission: string; granted: boolean }[]
): Permission[] {
  const resolved = new Set<Permission>(ROLE_PERMISSIONS[role])
  for (const override of overrides ?? []) {
    if (!(PERMISSIONS as readonly string[]).includes(override.permission))
      continue
    const permission = override.permission as Permission
    if (override.granted) resolved.add(permission)
    else resolved.delete(permission)
  }
  return [...resolved]
}

/** What someone's roles add up to, before individual changes. */
export function permissionsForRoles(person: RoleHolder): Permission[] {
  const held = new Set(
    rolesOf(person).flatMap((role) => ROLE_PERMISSIONS[role])
  )
  return PERMISSIONS.filter((permission) => held.has(permission))
}

/**
 * Prefer explicit permissions on the token; fall back to role defaults
 * so older sessions issued before permissions existed keep working.
 */
export function hasPermission(
  profile:
    | Pick<AccessTokenProfile, "role" | "roles" | "permissions">
    | null
    | undefined,
  permission: Permission
): boolean {
  if (!profile) return false
  if (profile.permissions) return profile.permissions.includes(permission)
  return permissionsForRoles(profile).includes(permission)
}

/** Owners, and managers who haven't had it taken away: every text costs money. */
export function sendsOffers(profile: AccessTokenProfile | null) {
  return manages(profile) && hasPermission(profile, "OFFERS_SEND")
}

export function permissionsForRole(role: StaffRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]]
}

/** The permissions a signed-in profile holds, with the same fallback. */
export function permissionsForProfile(
  profile: Pick<AccessTokenProfile, "role" | "roles" | "permissions">
): string[] {
  return profile.permissions ?? permissionsForRoles(profile)
}
