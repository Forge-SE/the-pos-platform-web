import { describe, expect, it } from "vitest"

import {
  changeSummary,
  editLockReason,
  isCustomized,
  permissionRows,
} from "@/features/staff/permission-rules"
import { ROLE_PERMISSIONS } from "@/lib/permissions"

const owner = {
  id: "o",
  role: "OWNER" as const,
  permissions: ROLE_PERMISSIONS.OWNER,
}
const manager = {
  id: "m",
  role: "MANAGER" as const,
  permissions: ROLE_PERMISSIONS.MANAGER.filter((p) => p !== "REPORTS_VIEW"),
}
const cashier = {
  id: "c",
  role: "CASHIER" as const,
  permissions: [...ROLE_PERMISSIONS.CASHIER],
  defaultPermissions: [...ROLE_PERMISSIONS.CASHIER],
}

function row(rows: ReturnType<typeof permissionRows>, permission: string) {
  return rows.find((entry) => entry.permission === permission)!
}

describe("staff permission rules", () => {
  it("marks grants and revokes against role defaults", () => {
    const selected = new Set(["ORDERS_CREATE", "SHIFTS_MANAGE", "MENU_MANAGE"])
    const rows = permissionRows(owner, cashier, selected)
    expect(row(rows, "MENU_MANAGE").change).toBe("granted")
    expect(row(rows, "PAYMENTS_RECORD").change).toBe("revoked")
    expect(row(rows, "ORDERS_CREATE").change).toBe("default")
    expect(changeSummary(rows)).toEqual({ granted: 1, revoked: 1 })
  })

  it("locks permissions a manager does not hold", () => {
    const rows = permissionRows(manager, cashier, new Set(cashier.permissions))
    expect(row(rows, "REPORTS_VIEW").lockedReason).toMatch(/don't have/)
    expect(row(rows, "MENU_MANAGE").lockedReason).toBeNull()
  })

  it("protects owners and blocks self-edits", () => {
    const coOwner = {
      ...owner,
      id: "o2",
      defaultPermissions: ROLE_PERMISSIONS.OWNER,
    }
    expect(editLockReason(manager, coOwner)).toMatch(/Only an owner/)
    expect(editLockReason(owner, { ...owner })).toMatch(/your own/)
    const rows = permissionRows(owner, coOwner, new Set(coOwner.permissions))
    expect(row(rows, "STAFF_MANAGE").lockedReason).toMatch(/always keep/)
    expect(row(rows, "ORDERS_ADVANCE").lockedReason).toBeNull()
  })

  it("only lets owners and managers edit", () => {
    expect(
      editLockReason(
        { ...cashier, permissions: ["STAFF_MANAGE"] },
        { ...cashier, id: "x" }
      )
    ).toMatch(/Only owners and managers/)
  })

  it("detects customized staff", () => {
    expect(isCustomized(cashier)).toBe(false)
    expect(isCustomized({ ...cashier, permissions: ["ORDERS_CREATE"] })).toBe(
      true
    )
  })
})
