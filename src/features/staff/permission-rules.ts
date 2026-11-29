import { PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/permissions"
import type { Permission, StaffRole } from "@/lib/permissions"

export interface PermissionEditor {
  id: string
  role: StaffRole
  permissions: readonly string[]
}

export interface PermissionSubject {
  id: string
  role: StaffRole
  /** Effective permissions as saved on the server. */
  permissions: readonly string[]
  /** Role defaults as reported by the server; falls back to the local table. */
  defaultPermissions?: readonly string[]
}

export type PermissionChange = "default" | "granted" | "revoked" | "off"

export interface PermissionRow {
  permission: Permission
  enabled: boolean
  roleDefault: boolean
  change: PermissionChange
  /** Why this toggle can't be changed, if it can't. */
  lockedReason: string | null
}

export function roleDefaults(subject: PermissionSubject): Permission[] {
  const fromServer = subject.defaultPermissions?.filter(
    (value): value is Permission =>
      (PERMISSIONS as readonly string[]).includes(value)
  )
  return fromServer && fromServer.length > 0
    ? fromServer
    : [...ROLE_PERMISSIONS[subject.role]]
}

/**
 * Whole-dialog lock, mirroring the API's rules: only owners and managers edit
 * permissions, never their own, and only an owner edits another owner.
 */
export function editLockReason(
  editor: PermissionEditor | null,
  subject: PermissionSubject
): string | null {
  if (!editor) return "Sign in again to change permissions."
  if (editor.role !== "OWNER" && editor.role !== "MANAGER")
    return "Only owners and managers can change permissions."
  if (editor.id === subject.id)
    return subject.role === "OWNER"
      ? "You can't change your own permissions. Ask another owner."
      : "You can't change your own permissions. Ask an owner or another manager."
  if (subject.role === "OWNER" && editor.role !== "OWNER")
    return "Only an owner can change an owner's permissions."
  return null
}

export function permissionRows(
  editor: PermissionEditor | null,
  subject: PermissionSubject,
  selected: ReadonlySet<string>
): PermissionRow[] {
  const defaults = new Set<string>(roleDefaults(subject))
  const saved = new Set(subject.permissions)
  const held = new Set(editor?.permissions ?? [])
  const dialogLock = editLockReason(editor, subject)

  return PERMISSIONS.map((permission) => {
    const enabled = selected.has(permission)
    const roleDefault = defaults.has(permission)
    const change: PermissionChange =
      enabled === roleDefault
        ? enabled
          ? "default"
          : "off"
        : enabled
          ? "granted"
          : "revoked"

    let lockedReason = dialogLock
    if (!lockedReason && subject.role === "OWNER" && roleDefault)
      lockedReason = "Owners always keep this."
    // A manager can still undo a toggle they just made; the server only
    // compares against what is saved.
    if (
      !lockedReason &&
      editor?.role !== "OWNER" &&
      !held.has(permission) &&
      enabled === saved.has(permission)
    )
      lockedReason = "You don't have this permission, so you can't change it."

    return { permission, enabled, roleDefault, change, lockedReason }
  })
}

export function changeSummary(rows: readonly PermissionRow[]) {
  return {
    granted: rows.filter((row) => row.change === "granted").length,
    revoked: rows.filter((row) => row.change === "revoked").length,
  }
}

export function sameSet(a: Iterable<string>, b: Iterable<string>) {
  const left = new Set(a)
  const right = new Set(b)
  return (
    left.size === right.size && [...left].every((value) => right.has(value))
  )
}

/** True when someone's effective permissions differ from their role's. */
export function isCustomized(member: {
  role: StaffRole
  permissions?: readonly string[]
  defaultPermissions?: readonly string[]
}) {
  if (!member.permissions) return false
  return !sameSet(
    member.permissions,
    roleDefaults({
      id: "",
      role: member.role,
      permissions: member.permissions,
      defaultPermissions: member.defaultPermissions,
    })
  )
}
