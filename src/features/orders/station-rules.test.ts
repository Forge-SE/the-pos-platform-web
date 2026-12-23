import { expect, it } from "vitest"

import { paymentConfirmed, rings, stationFor } from "./station-rules"

it("keeps today's alarms for people with one job", () => {
  expect(stationFor({ role: "KITCHEN" })).toBe("KITCHEN")
  expect(stationFor({ role: "CASHIER" })).toBe("CASHIER")
  expect(stationFor({ role: "MANAGER" })).toBeNull()
  expect(stationFor({ role: "OWNER" })).toBeNull()
  expect(rings("KITCHEN", { status: "NEW" }, "me")).toBe(true)
  expect(rings("CASHIER", { status: "NEW" }, "me")).toBe(false)
  expect(rings("CASHIER", { status: "READY" }, "me")).toBe(true)
})

it("rings for new orders someone else brought in when you do both", () => {
  expect(stationFor({ role: "OWNER", roles: ["CASHIER", "KITCHEN"] })).toBe(
    "BOTH"
  )
  const mine = { status: "NEW", createdBy: { id: "me" } }
  expect(rings("BOTH", mine, "me")).toBe(false)
  expect(rings("BOTH", { ...mine, createdBy: { id: "qr" } }, "me")).toBe(true)
  expect(rings("BOTH", { status: "READY" }, "me")).toBe(false)
})

it("sounds only for payments the provider confirmed", () => {
  const paid = { paymentStatus: "PAID", payment: { method: "MOMO" } }
  expect(paymentConfirmed(paid)).toBe(true)
  expect(paymentConfirmed({ ...paid, payment: { method: "CASH" } })).toBe(false)
  expect(paymentConfirmed({ ...paid, paymentStatus: "PENDING" })).toBe(false)
})
