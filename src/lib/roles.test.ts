import { describe, expect, it } from "vitest"

import {
  accessSignature,
  cooks,
  homePathFor,
  manages,
  rolesLabel,
  rolesOf,
  sellsAndCooks,
} from "@/lib/roles"
import { permissionsForRoles } from "@/lib/permissions"

describe("people with several roles (OVA-151)", () => {
  const both = { role: "CASHIER", roles: ["CASHIER", "KITCHEN"] } as const

  it("still reads sessions that only carry one role", () => {
    expect(rolesOf({ role: "KITCHEN" })).toEqual(["KITCHEN"])
    expect(sellsAndCooks({ role: "CASHIER" })).toBe(false)
  })

  it("adds up what each role allows", () => {
    expect(sellsAndCooks(both)).toBe(true)
    expect(manages(both)).toBe(false)
    expect(permissionsForRoles(both).sort()).toEqual([
      "ORDERS_ADVANCE",
      "ORDERS_CREATE",
      "PAYMENTS_RECORD",
      "SHIFTS_MANAGE",
    ])
  })

  it("starts whoever works the till or kitchen on the orders page", () => {
    expect(homePathFor(both)).toBe("/orders")
    expect(homePathFor({ role: "OWNER" })).toBe("/overview")
    expect(
      homePathFor({ role: "OWNER", roles: ["OWNER", "CASHIER", "KITCHEN"] })
    ).toBe("/orders")
    expect(cooks({ role: "MANAGER" })).toBe(true)
  })

  it("names roles with the most senior first", () => {
    expect(rolesLabel({ role: "OWNER", roles: ["KITCHEN", "OWNER"] })).toBe(
      "Owner · Kitchen"
    )
  })

  it("notices a change in roles or permissions, not in their order", () => {
    const one = { ...both, roles: [...both.roles], permissions: ["A", "B"] }
    expect(accessSignature(one)).toBe(
      accessSignature({
        ...one,
        roles: ["KITCHEN", "CASHIER"],
        permissions: ["B", "A"],
      })
    )
    expect(accessSignature(one)).not.toBe(
      accessSignature({ ...one, roles: ["CASHIER"] })
    )
    expect(accessSignature(one)).not.toBe(
      accessSignature({ ...one, permissions: ["A"] })
    )
  })
})
