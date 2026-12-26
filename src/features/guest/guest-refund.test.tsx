// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { GuestPaidScreen } from "./guest-paid"
import { RefundNotice } from "./refund-notice"

const payment = {
  id: "p1",
  scope: "CHECKOUT",
  status: "REFUND_DUE",
  amount: 9000,
  currency: "GHS",
  reference: "qr-1",
  orderId: null,
}
const runtime = vi.hoisted(() => ({ confirm: vi.fn(), clearCart: vi.fn() }))
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [runtime.confirm],
  useQuery: (_query: unknown, options: { skip?: boolean }) => ({
    data: options.skip
      ? undefined
      : { myRefundDue: payment, guestVenue: { restaurant: { theme: null } } },
  }),
}))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: string }) => <a href="/">{children}</a>,
}))
vi.mock("@/features/guest/cart", () => ({
  clearStoredCart: runtime.clearCart,
}))
vi.mock("@/features/guest/guest-venue", () => ({ rememberLastOrder: vi.fn() }))

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
/** A second at a time: each check is scheduled only once React re-renders. */
async function wait(seconds: number) {
  for (let second = 0; second < seconds; second += 1)
    await act(() => vi.advanceTimersByTimeAsync(1_000))
}
const text = () => document.body.textContent

it("tells a guest whose paid order was refused to ask for a refund", async () => {
  // Refused at first; the refund is decided a few minutes later.
  runtime.confirm.mockRejectedValue(new Error("Unavailable"))
  render(<GuestPaidScreen slug="cafe" reference="qr-1" />)
  await wait(120)
  expect(text()).toContain("don't pay again")

  runtime.confirm.mockResolvedValue({ data: { confirmGuestPayment: payment } })
  await wait(20)
  expect(text()).toMatch(/We received .*90\.00, but your order couldn't be/)
  expect(text()).toContain("speak to staff for a refund")
  expect(text()).not.toMatch(/haven't been charged|try again|didn't go through/)
  expect(runtime.clearCart).toHaveBeenCalledWith("cafe")
})

it("shows the same on the menu until it is hidden", () => {
  const view = render(<RefundNotice slug="cafe" />)
  expect(text()).toContain("speak to staff for a refund")
  fireEvent.click(screen.getByRole("button", { name: "Hide" }))
  expect(text()).toBe("")
  view.unmount()
  render(<RefundNotice slug="cafe" />)
  expect(text()).toBe("")
})
