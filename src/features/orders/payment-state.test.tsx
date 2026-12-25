// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import {
  CheckPaymentButton,
  MomoProofDetails,
  PaymentBadge,
} from "./payment-state"
import { canCheckPayment } from "./payment-state-model"
import type { PaymentStatus } from "./payment-state-model"

const runtime = vi.hoisted(() => ({
  check: vi.fn(),
  toast: vi.fn(),
  role: "CASHIER",
}))
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [runtime.check, { loading: false }],
  useSubscription: () => ({}),
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => ({ role: runtime.role, roles: [runtime.role] }),
}))

const order = (paymentStatus: PaymentStatus, fields: object = {}) => ({
  id: "o1",
  status: "NEW",
  channel: "counter",
  paymentStatus,
  momoPayment: null,
  ...fields,
})
const proof = {
  network: "VODAFONE" as const,
  transactionId: "0000012345678",
  reference: "pos-abc",
  amount: 8500,
  paidAt: "2027-01-05T14:32:00Z",
  payerPhone: "020•••••67",
}

beforeEach(() => {
  runtime.role = "CASHIER"
  runtime.check.mockReset()
  runtime.toast.mockReset()
})
afterEach(cleanup)

it("names each payment state, and stays quiet on a cancelled unpaid order", () => {
  const { container, rerender } = render(
    <PaymentBadge order={order("UNPAID")} />
  )
  const shown = (status: PaymentStatus, fields?: object) => {
    rerender(<PaymentBadge order={order(status, fields)} />)
    return container.textContent
  }
  expect(shown("PENDING")).toBe("Awaiting payment")
  expect(shown("PAID")).toBe("Paid")
  expect(shown("FAILED")).toBe("Failed")
  expect(shown("REFUNDED")).toBe("Refunded")
  expect(shown("UNPAID", { status: "CANCELLED" })).toBe("")
  expect(shown("PAID", { status: "CANCELLED" })).toBe("Paid")
})

it("shows what to match against the MoMo alert, or the reference without an ID", () => {
  const { rerender } = render(<MomoProofDetails proof={proof} />)
  expect(screen.getByText("Telecel")).toBeTruthy()
  expect(screen.getByText("0000012345678")).toBeTruthy()
  expect(screen.getByText("020•••••67")).toBeTruthy()
  expect(screen.queryByText("pos-abc")).toBeNull()
  rerender(
    <MomoProofDetails
      proof={{ ...proof, network: null, transactionId: null, payerPhone: null }}
    />
  )
  expect(screen.getByText("pos-abc")).toBeTruthy()
  expect(screen.queryByText("Network")).toBeNull()
})

it("offers a check only where the provider could know something", () => {
  expect(canCheckPayment(order("PENDING"))).toBe(true)
  expect(canCheckPayment(order("UNPAID"))).toBe(false)
  expect(canCheckPayment(order("UNPAID", { channel: "qr_table" }))).toBe(true)
  expect(canCheckPayment(order("PAID", { channel: "qr_table" }))).toBe(false)
  expect(canCheckPayment(order("PENDING", { status: "CANCELLED" }))).toBe(false)
})

it("reports what the provider said", async () => {
  runtime.check.mockResolvedValue({
    data: { checkOrderPayment: order("PAID") },
  })
  const onChecked = vi.fn()
  render(<CheckPaymentButton order={order("PENDING")} onChecked={onChecked} />)
  fireEvent.click(screen.getByRole("button", { name: "Check payment" }))
  await waitFor(() => expect(onChecked).toHaveBeenCalled())
  expect(runtime.check).toHaveBeenCalledWith({ variables: { orderId: "o1" } })
  expect(runtime.toast.mock.calls[0][0].title).toBe("Payment received")
})

it("hides the check from staff who can't take payments", () => {
  runtime.role = "KITCHEN"
  render(<CheckPaymentButton order={order("PENDING")} />)
  expect(screen.queryByRole("button")).toBeNull()
})
