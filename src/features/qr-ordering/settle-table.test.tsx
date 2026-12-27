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
  charge: vi.fn(),
  check: vi.fn(),
  stop: vi.fn(),
  code: vi.fn(),
  charges: [] as object[],
  features: null as string[] | null,
}))

vi.mock("@apollo/client/react", () => ({
  useMutation: (document: {
    definitions: Array<{ name: { value: string } }>
  }) => {
    const mutations: Record<string, unknown> = {
      SettleTable: runtime.settle,
      ChargeTable: runtime.charge,
      CheckTableCharge: runtime.check,
      StopTableCharge: runtime.stop,
      SubmitTableChargeCode: runtime.code,
    }
    return [mutations[document.definitions[0].name.value], { loading: false }]
  },
  useQuery: () => ({ data: { tableCharges: runtime.charges } }),
  useApolloClient: () => ({ refetchQueries: runtime.refetch }),
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({
    has: (feature: string) =>
      !runtime.features || runtime.features.includes(feature),
  }),
}))
vi.mock("@/features/orders/at-momo", () => ({
  AT_PAUSED_MESSAGE: "paused",
  AtPausedNote: () => null,
  useAtPaused: () => false,
}))
vi.mock("./qr-image", () => ({
  qrDataUrl: (url: string) => Promise.resolve(`data:${url}`),
}))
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
  runtime.charges = []
  runtime.features = null
  for (const mock of [
    runtime.charge,
    runtime.check,
    runtime.stop,
    runtime.code,
  ])
    mock.mockReset()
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
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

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

const pending = {
  id: "c1",
  amount: 4000,
  status: "PENDING",
  needsCode: false,
  url: "https://pay.example.com/c1",
  displayText: null,
}

it("takes part of the tab in cash", async () => {
  render(tab(13500))
  open()
  fireEvent.click(screen.getByRole("button", { name: "Part of it" }))
  submit()
  expect(screen.getByRole("alert").textContent).toContain("up to GHS 135.00")
  fireEvent.change(screen.getByLabelText("Amount to pay (GHS)"), {
    target: { value: "40" },
  })
  fireEvent.change(screen.getByLabelText("Cash received (GHS)"), {
    target: { value: "50" },
  })
  screen.getByText("Change due GHS 10.00")
  submit()
  await waitFor(() => expect(runtime.settle).toHaveBeenCalled())
  expect(runtime.settle.mock.calls[0][0].variables.input).toMatchObject({
    expectedAmount: 13500,
    amount: 4000,
    cashReceived: 5000,
  })
})

it("shows a code to scan and closes by itself once the guest has paid", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  runtime.charge.mockResolvedValue({ data: { chargeTable: pending } })
  runtime.check
    .mockResolvedValueOnce({ data: { checkTableCharge: pending } })
    .mockRejectedValueOnce(new Error("Failed to fetch"))
    .mockResolvedValue({
      data: { checkTableCharge: { ...pending, status: "SUCCESS" } },
    })
  render(tab(13500))
  open()
  fireEvent.click(screen.getByRole("button", { name: "Part of it" }))
  fireEvent.change(screen.getByLabelText("Amount to pay (GHS)"), {
    target: { value: "40" },
  })
  fireEvent.click(screen.getByRole("button", { name: "QR code" }))
  fireEvent.click(screen.getByRole("button", { name: /^Show QR code/ }))
  const code = await screen.findByAltText("QR code to pay")
  expect(code.getAttribute("src")).toBe("data:https://pay.example.com/c1")
  expect(runtime.charge.mock.calls[0][0].variables.input).toMatchObject({
    method: "QR",
    amount: 4000,
  })
  await vi.advanceTimersByTimeAsync(4000)
  await vi.advanceTimersByTimeAsync(4000)
  await screen.findByText(/Can’t reach the server/)
  await vi.advanceTimersByTimeAsync(4000)
  await waitFor(() => expect(runtime.toast).toHaveBeenCalledOnce())
  expect(runtime.toast.mock.calls[0][0].description).toBe("Total GHS 40.00")
  expect(screen.queryByAltText("QR code to pay")).toBeNull()
})

it("sends a MoMo prompt and asks for the texted code when one is needed", async () => {
  const prompt = { ...pending, url: null, needsCode: true }
  runtime.charge.mockResolvedValue({ data: { chargeTable: prompt } })
  runtime.code.mockResolvedValue({
    data: { submitTableChargeCode: { ...prompt, needsCode: false } },
  })
  render(tab(4000))
  open()
  fireEvent.click(screen.getByRole("button", { name: "MoMo prompt" }))
  const send = () =>
    fireEvent.click(screen.getByRole("button", { name: /^Send prompt/ }))
  send()
  expect(screen.getByRole("alert").textContent).toContain("MoMo number")
  expect(runtime.charge).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText("MoMo wallet number"), {
    target: { value: "0241234567" },
  })
  send()
  fireEvent.change(await screen.findByLabelText("One-time code"), {
    target: { value: "123456" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Send code" }))
  await screen.findByText(/approve the prompt/)
  expect(runtime.code.mock.calls[0][0].variables).toEqual({
    id: "c1",
    code: "123456",
  })
})

it("lets staff reopen a payment that is still waiting, and cancel it", async () => {
  runtime.charges = [pending]
  runtime.stop.mockResolvedValue({
    data: { stopTableCharge: { ...pending, status: "FAILED" } },
  })
  render(tab(13500))
  open()
  fireEvent.click(screen.getByRole("button", { name: "Open" }))
  await screen.findByAltText("QR code to pay")
  fireEvent.click(screen.getByRole("button", { name: "Cancel this payment" }))
  await screen.findByRole("button", { name: "All of it" })
})

it("offers only cash and transfer when the plan has no phone payments", () => {
  runtime.features = []
  render(tab(13500))
  open()
  screen.getByRole("button", { name: "Transfer" })
  for (const name of ["MoMo prompt", "Card", "QR code"])
    expect(screen.queryByRole("button", { name })).toBeNull()
})
