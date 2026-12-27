// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { TakeOrderPayment, TakePaymentDialog } from "./take-payment-dialog"

interface LeftToPay {
  data?: { order: { id: string; remaining: number } }
}
const { save, onPaid, toast } = vi.hoisted(() => ({
  toast: vi.fn(),
  save: vi.fn(),
  onPaid: vi.fn(),
}))
const query = vi.hoisted((): LeftToPay => ({}))
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [save, { loading: false }],
  useQuery: () => query,
}))
vi.mock("@/components/ui/toaster", () => ({ toast }))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({ has: () => true }),
}))

const cash = () => screen.getByLabelText("Cash received (GHS)")
const pay = () => screen.getByRole("button", { name: /^Take payment/ })
const sent = () => save.mock.calls[0][0].variables.input

beforeEach(() => {
  save.mockReset().mockResolvedValue({
    data: {
      recordPayment: { changeDue: 2500, receiptDeliveryStatus: "QUEUED" },
    },
  })
  toast.mockReset()
  onPaid.mockReset()
  render(
    <TakePaymentDialog
      order={{ id: "o1", ticketNumber: "T1", total: 7500 }}
      onClose={() => undefined}
      onPaid={onPaid}
    />
  )
})
afterEach(cleanup)

it("works out change and refuses too little cash", async () => {
  fireEvent.change(cash(), { target: { value: "50" } })
  fireEvent.click(pay())
  expect((await screen.findByRole("alert")).textContent).toContain("at least")
  expect(save).not.toHaveBeenCalled()

  fireEvent.change(cash(), { target: { value: "100" } })
  expect(screen.getByText(/Change due GHS\s25.00/)).toBeTruthy()
  fireEvent.click(pay())
  await vi.waitFor(() => expect(onPaid).toHaveBeenCalled())
  expect(sent()).toMatchObject({ method: "CASH", amount: 10000 })
  expect(toast.mock.calls[0][0].description).toMatch(/Change due GHS\s25.00/)
})

it("records a transfer only once someone confirms it arrived", async () => {
  // Cash typed before changing method must not count against the transfer.
  fireEvent.change(cash(), { target: { value: "50" } })
  fireEvent.click(screen.getByRole("button", { name: "Transfer" }))
  expect(pay().hasAttribute("disabled")).toBe(true)
  fireEvent.click(screen.getByRole("checkbox"))
  fireEvent.click(pay())
  await vi.waitFor(() => expect(onPaid).toHaveBeenCalled())
  expect(sent()).toMatchObject({ method: "TRANSFER", amount: 7500 })
})

it("asks only for what is left when a guest already paid part", () => {
  cleanup()
  const dialog = () => (
    <TakeOrderPayment
      order={{ id: "o1", ticketNumber: "T1" }}
      onClose={() => undefined}
      onPaid={onPaid}
    />
  )
  const { rerender } = render(dialog())
  expect(screen.queryByRole("button", { name: /^Take payment/ })).toBeNull()
  query.data = { order: { id: "o1", remaining: 3000 } }
  rerender(dialog())
  expect(pay().textContent).toMatch(/GHS\s30.00/)
  fireEvent.change(cash(), { target: { value: "50" } })
  expect(screen.getByText(/Change due GHS\s20.00/)).toBeTruthy()
  query.data = { order: { id: "o1", remaining: 0 } }
  rerender(dialog())
  expect(screen.getByText("This order is already paid.")).toBeTruthy()
})
