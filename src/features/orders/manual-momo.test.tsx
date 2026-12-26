// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { PaymentDonut } from "@/components/payment-donut"
import { ShiftPayments } from "@/features/shifts/shift-payments"
import type { UnpaidShiftOrder } from "@/features/shifts/shift-payments"
import { ManualMomoDetails, PaymentBadge } from "./payment-state"
import { paymentFilters } from "./payment-state-model"
import { TakePaymentDialog } from "./take-payment-dialog"

const runtime = vi.hoisted(() => ({
  save: vi.fn(),
  permissions: [] as string[],
}))
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [runtime.save, { loading: false }],
  useQuery: () => ({}),
  useSubscription: () => ({}),
}))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({ has: () => true }),
}))
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => ({
    role: "CASHIER",
    permissions: runtime.permissions,
  }),
}))
vi.mock("@/features/orders/receipt-dialog", () => ({
  ReceiptDialog: () => null,
}))

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const arrived = () =>
  screen.getByRole("checkbox", { name: /has arrived on the restaurant/ })
const suffix = () => screen.getByLabelText<HTMLInputElement>(/^Last 4/)
const input = (call = 0) => runtime.save.mock.calls[call][0].variables.input

function openDialog() {
  const onPaid = vi.fn()
  render(
    <TakePaymentDialog
      order={{ id: "o1", ticketNumber: "T1", total: 7500 }}
      onClose={() => undefined}
      onPaid={onPaid}
    />
  )
  return onPaid
}

beforeEach(() => {
  window.history.replaceState(null, "", "/")
  runtime.permissions = ["PAYMENTS_RECORD", "PAYMENTS_RECORD_MANUAL"]
  runtime.save.mockReset().mockResolvedValue({
    data: { recordManualMomoPayment: { receiptDeliveryStatus: "QUEUED" } },
  })
})
afterEach(cleanup)

it("needs the network and a check that the money arrived, but not the ID", async () => {
  const onPaid = openDialog()
  fireEvent.click(button("MoMo to our number"))
  expect(button(/^Take payment/).hasAttribute("disabled")).toBe(true)
  fireEvent.click(arrived())
  fireEvent.click(button(/^Take payment/))
  expect((await screen.findByRole("alert")).textContent).toContain("network")
  expect(runtime.save).not.toHaveBeenCalled()

  fireEvent.click(button("Telecel"))
  fireEvent.click(button(/^Take payment/))
  await waitFor(() => expect(onPaid).toHaveBeenCalled())
  expect(input()).toEqual({
    orderId: "o1",
    amount: 7500,
    network: "VODAFONE",
    transactionIdSuffix: null,
    receiptChannel: "PRINT",
    idempotencyKey: expect.any(String),
  })
})

it("keeps the last 4 of a pasted ID, and retries with the same key", async () => {
  const onPaid = openDialog()
  fireEvent.click(button("MoMo to our number"))
  fireEvent.click(button("MTN"))
  fireEvent.click(arrived())
  fireEvent.change(suffix(), { target: { value: "12" } })
  fireEvent.click(button(/^Take payment/))
  expect((await screen.findByRole("alert")).textContent).toContain("last 4")
  expect(runtime.save).not.toHaveBeenCalled()

  fireEvent.change(suffix(), { target: { value: "0000 1234-5a7b" } })
  expect(suffix().value).toBe("5A7B")
  runtime.save.mockRejectedValueOnce(new Error("Network failure"))
  fireEvent.click(button(/^Take payment/))
  await waitFor(() => expect(runtime.save).toHaveBeenCalledTimes(1))
  await screen.findByRole("alert")
  fireEvent.click(button(/^Take payment/))
  await waitFor(() => expect(onPaid).toHaveBeenCalled())
  expect(input(0).transactionIdSuffix).toBe("5A7B")
  expect(input(1).idempotencyKey).toBe(input(0).idempotencyKey)
})

