// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import {
  MY_SERVICE_REQUESTS,
  MY_TABLE_BILL,
  PAY_TABLE_BILL,
} from "./operations"
import type { GuestBill, GuestBillItem, GuestVenue } from "./operations"
import { BillProgress } from "./bill-progress"
import { equalShare, itemsPrice } from "./share-picker"
import { TabSheet } from "./tab-sheet"

// No live connection here; see use-table-live.test.tsx.
vi.mock("./use-table-live", () => ({ useTableLive: () => undefined }))

const venue: GuestVenue = {
  restaurant: {
    name: "Mama's Kitchen",
    slug: "mamas",
    currency: "GHS",
    description: null,
    logoUrl: null,
    coverUrl: null,
  },
  point: { kind: "TABLE", label: "Table 4" },
  acceptingOrders: true,
  cashAllowed: true,
  onlinePaymentAllowed: true,
  tipPercents: [10],
  atMomoPaused: false,
}
const item = (over: Partial<GuestBillItem>): GuestBillItem => ({
  id: "jollof",
  name: "Jollof Rice",
  quantity: 1,
  amount: 4500,
  left: 1,
  leftAmount: 4500,
  mine: true,
  takenBy: [],
  ...over,
})
const bill = (over: Partial<GuestBill> = {}): GuestBill => ({
  orders: [],
  items: [
    item({}),
    item({
      id: "sobolo",
      name: "Sobolo",
      quantity: 3,
      amount: 4500,
      left: 3,
      mine: false,
    }),
  ],
  total: 9000,
  paid: 0,
  remaining: 9000,
  beingPaid: 0,
  splitPeople: null,
  splitPaid: 0,
  payers: [],
  paidWithStaff: 0,
  ...over,
})

async function showTab(shown: GuestBill, failure = "stop here") {
  const paid = vi.fn()
  const loaded = vi.fn()
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: MY_TABLE_BILL, variables: () => true },
          maxUsageCount: Infinity,
          result: () => {
            loaded()
            return {
              data: {
                myTableBill: {
                  __typename: "GuestBill",
                  ...shown,
                  items: shown.items.map((line) => ({
                    __typename: "GuestBillItem",
                    ...line,
                  })),
                  payers: shown.payers.map((payer) => ({
                    __typename: "GuestBillPayer",
                    ...payer,
                  })),
                },
              },
            }
          },
        },
        {
          request: { query: MY_SERVICE_REQUESTS, variables: () => true },
          maxUsageCount: Infinity,
          result: { data: { myServiceRequests: [] } },
        },
        {
          request: {
            query: PAY_TABLE_BILL,
            variables: ({
              share,
              tip,
              expectedAmount,
            }: Record<string, unknown>) => {
              paid({ share, tip, expectedAmount })
              return true
            },
          },
          error: new Error(failure),
        },
      ]}
    >
      <TabSheet
        open
        onOpenChange={vi.fn()}
        venue={venue}
        slug="mamas"
        token="t"
      />
    </MockedProvider>
  )
  await screen.findByText("Pay with cash")
  return { paid, loaded }
}
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }))
const split = (way: RegExp) => {
  press("Split the bill")
  press(way)
}
const pay = (name: string) =>
  fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" })

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  )
})
afterEach(cleanup)

