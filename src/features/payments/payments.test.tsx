// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { DocumentNode, OperationDefinitionNode } from "graphql"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { Mock } from "vitest"

import { Payments } from "./payments"
import type { LedgerPayment } from "./model"

interface Runtime {
  data: Record<string, unknown>
  variables: Record<string, unknown>
  mutate: Mock<(...args: unknown[]) => unknown>
  syncError?: Error
}
const runtime = vi.hoisted((): Runtime => ({
  data: {},
  variables: {},
  mutate: vi.fn(),
}))
const nameOf = (document: DocumentNode) =>
  (
    document.definitions.find(
      ({ kind }) => kind === "OperationDefinition"
    ) as OperationDefinitionNode
  ).name!.value
vi.mock("@apollo/client/react", () => ({
  useQuery: (document: DocumentNode, options?: { variables?: unknown }) => {
    runtime.variables[nameOf(document)] = options?.variables
    return {
      data: runtime.data[nameOf(document)],
      loading: false,
      refetch: () => Promise.resolve(),
      updateQuery: () => undefined,
    }
  },
  useMutation: (document: DocumentNode) => [
    (options?: unknown) => runtime.mutate(nameOf(document), options),
    {
      loading: false,
      error: nameOf(document) === "SyncPayouts" ? runtime.syncError : undefined,
    },
  ],
  useSubscription: () => ({}),
}))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))

const payment = (extra: Partial<LedgerPayment> = {}): LedgerPayment => ({
  id: "p1",
  at: "2027-02-03T12:30:00.000Z",
  orderId: "o1",
  tickets: "T0001",
  method: "MOMO",
  amount: 7550,
  wholeAmount: 12_000,
  reference: "pos-ref-1",
  network: "VODAFONE",
  transactionId: "998877",
  transactionIdSuffix: null,
  status: "PAID",
  ...extra,
})
const ledger = (...payments: LedgerPayment[]) => ({
  paymentLedger: { payments, totalCount: payments.length },
})
const connected = {
  connected: true,
  testMode: false,
  destination: null,
  syncedAt: "2027-02-03T08:00:00.000Z",
}
const open = (view?: string) => {
  window.history.replaceState(null, "", view ? `/?view=${view}` : "/")
  return render(<Payments />)
}

beforeEach(() => {
  runtime.syncError = undefined
  runtime.mutate.mockReset().mockResolvedValue({ data: null })
  runtime.data = {
    PaymentReceiptRestaurant: { restaurant: { name: "Test Kitchen" } },
    PayoutStatus: { payoutStatus: connected },
    PaymentLedger: ledger(payment()),
    Payouts: { payouts: { settlements: [], expected: [] } },
    PaymentReconciliation: { paymentReconciliation: [] },
  }
})
afterEach(cleanup)

it("shows a payment's order, method, network, reference, status and amount", () => {
  open()
  const row = screen.getByText("T0001").closest("tr")!
  for (const text of ["Mobile money · Telecel", "998877", "Paid", /75\.50/])
    expect(within(row).getByText(text)).toBeTruthy()
})

it("sends the search and starts again from the first page", () => {
  open()
  window.history.replaceState(null, "", "/?paymentsPage=3")
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "75.50" },
  })
  expect(runtime.variables.PaymentLedger).toMatchObject({
    filters: { search: "75.50", offset: 0 },
  })
})

it("copies a receipt with the reference, and offers none for a failed payment", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  })
  runtime.data.PaymentLedger = ledger(
    payment(),
    payment({ id: "p2", tickets: "T0002", status: "FAILED" })
  )
  open()
  const buttons = screen.getAllByRole("button", { name: "Receipt" })
  expect(buttons).toHaveLength(1)
  fireEvent.click(buttons[0])
  fireEvent.click(await screen.findByRole("button", { name: "Copy receipt" }))
  await waitFor(() => expect(writeText).toHaveBeenCalled())
  const text = writeText.mock.calls[0][0] as string
  for (const part of [
    "Test Kitchen",
    "Reference: pos-ref-1",
    "Transaction ID: 998877",
    "Network: Telecel",
    /Part of a payment of: GHS\s120\.00/,
    "T0001",
  ])
    expect(text).toMatch(part)
})

it("lists payouts with fees, and reads Paystack once on opening", () => {
  runtime.data.Payouts = {
    payouts: {
      settlements: [
        {
          id: "1",
          status: "success",
          date: "2027-02-02",
          collected: 10_000,
          fees: 195,
          paidOut: 9305,
          paymentCount: 2,
        },
      ],
      expected: [{ date: "2027-02-04", amount: 7550, paymentCount: 1 }],
    },
  }
  const { rerender } = open("payouts")
  rerender(<Payments />)
  expect(runtime.mutate.mock.calls).toEqual([["SyncPayouts", undefined]])
  for (const text of [
    "Paid out",
    /93\.05/,
    /Other deductions: GHS\s5\.00/,
    /1\.95/,
    /75\.50/,
  ])
    expect(screen.getByText(text)).toBeTruthy()
})

it("keeps saved payouts on screen when Paystack can't be read", () => {
  runtime.syncError = new Error("Paystack is unavailable")
  open("payouts")
  expect(screen.getByRole("alert").textContent).toContain(
    "Paystack is unavailable"
  )
  expect(screen.getByText("No payouts in the last 60 days.")).toBeTruthy()

  // Never read: "no payouts" would be a guess.
  cleanup()
  runtime.data.PayoutStatus = { payoutStatus: { ...connected, syncedAt: null } }
  open("payouts")
  expect(screen.getByRole("alert")).toBeTruthy()
  expect(screen.queryByText("No payouts in the last 60 days.")).toBeNull()
})

it("asks for Paystack to be connected, without trying to read it", () => {
  runtime.data.PayoutStatus = {
    payoutStatus: { ...connected, connected: false },
  }
  open("payouts")
  expect(screen.getByText("Connect Paystack to see payouts")).toBeTruthy()
  expect(runtime.mutate).not.toHaveBeenCalled()
})

it("flags what doesn't match on a day, and says when a day does", () => {
  const day = {
    date: "2027-02-02",
    paymentCount: 2,
    paidAmount: 10_000,
    settledAmount: 10_000,
    fees: 195,
    waitingAmount: 0,
    mismatches: [],
  }
  runtime.data.PaymentReconciliation = {
    paymentReconciliation: [
      {
        ...day,
        date: "2027-02-03",
        settledAmount: 0,
        mismatches: [
          {
            kind: "NOT_SETTLED",
            reference: "pos-ref-9",
            tickets: ["T0009"],
            orderAmount: 10_000,
            settledAmount: 0,
          },
        ],
      },
      day,
    ],
  }
  open("check")
  expect(screen.getByText("Paid, but not in any payout yet")).toBeTruthy()
  expect(screen.getByText(/T0009.*pos-ref-9/)).toBeTruthy()
  expect(screen.getByText("1 to check")).toBeTruthy()
  expect(screen.getByText("Matches")).toBeTruthy()
})