it("is only offered to staff a manager trusts with it", () => {
  for (const permissions of [["PAYMENTS_RECORD"], ["PAYMENTS_RECORD_MANUAL"]]) {
    runtime.permissions = permissions
    openDialog()
    expect(screen.queryByRole("button", { name: /our number/ })).toBeNull()
    expect(button("Cash")).toBeTruthy()
    cleanup()
  }
})

it("never reads as plain Paid, and has its own filter and details", () => {
  const { container } = render(
    <PaymentBadge order={{ status: "NEW", paymentStatus: "PAID_MANUAL" }} />
  )
  expect(container.textContent).toBe("Paid (manual)")
  expect(paymentFilters.PAID.statuses).toEqual(["PAID"])
  expect(paymentFilters.PAID_MANUAL.statuses).toEqual(["PAID_MANUAL"])
  render(
    <ManualMomoDetails
      payment={{
        network: "AIRTELTIGO",
        transactionIdSuffix: "5A7B",
        amount: 7500,
        recordedAt: "2027-01-05T14:32:00Z",
        recordedBy: "Kofi",
      }}
    />
  )
  for (const text of ["AT", "5A7B", "Kofi"])
    expect(screen.getByText(text)).toBeTruthy()
})

it("has its own line in the payment split", () => {
  render(
    <PaymentDonut
      breakdown={[
        { method: "MOMO", amount: 2500 },
        { method: "MOMO_MANUAL", amount: 7500 },
      ]}
    />
  )
  const line = screen.getByText("MoMo · Paid (manual)").closest("li")
  expect(line?.textContent).toMatch(/75%.*75\.00/)
})

const unpaid = (status: "PENDING" | "FAILED" | null): UnpaidShiftOrder => ({
  id: "o1",
  ticketNumber: "T1",
  total: 7500,
  createdAt: "2027-01-05T12:00:00Z",
  status: "COMPLETED",
  diningType: "TAKEAWAY",
  momoAttempt: status
    ? {
        id: "a1",
        reference: "pos-1",
        status,
        amount: 7500,
        providerStatus: null,
        displayText: null,
        failureReason: null,
      }
    : null,
})
function openShift(order: UnpaidShiftOrder) {
  render(
    <ShiftPayments
      check={{
        shiftId: "s1",
        activeOrderCount: 0,
        unpaidOrders: [order],
        electronicPayments: [
          { label: "MOMO", count: 1, amount: 2500, refundedAmount: 0 },
          { label: "MOMO_MANUAL", count: 2, amount: 9000, refundedAmount: 500 },
        ],
      }}
      loading={false}
      error={false}
      canRecord
      onRefresh={() => Promise.resolve()}
    />
  )
}

it("is reconciled on its own line at shift close, outside the drawer", () => {
  openShift(unpaid(null))
  const section = screen.getByRole("region", { name: "Not in the drawer" })
  expect(section.textContent).toMatch(/MoMo \(1\)GHS\s25\.00/)
  expect(section.textContent).toMatch(
    /MoMo · Paid \(manual\) \(2\)GHS\s90\.00−GHS\s5\.00 refunded/
  )
})

it("settles a completed order after its prompt failed, not while it is pending", async () => {
  openShift(unpaid("PENDING"))
  expect(screen.queryByRole("button", { name: /our number/ })).toBeNull()
  cleanup()

  openShift(unpaid("FAILED"))
  fireEvent.click(button("MoMo to our number"))
  await screen.findByRole("dialog")
  // Cash and transfers stay blocked once a prompt was sent.
  expect(screen.queryByRole("button", { name: "Bank transfer" })).toBeNull()
  fireEvent.click(button("MTN"))
  fireEvent.click(arrived())
  fireEvent.click(button("Confirm received payment"))
  await waitFor(() => expect(runtime.save).toHaveBeenCalledOnce())
  expect(input()).toMatchObject({ orderId: "o1", amount: 7500, network: "MTN" })
})
