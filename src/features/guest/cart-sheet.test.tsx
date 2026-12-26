// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Cart } from "./cart"
import { CartSheet } from "./cart-sheet"
import type { GuestSession } from "./guest-session"
import { GUEST_PRICE_CART, PLACE_TABLE_ORDER } from "./operations"
import type { GuestVenue } from "./operations"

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
  tipPercents: [],
  atMomoPaused: false,
}
const cart = {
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

function show(account: Partial<GuestSession["account"]>) {
  const placed = vi.fn()
  const session: GuestSession = {
    accessToken: "a",
    refreshToken: "r",
    account: {
      id: "g1",
      phone: null,
      contactPhone: null,
      phoneVerified: false,
      displayName: "Ama",
      allergies: [],
      dietaryPreferences: [],
      allergyNotes: null,
      profileTermsAcceptedAt: null,
      ...account,
    },
  }
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: GUEST_PRICE_CART, variables: () => true },
          error: new Error("offline"),
        },
        {
          request: {
            query: PLACE_TABLE_ORDER,
            variables: (variables: {
              input: { shareContactWithRestaurant?: boolean }
            }) => {
              placed(variables.input.shareContactWithRestaurant)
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
        cart={cart}
        venue={venue}
        slug="mamas"
        token="t"
        session={session}
        diningType="DINE_IN"
        onDiningTypeChange={vi.fn()}
        onRequireSignIn={vi.fn()}
        onEditProfile={vi.fn()}
        onPlaced={vi.fn()}
      />
    </MockedProvider>
  )
  return placed
}
const send = () =>
  fireEvent.click(screen.getByRole("button", { name: /send to kitchen/i }))

afterEach(cleanup)

describe("texts when an order is ready", () => {
  it("asks for the text when the guest typed a number for it", async () => {
    const placed = show({ contactPhone: "0241234567" })
    expect(
      screen.getByRole("checkbox", { name: /text 0241234567 when/i })
    ).toHaveProperty("checked", true)
    send()
    await waitFor(() => expect(placed).toHaveBeenCalledWith(true))
  })

  it("lets the guest say no for this order", async () => {
    const placed = show({ contactPhone: "0241234567" })
    fireEvent.click(screen.getByRole("checkbox"))
    send()
    await waitFor(() => expect(placed).toHaveBeenCalledWith(false))
  })

  it("does not assume it for a number used only to sign in", async () => {
    const placed = show({ phone: "0241234567", phoneVerified: true })
    expect(screen.getByRole("checkbox")).toHaveProperty("checked", false)
    send()
    await waitFor(() => expect(placed).toHaveBeenCalledWith(false))
  })

  it("asks nothing, and shares nothing, without a number", async () => {
    const placed = show({})
    expect(screen.queryByRole("checkbox")).toBeNull()
    send()
    await waitFor(() => expect(placed).toHaveBeenCalledWith(false))
  })
})
