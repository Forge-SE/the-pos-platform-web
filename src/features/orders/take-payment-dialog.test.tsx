// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { TakePaymentDialog } from "./take-payment-dialog"

const { save, onPaid } = vi.hoisted(() => ({ save: vi.fn(), onPaid: vi.fn() }))
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [save, { loading: false }],
}))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({ has: () => true }),
}))

const cash = () => screen.getByLabelText("Cash received (GHS)")
const pay = () => screen.getByRole("button", { name: /^Take payment/ })
const sent = () => save.mock.calls[0][0].variables.input

beforeEach(() => {
  save.mockReset().mockResolvedValue({ data: {} })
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
