// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Cart } from "./cart"
import { CartSheet } from "./cart-sheet"
import type { GuestSession } from "./guest-session"
import {
  GUEST_PRICE_CART,
  PLACE_TABLE_ORDER,
  REQUEST_ROOM_CHARGE,
} from "./operations"
import type { GuestVenue } from "./operations"

// jsdom has none, and slide to pay measures itself.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  }
)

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

const offers = vi.fn()

function show(
  account: Partial<GuestSession["account"]>,
  over: Partial<Parameters<typeof CartSheet>[0]> = {}
) {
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
              input: {
                shareContactWithRestaurant?: boolean
                marketingConsent?: boolean
              }
            }) => {
              placed(variables.input.shareContactWithRestaurant)
              offers(variables.input.marketingConsent)
              return true
            },
          },
          error: new Error("stop here"),
        },
        {
          request: {
            query: REQUEST_ROOM_CHARGE,
            variables: (variables: { input: object }) => {
              placed(variables.input)
              return true
            },
          },
          result: {
            data: {
              requestRoomCharge: {
                id: "c1",
                status: "PENDING_STAFF",
                roomNumber: "204",
                total: 4500,
                notes: null,
                refusalReason: null,
                createdAt: "2026-12-28T10:00:00Z",
                items: [],
              },
            },
          },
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
        {...over}
      />
    </MockedProvider>
  )
  return placed
}
/** Waits for the answer too: one that arrives after the test ends would throw. */
async function send() {
  fireEvent.click(screen.getByRole("button", { name: /send to kitchen/i }))
  await screen.findByText(/stop here/)
}

afterEach(() => {
  cleanup()
  offers.mockReset()
})

describe("texts when an order is ready", () => {
  it("asks for the text when the guest typed a number for it", async () => {
    const placed = show({ contactPhone: "0241234567" })
    expect(
      screen.getByRole("checkbox", { name: /text 0241234567 when/i })
    ).toHaveProperty("checked", true)
    await send()
    expect(placed).toHaveBeenCalledWith(true)
  })

  it("lets the guest say no for this order", async () => {
    const placed = show({ contactPhone: "0241234567" })
    fireEvent.click(screen.getByRole("checkbox", { name: /text 024/i }))
    await send()
    expect(placed).toHaveBeenCalledWith(false)
  })

  it("does not assume it for a number used only to sign in", async () => {
    const placed = show({ phone: "0241234567", phoneVerified: true })
    expect(screen.getByRole("checkbox", { name: /text 024/i })).toHaveProperty(
      "checked",
      false
    )
    await send()
    expect(placed).toHaveBeenCalledWith(false)
  })

  it("asks nothing, and shares nothing, without a number", async () => {
    const placed = show({})
    expect(screen.queryByRole("checkbox")).toBeNull()
    await send()
    expect(placed).toHaveBeenCalledWith(false)
  })
})

describe("offers from the restaurant", () => {
  const box = () =>
    screen.getByRole("checkbox", { name: /send me offers from/i })

  it("starts unticked, and sends nothing unless ticked", async () => {
    show({ contactPhone: "0241234567" })
    expect(box()).toHaveProperty("checked", false)
    await send()
    expect(offers).toHaveBeenCalledWith(undefined)
  })

  it("is separate from the order text", async () => {
    const placed = show({ phone: "0241234567", phoneVerified: true })
    fireEvent.click(box())
    await send()
    expect(offers).toHaveBeenCalledWith(true)
    expect(placed).toHaveBeenCalledWith(false)
  })
})

describe("ordering to a hotel room", () => {
  const room: GuestVenue = {
    ...venue,
    point: { kind: "ROOM", label: "Room 204" },
  }

  it("pays up front, and offers no room charge unless the hotel allows it", () => {
    show({}, { venue: room })
    expect(screen.getByText(/pay by card or mobile money/i)).toBeTruthy()
    expect(screen.getByRole("button", { name: /slide to pay/i })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Charge to room" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Takeaway" })).toBeNull()
  })

  it("asks for the name and room before asking staff to charge it", async () => {
    const onRoomCharge = vi.fn()
    const asked = show(
      {},
      { venue: room, roomChargeAllowed: true, onRoomCharge }
    )
    fireEvent.click(screen.getByRole("button", { name: "Charge to room" }))
    const charge = screen.getByRole("button", { name: /to my room/i })
    expect(charge).toHaveProperty("disabled", true)
    fireEvent.change(screen.getByLabelText("Name on the booking"), {
      target: { value: "Ama Mensah" },
    })
    fireEvent.change(screen.getByLabelText("Room number"), {
      target: { value: " 204 " },
    })
    fireEvent.click(charge)
    await vi.waitFor(() => expect(onRoomCharge).toHaveBeenCalled())
    expect(asked).toHaveBeenCalledWith(
      expect.objectContaining({ guestName: "Ama Mensah", roomNumber: "204" })
    )
    expect(cart.clear).toHaveBeenCalled()
  })
})