describe("paying a share of the table's bill", () => {
  it("pays everything unless the guest chooses a share", async () => {
    const { paid } = await showTab(bill())
    pay("Slide to pay GHS 90.00")
    await waitFor(() =>
      expect(paid).toHaveBeenCalledWith({
        share: null,
        tip: null,
        expectedAmount: 9000,
      })
    )
  })

  it("splits equally, with the tip on this guest's share only", async () => {
    const { paid } = await showTab(bill())
    split(/Split equally/)
    press("More: people")
    screen.getByText("GHS 30.00")
    press("10%")
    pay("Slide to pay GHS 33.00")
    await waitFor(() =>
      expect(paid).toHaveBeenCalledWith({
        share: { people: 3 },
        tip: 300,
        expectedAmount: 3000,
      })
    )
  })

  it("joins the split someone already started, at the same share", async () => {
    await showTab(
      bill({
        paid: 3000,
        remaining: 6000,
        splitPeople: 3,
        splitPaid: 1,
        payers: [
          { id: "p1", name: "Kofi", status: "PAID", amount: 3000, mine: false },
        ],
      })
    )
    screen.getByText("Your table is splitting 3 ways")
    press("Pay my share")
    screen.getByText("GHS 30.00")
    screen.getByText("1 of 3 shares already taken")
    expect(
      document.querySelectorAll("[data-share=taken], [data-share=mine]")
    ).toHaveLength(2)
  })

  it("does not ask a guest who has paid to pay again", async () => {
    await showTab(
      bill({
        paid: 3000,
        remaining: 6000,
        splitPeople: 3,
        splitPaid: 1,
        payers: [
          { id: "p1", name: "Ama", status: "PAID", amount: 3000, mine: true },
        ],
      })
    )
    expect(screen.queryByText(/Your table is splitting/)).toBeNull()
  })

  it("shows who has paid and who is paying now", () => {
    render(
      <BillProgress
        currency="GHS"
        bill={bill({
          paid: 5000,
          remaining: 4000,
          beingPaid: 1500,
          paidWithStaff: 2000,
          payers: [
            { id: "p1", name: "Ama", status: "PAID", amount: 3000, mine: true },
            {
              id: "p2",
              name: "Kofi",
              status: "PAYING",
              amount: 1500,
              mine: false,
            },
            { id: "p3", name: null, status: "PAYING", amount: 0, mine: false },
          ],
        })}
      />
    )
    const rows = Array.from(
      screen.getByLabelText("Who has paid").querySelectorAll("li"),
      (row) => row.textContent
    )
    expect(rows).toEqual([
      "YYouPaidGHS 30.00",
      "KKofiPaying nowGHS 15.00",
      "AA guestPaying nowGHS 0.00",
      "Paid with staffGHS 20.00",
    ])
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "56"
    )
  })

  it("names who covered an item, and goes back a step at a time", async () => {
    await showTab(
      bill({
        items: [
          item({}),
          item({
            id: "x",
            name: "Waakye",
            left: 0,
            leftAmount: 0,
            takenBy: ["Kofi"],
          }),
        ],
      })
    )
    split(/Pay for my items/)
    screen.getByText("Covered by Kofi")
    press("Back")
    screen.getByRole("button", { name: /Pay an amount/ })
    press("Back")
    screen.getByRole("button", { name: "Slide to pay GHS 90.00" })
  })

  it("starts with the guest's own items and lets them add part of another", async () => {
    const { paid } = await showTab(bill())
    split(/Pay for my items/)
    expect(
      screen
        .getByRole("checkbox", { name: /Jollof/ })
        .getAttribute("aria-checked")
    ).toBe("true")
    press("More: Sobolo")
    pay("Slide to pay GHS 60.00")
    await waitFor(() =>
      expect(paid).toHaveBeenCalledWith({
        share: {
          items: [
            { id: "jollof", quantity: 1 },
            { id: "sobolo", quantity: 1 },
          ],
        },
        tip: null,
        expectedAmount: 6000,
      })
    )
  })

  it("can't pay without choosing something", async () => {
    await showTab(bill())
    split(/Pay for my items/)
    fireEvent.click(screen.getByRole("checkbox", { name: /Jollof/ }))
    expect(
      screen.getByRole("button", { name: "Choose your items" })
    ).toHaveProperty("disabled", true)
  })

  it("takes a typed amount, up to what is left", async () => {
    await showTab(bill({ beingPaid: 5000 }))
    split(/Pay an amount/)
    const box = screen.getByLabelText("Amount in GHS")
    fireEvent.change(box, { target: { value: "40.01" } })
    expect(screen.getByRole("alert").textContent).toMatch(/more than/)
    fireEvent.change(box, { target: { value: "25" } })
    expect(
      screen.getByRole("button", { name: "Slide to pay GHS 25.00" })
    ).toHaveProperty("disabled", false)
  })

  it("waits while someone else pays the rest", async () => {
    await showTab(bill({ beingPaid: 9000 }))
    screen.getByText(/paying the rest now/)
    expect(screen.queryByRole("button", { name: /Slide to pay/ })).toBeNull()
  })

  it("shows the new bill when the payment is refused", async () => {
    const { loaded } = await showTab(bill(), "The bill changed")
    const before = loaded.mock.calls.length
    pay("Slide to pay GHS 90.00")
    await screen.findByText("The bill changed")
    await waitFor(() =>
      expect(loaded.mock.calls.length).toBeGreaterThan(before)
    )
  })

  it("prices shares as the API does", () => {
    expect(equalShare(bill({ remaining: 10_000 }), 3)).toBe(3334)
    const odd = item({ quantity: 3, amount: 100, left: 3, leftAmount: 100 })
    expect(itemsPrice(odd, 1)).toBe(33)
    expect(itemsPrice({ ...odd, left: 1, leftAmount: 34 }, 1)).toBe(34)
  })
})
