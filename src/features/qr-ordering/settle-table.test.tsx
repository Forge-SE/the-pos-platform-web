// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { AddedBy } from "./order-guest-details"
import { ORDER_GUEST_FIELDS, TABLE_VISIT_ORDERS } from "./operations"
import { SettleTable } from "./settle-table"

const runtime = vi.hoisted(() => ({
  settle: vi.fn(),
  toast: vi.fn(),
  refetch: vi.fn(),
  permissions: [] as string[],
}))

vi.mock("@apollo/client/react", () => ({
  useMutation: () => [runtime.settle, { loading: false }],
  useApolloClient: () => ({ refetchQueries: runtime.refetch }),
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))
vi.mock("@/lib/auth-token", async (original) => ({
  ...(await original<object>()),
  getAccessTokenProfile: () => ({
    role: "CASHIER",
    permissions: runtime.permissions,
  }),
}))

beforeEach(() => {
  runtime.permissions = ["PAYMENTS_RECORD"]
  runtime.toast.mockReset()
  runtime.refetch.mockReset().mockResolvedValue([])
  runtime.settle.mockReset().mockResolvedValue({
    data: {
      settleTable: {
        amount: 13500,
        changeDue: 6500,
        orderCount: 2,
        closed: false,
      },
    },
  })
})
afterEach(cleanup)

const tab = (remaining: number) => (
  <SettleTable sessionId="s1" label="Table 4" remaining={remaining} />
)
const open = () =>
  fireEvent.click(screen.getByRole("button", { name: /^Take payment/ }))
const submit = () => {
  const buttons = screen.getAllByRole("button", { name: /^Take payment/ })
  fireEvent.click(buttons[buttons.length - 1])
}

it("takes cash for the whole tab and says what change to give", async () => {
  render(tab(13500))
  open()
  fireEvent.change(screen.getByLabelText("Cash received (GHS)"), {
    target: { value: "200" },
  })
  screen.getByText("Change due GHS 65.00")
  submit()
  await waitFor(() => expect(runtime.toast).toHaveBeenCalled())
  expect(runtime.settle.mock.calls[0][0].variables.input).toMatchObject({
    sessionId: "s1",
    method: "CASH",
    expectedAmount: 13500,
    cashReceived: 20000,
  })
  expect(runtime.toast.mock.calls[0][0]).toMatchObject({
    title: "Table 4: paid",
    description: "Change due GHS 65.00",
  })
  expect(runtime.refetch).toHaveBeenCalled()
})

it("refuses too little cash", () => {
  render(tab(13500))
  open()
  fireEvent.change(screen.getByLabelText("Cash received (GHS)"), {
    target: { value: "100" },
  })
  submit()
  expect(screen.getByRole("alert").textContent).toContain("GHS 135.00")
  expect(runtime.settle).not.toHaveBeenCalled()
})

it("sends the same request id when a failed payment is tried again", async () => {
  runtime.settle.mockRejectedValueOnce(new Error("Failed to fetch"))
  render(tab(13500))
  open()
  submit()
  await screen.findByRole("alert")
  submit()
  await waitFor(() => expect(runtime.settle).toHaveBeenCalledTimes(2))
  const [first, second] = runtime.settle.mock.calls.map(
    ([call]) => call.variables.input.idempotencyKey
  )
  expect(second).toBe(first)
})

it("stops staff collecting the old amount when the bill changes", () => {
  const { rerender } = render(tab(13500))
  open()
  rerender(tab(9000))
  expect(screen.getByRole("alert").textContent).toContain("GHS 90.00")
  fireEvent.click(screen.getByRole("button", { name: "Use the new amount" }))
  screen.getByText("Everything left on the tab: GHS 90.00")
})

it("is hidden when the tab is paid or staff can't take payments", () => {
  const { container, rerender } = render(tab(0))
  expect(container.textContent).toBe("")
  runtime.permissions = ["ORDERS_CREATE"]
  rerender(tab(13500))
  expect(container.textContent).toBe("")
})

it("says who added an order", () => {
  const { container, rerender } = render(
    <AddedBy
      order={{
        channel: "qr_table",
        createdBy: { name: "QR ordering" },
        guestProfile: { displayName: "Ama" },
      }}
    />
  )
  expect(container.textContent).toBe("Added by Ama (QR)")
  rerender(
    <AddedBy
      order={{ channel: "qr_table", createdBy: null, guestProfile: null }}
    />
  )
  expect(container.textContent).toBe("Added by a guest (QR)")
  rerender(
    <AddedBy order={{ channel: "counter", createdBy: { name: "Kofi" } }} />
  )
  expect(container.textContent).toBe("Added by Kofi")
})

it("asks for the whole guest profile, so the kitchen board keeps the allergies", () => {
  const asked = TABLE_VISIT_ORDERS.loc!.source.body
  const fields = /guestProfile \{ ([^}]+) \}/.exec(ORDER_GUEST_FIELDS)![1]
  for (const field of fields.split(" ")) expect(asked).toContain(field)
})
