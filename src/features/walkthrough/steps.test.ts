import { describe, expect, it } from "vitest"

import type { AccessTokenProfile, RestaurantRole } from "@/lib/auth-token"
import type { HasFeature, PlanFeature } from "@/lib/plan-access"
import { walkthroughStepsFor } from "./steps"

const everything: HasFeature = () => true
const without =
  (...missing: PlanFeature[]): HasFeature =>
  (...anyOf) =>
    anyOf.some((feature) => !missing.includes(feature))

function profile(
  roles: RestaurantRole[],
  permissions?: string[]
): AccessTokenProfile {
  return {
    sub: "staff",
    restaurantId: "restaurant",
    name: "Ama",
    role: roles[0],
    roles,
    permissions,
  }
}
const ids = (person: AccessTokenProfile, has = everything) =>
  walkthroughStepsFor(person, has).map((step) => step.id)

describe("walkthrough steps", () => {
  it("suits each role", () => {
    expect(ids(profile(["CASHIER"]))).toEqual([
      "welcome",
      "shift",
      "order",
      "payment",
    ])
    expect(ids(profile(["KITCHEN"]))).toEqual(["welcome", "shift", "tickets"])
    expect(ids(profile(["MANAGER"]))).toEqual([
      "welcome",
      "tickets",
      "menu",
      "team",
      "qr",
      "reports",
    ])
    expect(ids(profile(["OWNER"]))).toEqual([
      "welcome",
      "menu",
      "team",
      "qr",
      "reports",
    ])
  })

  it("covers every role someone holds once", () => {
    expect(ids(profile(["OWNER", "CASHIER", "KITCHEN"]))).toEqual([
      "welcome",
      "shift",
      "order",
      "payment",
      "tickets",
      "menu",
      "team",
      "qr",
      "reports",
    ])
  })

  it("leaves out what the plan doesn't include, even for owners", () => {
    expect(
      ids(
        profile(["OWNER"]),
        without("QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING", "PERFORMANCE")
      )
    ).toEqual(["welcome", "menu", "team"])
    expect(ids(profile(["OWNER"]), without("QR_TABLE_ORDERING"))).toContain(
      "qr"
    )
  })

  it("follows permissions that were added or taken away", () => {
    expect(ids(profile(["CASHIER"], ["ORDERS_CREATE", "MENU_MANAGE"]))).toEqual(
      ["welcome", "order", "menu"]
    )
    const tickets = walkthroughStepsFor(
      profile(["KITCHEN"], ["SHIFTS_MANAGE"]),
      everything
    ).find((step) => step.id === "tickets")
    expect(tickets?.body).not.toContain("start cooking")
  })

  it("has nothing to say when there is nothing to show", () => {
    expect(ids(profile(["CASHIER"], []))).toEqual([])
  })
})
