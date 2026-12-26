// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { roleLockReason } from "@/features/staff/permission-rules"
import { RolePicker } from "@/features/staff/role-picker"
import { ROLE_PERMISSIONS } from "@/lib/permissions"
import type { StaffRole } from "@/lib/permissions"
import { TEAM_ROLES } from "@/lib/roles"

const owner = {
  id: "o",
  role: "OWNER" as const,
  permissions: ROLE_PERMISSIONS.OWNER,
}

function Picker() {
  const [roles, setRoles] = useState<StaffRole[]>(["CASHIER"])
  return (
    <>
      <RolePicker
        idPrefix="role"
        options={TEAM_ROLES}
        selected={roles}
        editor={owner}
        onChange={setRoles}
      />
      <output>{roles.join(",")}</output>
    </>
  )
}
afterEach(cleanup)

it("switches any mix of roles on, but keeps at least one", () => {
  render(<Picker />)
  const cashier = screen.getByRole("switch", { name: /Cashier/ })
  const kitchen = screen.getByRole("switch", { name: /Kitchen/ })
  expect(cashier.getAttribute("aria-disabled")).toBe("true")
  fireEvent.click(kitchen)
  expect(screen.getByRole("status").textContent).toBe("CASHIER,KITCHEN")
  fireEvent.click(cashier)
  expect(screen.getByRole("status").textContent).toBe("KITCHEN")
})

it("stops a manager handing out or removing access they don't have", () => {
  const manager = {
    id: "m",
    role: "MANAGER" as const,
    permissions: ROLE_PERMISSIONS.MANAGER.filter((p) => p !== "REPORTS_VIEW"),
  }
  expect(roleLockReason(manager, ["CASHIER"], "KITCHEN")).toBeNull()
  expect(roleLockReason(manager, ["CASHIER"], "MANAGER")).toMatch(/can't/)
  expect(roleLockReason(manager, ["CASHIER", "MANAGER"], "MANAGER")).toMatch(
    /can't/
  )
  expect(roleLockReason(owner, ["CASHIER"], "MANAGER")).toBeNull()
})
