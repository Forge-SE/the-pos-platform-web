import { describe, expect, it } from "vitest"
import {
  managementNavigation,
  primaryNavigationFor,
  seesManagementItem,
} from "@/components/layout/sidebar"
import type { AccessTokenProfile } from "@/lib/auth-token"

function profile(role: AccessTokenProfile["role"]): AccessTokenProfile {
  return { sub: "user", restaurantId: "restaurant", name: "Test", role }
}

describe("role navigation", () => {
  it("keeps performance and settings away from cashiers", () => {
    expect(
      primaryNavigationFor(profile("CASHIER")).map((item) => item.to)
    ).not.toContain("/performance")
    const settings = managementNavigation.find(
      (item) => item.to === "/settings"
    )!
    expect(seesManagementItem(profile("CASHIER"), settings)).toBe(false)
    for (const path of ["/taxes", "/discounts"]) {
      const item = managementNavigation.find((entry) => entry.to === path)!
      expect(seesManagementItem(profile("CASHIER"), item)).toBe(false)
    }
  })

  it("shows performance and settings to managers and owners", () => {
    const settings = managementNavigation.find(
      (item) => item.to === "/settings"
    )!
    for (const role of ["MANAGER", "OWNER"] as const) {
      expect(
        primaryNavigationFor(profile(role)).map((item) => item.to)
      ).toContain("/performance")
      expect(seesManagementItem(profile(role), settings)).toBe(true)
      for (const path of ["/taxes", "/discounts"]) {
        const item = managementNavigation.find((entry) => entry.to === path)!
        expect(seesManagementItem(profile(role), item)).toBe(true)
      }
    }
  })

  it("shows the tables floor page to whoever takes orders or payments", () => {
    const tables = managementNavigation.find((item) => item.to === "/tables")!
    for (const role of ["CASHIER", "MANAGER", "OWNER"] as const) {
      expect(seesManagementItem(profile(role), tables)).toBe(true)
    }
    expect(seesManagementItem(profile("KITCHEN"), tables)).toBe(false)
  })

  it("shows payments to the owner only", () => {
    const payments = managementNavigation.find(
      (item) => item.to === "/payments"
    )!
    expect(seesManagementItem(profile("OWNER"), payments)).toBe(true)
    for (const role of ["CASHIER", "KITCHEN", "MANAGER"] as const)
      expect(seesManagementItem(profile(role), payments)).toBe(false)
  })

  it("gives people who sell and cook one orders entry, listed first", () => {
    const links = primaryNavigationFor({
      role: "OWNER",
      roles: ["OWNER", "CASHIER", "KITCHEN"],
    })
    expect(links.map((item) => item.label)).toEqual([
      "Order & Kitchen",
      "Overview",
      "Performance",
    ])
    expect(primaryNavigationFor(profile("MANAGER"))[1].label).toBe("Kitchen")
    expect(primaryNavigationFor(profile("CASHIER"))[1].label).toBe("Orders")
  })
})
