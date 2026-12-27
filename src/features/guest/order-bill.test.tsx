// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { readGuestSession, writeGuestSession } from "./guest-session"
import type { GuestOrderBill } from "./operations"
import { OrderBillScreen } from "./order-bill"

const runtime = vi.hoisted(() => ({
  view: {},
  start: vi.fn(),
  pay: vi.fn(),
  refetch: vi.fn(),
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({
    data: { guestOrderBill: runtime.view },
    refetch: runtime.refetch,
  }),
  useMutation: (mutation: { definitions: { name: { value: string } }[] }) => [
    mutation.definitions[0].name.value === "PayOrderBill"
      ? runtime.pay
      : runtime.start,
    { loading: false },
  ],
}))
vi.mock("@/features/guest/use-guest-theme", () => ({ useGuestTheme: vi.fn() }))
vi.mock("@/features/guest/slide-to-pay", () => ({
  SlideToPay: ({
    label,
    onConfirm,
    disabled,
  }: {
    label: string
    onConfirm: () => void
    disabled?: boolean
  }) => (
    <button disabled={disabled} onClick={onConfirm}>
      {label}
    </button>
  ),
}))

const view = {
  restaurant: { name: "Cafe", slug: "cafe", currency: "GHS", logoUrl: null },
  ticketNumber: "T0007",
  tableLabel: "Table 4",
  status: "OPEN",
  payable: true,
  problem: null,
  tipPercents: [],
  atMomoPaused: false,
  bill: {
    orders: [],
    items: [],
    total: 9000,
    paid: 0,
    remaining: 9000,
    beingPaid: 0,
    splitPeople: null,
    splitPaid: 0,
    payers: [],
    paidWithStaff: 0,
  },
} as unknown as GuestOrderBill
const show = (change: Partial<GuestOrderBill> = {}) => {
  runtime.view = { ...view, ...change }
  return render(<OrderBillScreen code="code" />)
}
const text = () => document.body.textContent

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  runtime.refetch.mockResolvedValue({})
  runtime.start.mockResolvedValue({
    data: {
      startPayerSession: {
        accessToken: "a",
        refreshToken: "r",
        account: { id: "g1", displayName: null },
      },
    },
  })
  // Refused, so the test page is not sent to Paystack.
  runtime.pay.mockRejectedValue(new Error("The bill changed."))
})
afterEach(cleanup)

it("pays without asking who the guest is, and says why when refused", async () => {
  show()
  expect(text()).toContain("Order T0007 · Table 4")
  fireEvent.click(screen.getByRole("button", { name: /Slide to pay .*90\.00/ }))
  await screen.findByText(/The bill changed/)
  expect(readGuestSession()?.accessToken).toBe("a")
  expect(runtime.pay.mock.calls[0][0].variables).toMatchObject({
    code: "code",
    expectedAmount: 9000,
    tip: null,
  })
  expect(runtime.refetch).toHaveBeenCalled()

  // The same guest pays again: no second account, and the same key, so no second charge.
  fireEvent.click(screen.getByRole("button", { name: /Slide to pay/ }))
  await waitFor(() => expect(runtime.pay).toHaveBeenCalledTimes(2))
  expect(runtime.start).toHaveBeenCalledTimes(1)
  expect(runtime.pay.mock.calls[1][0].variables.idempotencyKey).toBe(
    runtime.pay.mock.calls[0][0].variables.idempotencyKey
  )
})

it("starts afresh when the session from an earlier visit has expired", async () => {
  writeGuestSession({
    accessToken: "old",
    refreshToken: "old",
    account: { id: "g0", displayName: "Ama" },
  } as Parameters<typeof writeGuestSession>[0])
  runtime.pay.mockImplementationOnce(() => {
    // What the client does when the old session can't be renewed.
    writeGuestSession(null)
    return Promise.reject(new Error("Your session has expired."))
  })
  show()
  fireEvent.click(screen.getByRole("button", { name: /Slide to pay/ }))
  await screen.findByText(/The bill changed/)
  expect(runtime.start).toHaveBeenCalledTimes(1)
  expect(runtime.pay).toHaveBeenCalledTimes(2)
})

it("splits the bill", () => {
  show()
  fireEvent.click(screen.getByRole("button", { name: /Split the bill/ }))
  fireEvent.click(screen.getByRole("button", { name: /equally/i }))
  expect(
    screen.getByRole("button", { name: /Slide to pay .*45\.00/ })
  ).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Back to the bill" }))
  fireEvent.click(screen.getByRole("button", { name: "Back to the bill" }))
  expect(
    screen.getByRole("button", { name: /Slide to pay .*90\.00/ })
  ).toBeTruthy()
})

it("offers no payment when there is nothing to pay here", () => {
  show({ payable: false, problem: "Please pay staff for this order." })
  expect(text()).toContain("Please pay staff")
  cleanup()
  show({ status: "PAID", payable: false })
  expect(text()).toContain("This bill is paid")
  cleanup()
  show({ status: "CANCELLED", payable: false })
  expect(text()).toContain("This order was cancelled")
  cleanup()
  show({ bill: { ...view.bill, beingPaid: 9000 } })
  expect(text()).toContain("Someone else is paying the rest now")
  expect(screen.queryByRole("button", { name: /pay/ })).toBeNull()
})
