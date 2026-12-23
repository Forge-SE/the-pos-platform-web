// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { BANNER_MS, PaymentAlerts } from "./payment-alerts"
import type { ReceivedPayment } from "./payment-alerts"

const runtime = vi.hoisted(() => ({
  role: "CASHIER",
  subscription: null as null | {
    skip: boolean
    onData: (event: unknown) => void
  },
  chime: vi.fn(),
  alarm: vi.fn(),
  sounds: true,
}))
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [vi.fn(), {}],
  useSubscription: (_document: unknown, options: never) => {
    runtime.subscription = options
  },
}))
vi.mock("@/lib/use-session-profile", () => ({
  useSessionProfile: () => ({ role: runtime.role }),
}))
vi.mock("./station-chime", () => ({
  playPaymentChime: runtime.chime,
  playStationChime: runtime.alarm,
  soundsOn: () => runtime.sounds,
}))

const payment: ReceivedPayment = {
  reference: "pos-abc",
  transactionId: "77001",
  network: "VODAFONE",
  amount: 8500,
  orders: [{ id: "o1", ticketNumber: "T1042" }],
}
const arrive = (fields: Partial<ReceivedPayment> = {}) =>
  act(() =>
    runtime.subscription?.onData({
      data: { data: { paymentReceived: { ...payment, ...fields } } },
    })
  )

beforeEach(() => {
  vi.useFakeTimers()
  runtime.role = "CASHIER"
  runtime.sounds = true
  runtime.chime.mockReset()
  runtime.alarm.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("is silent on page load, then announces a payment with its own sound", () => {
  render(<PaymentAlerts />)
  const region = screen.getByRole("status")
  expect(region.getAttribute("aria-live")).toBe("polite")
  expect(region.textContent).toBe("")
  expect(runtime.chime).not.toHaveBeenCalled()

  arrive()
  expect(region.textContent).toContain("Payment received")
  expect(region.textContent).toContain("85.00")
  expect(region.textContent).toContain("Order T1042 · Telecel MoMo")
  expect(region.textContent).toContain("Reference: 77001")
  expect(runtime.chime).toHaveBeenCalledOnce()
  expect(runtime.alarm).not.toHaveBeenCalled()
})

it("alerts once for a payment, even one that covers several orders", () => {
  render(<PaymentAlerts />)
  const orders = [...payment.orders, { id: "o2", ticketNumber: "T1043" }]
  arrive({ orders })
  arrive({ orders })
  expect(screen.getAllByText(/Payment received/)).toHaveLength(1)
  expect(screen.getByText(/Orders T1042, T1043/)).toBeTruthy()
  expect(runtime.chime).toHaveBeenCalledOnce()
})

it("shows the banner without a sound while sounds are off", () => {
  runtime.sounds = false
  render(<PaymentAlerts />)
  arrive()
  expect(screen.getByText(/Payment received/)).toBeTruthy()
  expect(runtime.chime).not.toHaveBeenCalled()
})

it("goes away by itself, or when dismissed", () => {
  render(<PaymentAlerts />)
  arrive()
  arrive({ reference: "pos-def", transactionId: null })
  expect(screen.getByText("Reference: pos-def")).toBeTruthy()
  fireEvent.click(
    screen.getAllByRole("button", { name: "Dismiss payment alert" })[0]
  )
  expect(screen.queryByText("Reference: pos-def")).toBeNull()
  expect(screen.getByText("Reference: 77001")).toBeTruthy()
  act(() => vi.advanceTimersByTime(BANNER_MS))
  expect(screen.getByRole("status").textContent).toBe("")
})

it("listens at the till and in the kitchen only", () => {
  for (const [role, skip] of [
    ["CASHIER", false],
    ["KITCHEN", false],
    ["MANAGER", false],
    ["OWNER", true],
  ] as const) {
    runtime.role = role
    render(<PaymentAlerts />)
    expect(runtime.subscription?.skip).toBe(skip)
    cleanup()
  }
})
