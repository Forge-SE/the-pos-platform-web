// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { NewCartLine } from "./cart"
import { GUEST_MENU_DIET } from "./allergies"
import type { GuestSession } from "./guest-session"
import {
  addToBasket,
  changeBasket,
  clearStoredBasket,
  toHallCarts,
  useHallBasket,
} from "./hall-basket"
import type { HallBasketPart } from "./hall-basket"
import { HallBasketSheet } from "./hall-basket-sheet"
import {
  CONFIRM_HALL_PAYMENT,
  GUEST_PRICE_HALL_CART,
  START_HALL_CHECKOUT,
} from "./hall-operations"
import type { FoodHall, HallPayment } from "./hall-operations"
import { HallPaidScreen, nextCheck } from "./hall-paid"

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  }
)
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: unknown }) => (
    <a href="/">{children as string}</a>
  ),
}))

const line = (id: string, unitPrice: number): NewCartLine => ({
  menuItemId: id,
  name: `${id} plate`,
  unitPrice,
  imageUrl: null,
  quantity: 1,
  modifiers: [],
  notes: "",
})
const jollof = { slug: "jollof", name: "Jollof Spot" }
const grill = { slug: "grill", name: "Grill House" }
const both = addToBasket(
  addToBasket([], jollof, line("rice", 5000)),
  grill,
  line("tilapia", 4000)
)

beforeEach(() => sessionStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("the basket", () => {
  it("keeps each vendor's items apart, and drops a vendor left with none", () => {
    const more = addToBasket(both, jollof, line("rice", 5000))
    expect(more.map((part) => [part.slug, part.lines[0].quantity])).toEqual([
      ["jollof", 2],
      ["grill", 1],
    ])
    const key = both[1].lines[0].key
    expect(changeBasket(both, "grill", key, 0).map(({ slug }) => slug)).toEqual(
      ["jollof"]
    )
  })

  it("holds 30 different items in all, however many vendors", () => {
    let parts: HallBasketPart[] = []
    for (let index = 0; index < 40; index++)
      parts = addToBasket(
        parts,
        index % 2 ? jollof : grill,
        line(`${index}`, 1)
      )
    expect(parts.reduce((sum, part) => sum + part.lines.length, 0)).toBe(30)
  })
})

const hall = (grillOpen = true): FoodHall => ({
  atMomoPaused: false,
  vendors: [jollof, grill].map((vendor) => ({
    restaurant: {
      ...vendor,
      description: null,
      logoUrl: null,
      coverUrl: null,
    },
    acceptingOrders: vendor === jollof || grillOpen,
    waits: [],
  })),
})
const session = {
  accessToken: "a",
  refreshToken: "r",
  account: {
    id: "g1",
    phone: null,
    contactPhone: null,
    displayName: "Ama",
    allergies: ["PEANUT"],
    dietaryPreferences: [],
    allergyNotes: null,
  },
} as unknown as GuestSession

const priceMock = (total: number) => ({
  request: {
    query: GUEST_PRICE_HALL_CART,
    variables: { slug: "hall", token: "t", carts: toHallCarts(both) },
  },
  result: {
    data: {
      guestPriceHallCart: {
        parts: [
          { restaurant: { slug: "jollof" }, cart: { total: total - 4000 } },
          { restaurant: { slug: "grill" }, cart: { total: 4000 } },
        ],
        total,
      },
    },
  },
  maxUsageCount: 5,
})
const dietMock = (slug: string, id: string, allergens: string[]) => ({
  request: { query: GUEST_MENU_DIET, variables: { slug } },
  result: {
    data: { guestMenu: { items: [{ id, allergens, dietaryTags: [] }] } },
  },
})

function Sheet({ open = true }: { open?: boolean }) {
  const basket = useHallBasket("hall")
  return (
    <HallBasketSheet
      open
      onOpenChange={vi.fn()}
      slug="hall"
      token="t"
      hallName="Osu Food Hall"
      hall={hall(open)}
      currency="GHS"
      basket={basket}
      session={session}
      onRequireSignIn={vi.fn()}
      onEditProfile={vi.fn()}
      onRefused={vi.fn()}
    />
  )
}
function showSheet(mocks: object[], open = true) {
  sessionStorage.setItem("ovaal.guest.hall-basket.hall", JSON.stringify(both))
  render(
    <MockedProvider
      mocks={
        [
          dietMock("jollof", "rice", ["PEANUT"]),
          dietMock("grill", "tilapia", []),
          ...mocks,
        ] as never
      }
    >
      <Sheet open={open} />
    </MockedProvider>
  )
}

describe("paying for the basket", () => {
  it("sends every vendor's items in one payment, at the price the API gave", async () => {
    const sent = vi.fn()
    showSheet([
      priceMock(9500),
      {
        request: { query: START_HALL_CHECKOUT, variables: () => true },
        result: ({ input }: { input: object }) => {
          sent(input)
          return { errors: [{ message: "Prices have changed." }] }
        },
      },
    ])
    fireEvent.change(await screen.findByLabelText("Note for Grill House"), {
      target: { value: "No pepper" },
    })
    // Not our own estimate of GHS 90.
    const slider = await screen.findByRole("button", { name: /95\.00/ })
    expect(screen.getByText(/Contains.*peanut/i)).toBeTruthy()
    fireEvent.keyDown(slider, { key: "Enter" })
    await waitFor(() => expect(sent).toHaveBeenCalledOnce())
    expect(sent.mock.calls[0][0]).toMatchObject({
      slug: "hall",
      token: "t",
      expectedTotal: 9500,
      carts: [
        { vendorSlug: "jollof", items: [{ menuItemId: "rice" }], notes: null },
        {
          vendorSlug: "grill",
          items: [{ menuItemId: "tilapia" }],
          notes: "No pepper",
        },
      ],
    })
    expect(await screen.findByText("Prices have changed.")).toBeTruthy()
  })

  it("won't charge while a vendor in the basket is closed", async () => {
    showSheet([priceMock(9000)], false)
    const button = await screen.findByRole("button", {
      name: "Remove what isn't available to continue",
    })
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByText(/Slide to pay/)).toBeNull()
  })
})

