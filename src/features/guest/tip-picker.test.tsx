// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import type { Cart } from "./cart"
import { CartSheet } from "./cart-sheet"
import type { GuestSession } from "./guest-session"
import {
  GUEST_PRICE_CART,
  MY_SERVICE_REQUESTS,
  MY_TABLE_BILL,
  PAY_TABLE_BILL,
  START_WALK_IN_CHECKOUT,
} from "./operations"
import type { GuestVenue } from "./operations"
import { TabSheet } from "./tab-sheet"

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
  tipPercents: [5, 10, 15],
  atMomoPaused: false,
}

/** Shows a table that owes GHS 45 and reports the tip each payment asks for. */
async function showTab(overrides: Partial<GuestVenue> = {}) {
  const paid = vi.fn()
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: MY_TABLE_BILL, variables: () => true },
          maxUsageCount: Infinity,
          result: {
            data: {
              myTableBill: {
                __typename: "GuestBill",
                orders: [],
                items: [],
                total: 4500,
                paid: 0,
                remaining: 4500,
                beingPaid: 0,
                splitPeople: null,
                splitPaid: 0,
                payers: [],
                paidWithStaff: 0,
              },
            },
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
            variables: ({ tip }: { tip?: number | null }) => {
              paid(tip)
              return true
            },
          },
          error: new Error("stop here"),
        },
      ]}
    >
      <TabSheet
        open
        onOpenChange={vi.fn()}
        venue={{ ...venue, ...overrides }}
        slug="mamas"
        token="t"
      />
    </MockedProvider>
  )
  await screen.findByRole("button", { name: /slide to pay/i })
  return paid
}
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }))
const slider = (name: string) => screen.getByRole("button", { name })
const pay = (name: string) => fireEvent.keyDown(slider(name), { key: "Enter" })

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

describe("tips when paying by phone", () => {
  it("chooses nothing for the guest", async () => {
    const paid = await showTab()
    expect(
      within(screen.getByRole("group", { name: "Add a tip?" })).queryByRole(
        "button",
        { pressed: true }
      )
    ).toBeNull()
    pay("Slide to pay GHS 45.00")
    await waitFor(() => expect(paid).toHaveBeenCalledWith(null))
  })

  it("adds the chosen share to what is paid", async () => {
    const paid = await showTab()
    press("10%")
    pay("Slide to pay GHS 49.50")
    await waitFor(() => expect(paid).toHaveBeenCalledWith(450))
  })

  it("can be taken off again", async () => {
    const paid = await showTab()
    press("15%")
    press("No tip")
    pay("Slide to pay GHS 45.00")
    await waitFor(() => expect(paid).toHaveBeenCalledWith(null))
  })

  it("takes a typed amount, but never more than the bill", async () => {
    const paid = await showTab()
    press("Other")
    const box = screen.getByLabelText("Tip in GHS")
    fireEvent.change(box, { target: { value: "500" } })
    expect(screen.getByRole("alert").textContent).toMatch(/more than the bill/)
    expect(slider("Slide to pay GHS 545.00")).toHaveProperty("disabled", true)
    fireEvent.change(box, { target: { value: "2.50" } })
    pay("Slide to pay GHS 47.50")
    await waitFor(() => expect(paid).toHaveBeenCalledWith(250))
  })

  it("isn't asked for when the restaurant hasn't turned it on", async () => {
    await showTab({ tipPercents: [] })
    expect(screen.queryByText("Add a tip?")).toBeNull()
  })

  it("is part of a walk-in order", async () => {
    const paid = vi.fn()
    render(
      <MockedProvider
        mocks={[
          {
            request: { query: GUEST_PRICE_CART, variables: () => true },
            error: new Error("offline"),
          },
          {
            request: {
              query: START_WALK_IN_CHECKOUT,
              variables: ({ input }: { input: { tip?: number | null } }) => {
                paid(input.tip)
                return true
              },
            },
            error: new Error("stop here"),
          },
        ]}
      >
        <CartSheet
          open
          onOpenChange={vi.fn()}
          cart={
            {
              lines: [
                {
                  key: "jollof",
                  menuItemId: "jollof",
                  name: "Jollof Rice",
                  quantity: 1,
                  unitPrice: 4500,
                  modifiers: [],
                  notes: "",
                },
              ],
              count: 1,
              estimate: 4500,
              clear: vi.fn(),
            } as unknown as Cart
          }
          venue={{ ...venue, point: { kind: "WALK_IN", label: "Counter" } }}
          slug="mamas"
          token="t"
          session={
            {
              accessToken: "a",
              refreshToken: "r",
              account: {
                id: "g1",
                phone: null,
                contactPhone: null,
                displayName: "Ama",
                allergies: [],
                dietaryPreferences: [],
              },
            } as unknown as GuestSession
          }
          diningType="DINE_IN"
          onDiningTypeChange={vi.fn()}
          onRequireSignIn={vi.fn()}
          onEditProfile={vi.fn()}
          onPlaced={vi.fn()}
        />
      </MockedProvider>
    )
    press("5%")
    pay("Slide to pay GHS 47.25")
    await waitFor(() => expect(paid).toHaveBeenCalledWith(225))
    // An answer that arrives after the last test ends would throw.
    await screen.findByText(/stop here/)
  })
})
