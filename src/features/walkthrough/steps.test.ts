import { describe, expect, it } from "vitest"

import type { AccessTokenProfile, RestaurantRole } from "@/lib/auth-token"
import type { HasFeature, PlanFeature } from "@/lib/plan-access"
import { french } from "@/components/language-provider"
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
      "bag",
      "payment",
      "history",
      "tables",
      "preferences",
    ])
    expect(ids(profile(["KITCHEN"]))).toEqual([
      "welcome",
      "shift",
      "tickets",
      "preferences",
    ])
    expect(ids(profile(["MANAGER"]))).toEqual([
      "welcome",
      "overview",
      "shifts",
      "history",
      "tickets",
      "tables",
      "menu",
      "inventory",
      "team",
      "customers",
      "discounts",
      "taxes",
      "settings",
      "qr",
      "reports",
      "preferences",
    ])
    expect(ids(profile(["OWNER"]))).toContain("payments")
    expect(ids(profile(["MANAGER"]))).not.toContain("payments")
  })

  it("covers every role someone holds once", () => {
    const all = ids(profile(["OWNER", "CASHIER", "KITCHEN"]))
    expect(all).toEqual([...new Set(all)])
    expect(all).toEqual(
      expect.arrayContaining(["shift", "order", "payment", "tickets", "menu"])
    )
    expect(all).not.toContain("shifts")
  })

  it("leaves out what the plan doesn't include, even for owners", () => {
    const basic = ids(
      profile(["OWNER"]),
      without(
        "QR_TABLE_ORDERING",
        "QR_WALK_IN_ORDERING",
        "FLOOR_PLAN",
        "PERFORMANCE",
        "INVENTORY",
        "CUSTOMERS",
        "DISCOUNTS"
      )
    )
    expect(basic).toEqual([
      "welcome",
      "overview",
      "shifts",
      "history",
      "menu",
      "team",
      "taxes",
      "payments",
      "settings",
      "preferences",
    ])
    expect(ids(profile(["OWNER"]), without("QR_TABLE_ORDERING"))).toContain(
      "qr"
    )
  })

  it("follows permissions that were added or taken away", () => {
    expect(ids(profile(["CASHIER"], ["ORDERS_CREATE", "MENU_MANAGE"]))).toEqual(
      ["welcome", "order", "bag", "history", "tables", "menu", "preferences"]
    )
    const tickets = walkthroughStepsFor(
      profile(["KITCHEN"], ["SHIFTS_MANAGE"]),
      everything
    ).find((step) => step.id === "tickets")
    expect(tickets?.body).not.toContain("start cooking")
  })

  it("has French for every word it says", () => {
    const said = (["CASHIER", "KITCHEN", "MANAGER", "OWNER"] as const)
      .flatMap((role) => [
        ...walkthroughStepsFor(profile([role]), everything),
        ...walkthroughStepsFor(profile([role, "CASHIER"]), everything),
      ])
      .flatMap((step) => [step.title, step.body, ...step.tips])
    expect(said.filter((text) => !(text in french))).toEqual([])
  })

  it("shows connecting payouts to the owner only", () => {
    const tips = (role: RestaurantRole) =>
      walkthroughStepsFor(profile([role]), everything).find(
        ({ id }) => id === "settings"
      )?.tips
    const payouts = "In Payouts, say where mobile money should go."
    expect(tips("OWNER")).toContain(payouts)
    expect(tips("MANAGER")).not.toContain(payouts)
  })

  it("has nothing to say when there is nothing to show", () => {
    expect(ids(profile(["CASHIER"], []))).toEqual([])
  })
})