const order = {
  id: "o1",
  ticketNumber: "0042",
  status: "PREPARING",
  channel: "qr_walk_in",
  subtotal: 5000,
  taxAmount: 0,
  tip: 0,
  total: 5000,
  declaredPaymentMethod: "PAYSTACK",
  declaredCashTendered: null,
  changeDue: null,
  paid: true,
  createdAt: "2026-12-30T12:00:00Z",
  items: [],
  parts: [],
} as const
const payment = {
  id: "p1",
  status: "PAID",
  amount: 9000,
  currency: "GHS",
  reference: "hall-1",
  createdAt: "2026-12-30T12:00:00Z",
  parts: [
    {
      id: "a",
      vendor: "Grill House",
      status: "REFUND_DUE",
      amount: 4000,
      order: null,
    },
    { id: "b", vendor: "Jollof Spot", status: "PLACED", amount: 5000, order },
  ],
} as unknown as HallPayment

describe("after paying", () => {
  it("shows each vendor's order, says which is refunded, and empties the basket", async () => {
    sessionStorage.setItem("ovaal.guest.hall-basket.hall", JSON.stringify(both))
    render(
      <MockedProvider
        mocks={[
          {
            request: {
              query: CONFIRM_HALL_PAYMENT,
              variables: { reference: "hall-1" },
            },
            result: { data: { confirmHallPayment: payment } },
          },
        ]}
      >
        <HallPaidScreen slug="hall" reference="hall-1" />
      </MockedProvider>
    )
    expect(await screen.findByText("#0042")).toBeTruthy()
    expect(
      screen.getByText(/Grill House couldn't take this order.*40\.00/)
    ).toBeTruthy()
    expect(sessionStorage.getItem("ovaal.guest.hall-basket.hall")).toBeNull()
    clearStoredBasket("hall")
  })

  it("follows the orders until every one is finished", () => {
    expect(nextCheck(null, 0)).toBe(0)
    expect(nextCheck(payment, 1)).toBe(10_000)
    const done = {
      ...payment,
      parts: payment.parts.map((part) => ({
        ...part,
        order: part.order && { ...part.order, status: "COMPLETED" as const },
      })),
    }
    expect(nextCheck(done, 1)).toBeNull()
    expect(nextCheck({ ...payment, status: "FAILED" }, 1)).toBeNull()
    expect(nextCheck(null, 80)).toBeNull()
  })
})
