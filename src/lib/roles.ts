import type { AccessTokenProfile, RestaurantRole } from "@/lib/auth-token"

/** Anyone with roles: the signed-in person, or a member of the team. */
export interface RoleHolder {
  /** The most senior role they hold. */
  role: RestaurantRole
  /** Every role they hold. Missing on sessions from before OVA-151. */
  roles?: readonly RestaurantRole[]
}

/** The roles that can be switched on and off for one person. */
export const TEAM_ROLES = ["CASHIER", "KITCHEN", "MANAGER"] as const

export const ROLE_LABELS: Record<RestaurantRole, string> = {
  CASHIER: "Cashier",
  KITCHEN: "Kitchen",
  MANAGER: "Manager",
  OWNER: "Owner",
}

export function rolesOf(person: RoleHolder): readonly RestaurantRole[] {
  return person.roles?.length ? person.roles : [person.role]
}

export function hasRole(
  person: RoleHolder | null | undefined,
  ...anyOf: RestaurantRole[]
): boolean {
  return Boolean(person && rolesOf(person).some((role) => anyOf.includes(role)))
}

/** Takes orders and payments at the till. */
export const sells = (person: RoleHolder | null | undefined) =>
  hasRole(person, "CASHIER")

/** Moves kitchen tickets along. */
export const cooks = (person: RoleHolder | null | undefined) =>
  hasRole(person, "KITCHEN", "MANAGER")

/** Runs the restaurant: settings, reports, taxes and discounts. */
export const manages = (person: RoleHolder | null | undefined) =>
  hasRole(person, "MANAGER", "OWNER")

export const opensShifts = (person: RoleHolder | null | undefined) =>
  hasRole(person, "CASHIER", "KITCHEN")

/** Sells and cooks, so both belong on one screen. */
export const sellsAndCooks = (person: RoleHolder | null | undefined) =>
  sells(person) && cooks(person)

/** Where someone starts: the till or the kitchen if they work there. */
export function homePathFor(
  person: RoleHolder | null | undefined
): "/orders" | "/overview" {
  return opensShifts(person) ? "/orders" : "/overview"
}

/** "Manager · Cashier", most senior first. */
export function rolesLabel(
  person: RoleHolder,
  translate: (label: string) => string = (label) => label
): string {
  const order: RestaurantRole[] = ["OWNER", "MANAGER", "CASHIER", "KITCHEN"]
  const held = rolesOf(person)
  return order
    .filter((role) => held.includes(role))
    .map((role) => translate(ROLE_LABELS[role]))
    .join(" · ")
}

/** Changes whenever what someone may do changes. */
export function accessSignature(
  profile: Pick<AccessTokenProfile, "role" | "roles" | "permissions"> | null
): string {
  if (!profile) return ""
  return [
    [...rolesOf(profile)].sort().join(","),
    [...(profile.permissions ?? [])].sort().join(","),
  ].join("|")
}
