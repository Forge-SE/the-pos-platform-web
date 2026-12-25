// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { LiveQueue } from "./live-queue"
import { queueFor, sourceLabel } from "./live-queue-model"

const runtime = vi.hoisted(() => ({
  orders: [] as object[],
  advance: vi.fn(),
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({
    data: { activeOrders: runtime.orders },
    loading: false,
    refetch: vi.fn(async () => undefined),
    subscribeToMore: () => () => undefined,
  }),
  useMutation: () => [runtime.advance, { loading: false }],
  useSubscription: () => ({}),
}))
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => ({
    role: "CASHIER",
    roles: ["CASHIER", "KITCHEN"],
  }),
}))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({ has: () => true }),
}))
vi.mock("./momo-retry-panel", async (original) => ({
  ...(await original<object>()),
  MomoRetryPanel: () => <p>Check payment</p>,
}))

function order(id: string, fields: object = {}) {
  const at = new Date(Date.now() - 60_000).toISOString()
  return {
    id,
    ticketNumber: `T-${id}`,
    channel: "counter",
    diningType: "TAKEAWAY",
    status: "NEW",
    paymentStatus: "PAID",
    momoAttempt: null,
    total: 2500,
    version: 1,
    createdAt: at,
    updatedAt: at,
    items: [{ id: `i-${id}`, name: "Jollof", quantity: 2, modifiers: [] }],
    ...fields,
  }
}

beforeEach(() => {
  window.history.replaceState(null, "", "/orders")
  runtime.advance.mockReset().mockResolvedValue({})
})
afterEach(cleanup)

it("shows payment and moves an order on with one tap", () => {
  runtime.orders = [order("1")]
  render(<LiveQueue />)
  expect(screen.getByText("Paid")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Take payment/ })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Start cooking" }))
  expect(runtime.advance.mock.calls[0][0].variables).toEqual({
    orderId: "1",
    status: "PREPARING",
  })
})

it("asks before completing an order nobody paid for", () => {
  runtime.orders = [order("2", { status: "READY", paymentStatus: "UNPAID" })]
  render(<LiveQueue />)
  fireEvent.click(screen.getByRole("button", { name: "Complete order" }))
  expect(runtime.advance).not.toHaveBeenCalled()
  expect(screen.getByText(/isn’t paid/)).toBeTruthy()
  fireEvent.click(
    screen.getByRole("button", { name: "Complete without payment" })
  )
  expect(runtime.advance.mock.calls[0][0].variables.status).toBe("COMPLETED")
})

it("offers a payment check while a MoMo prompt is waiting", () => {
  runtime.orders = [
    order("3", { paymentStatus: "PENDING", momoAttempt: { id: "m" } }),
  ]
  render(<LiveQueue />)
  expect(screen.getByText("Awaiting payment")).toBeTruthy()
  expect(screen.getByText("Check payment")).toBeTruthy()
  expect(screen.queryByRole("button", { name: /Take payment/ })).toBeNull()
})

it("lists oldest first and names where orders came from", () => {
  const older = { id: "a", status: "NEW", createdAt: "2026-01-01T10:00:00Z" }
  const newer = { id: "b", status: "READY", createdAt: "2026-01-01T11:00:00Z" }
  const done = { ...older, id: "c", status: "COMPLETED" }
  const all = [newer, done, older] as Parameters<typeof queueFor>[0]
  expect(queueFor(all, "ALL").map((entry) => entry.id)).toEqual(["a", "b"])
  expect(queueFor(all, "READY").map((entry) => entry.id)).toEqual(["b"])
  const from = (channel: string, diningType = "TAKEAWAY") =>
    sourceLabel({ channel, diningType })
  expect(from("counter")).toBe("Till")
  expect(from("qr_table")).toBe("QR")
  expect(from("phone_ai")).toBe("Phone")
  expect(from("counter", "DELIVERY")).toBe("Delivery")
})
