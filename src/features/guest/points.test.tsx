// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Cart } from "./cart"
import { CartSheet } from "./cart-sheet"
import {
  GUEST_AUTH_OPTIONS,
  GUEST_PRICE_CART,
  PLACE_TABLE_ORDER,
} from "./operations"
import type { GuestMenuItem, GuestVenue } from "./operations"
import { GUEST_PRICE_REWARD, isOnOffer, rewardInUse } from "./points"
import type { GuestLoyalty } from "./points"
import { PointsCard, PointsSheet } from "./points-sheet"

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    disconnect() {}
  }
)
afterEach(cleanup)

const beer = {
  id: "free-beer",
  name: "Free beer",
  points: 40,
  amountOff: null,
  menuItemId: "beer",
  itemName: "Beer",
  available: true,
}
const tenOff = {
  ...beer,
  id: "ten-off",
  name: "GHS 10 off",
  points: 60,
  amountOff: 1000,
  menuItemId: null,
  itemName: null,
}
const loyalty: GuestLoyalty = {
  spendPerPoint: 100,
  phoneConfirmed: true,
  joined: true,
  points: 50,
  rewards: [beer, tenOff],
}
const stranger = { ...loyalty, phoneConfirmed: false, joined: false, points: 0 }
const beerItem = { id: "beer", available: true } as GuestMenuItem
const line = (menuItemId: string, unitPrice: number) => ({
  key: menuItemId,
  menuItemId,
  name: menuItemId,
  quantity: 1,
  unitPrice,
  imageUrl: null,
  modifiers: [],
  notes: "",
})

describe("choosing a reward", () => {
  const lines = [line("beer", 2000)]
  it("needs the points, and the free item in the cart", () => {
    expect(rewardInUse(loyalty, "free-beer", lines)).toBe(beer)
    expect(rewardInUse(loyalty, "free-beer", [line("rice", 5000)])).toBeNull()
    expect(rewardInUse(loyalty, "ten-off", lines)).toBeNull()
    expect(rewardInUse(stranger, "free-beer", lines)).toBeNull()
    expect(rewardInUse(null, "free-beer", lines)).toBeNull()
  })

  it("isn't offered while its item is sold out or off", () => {
    expect(isOnOffer(beer, [beerItem])).toBe(true)
    expect(isOnOffer(beer, [{ ...beerItem, available: false }])).toBe(false)
    expect(isOnOffer(beer, [{ ...beerItem, categoryOff: true }])).toBe(false)
    expect(isOnOffer({ ...tenOff, available: false }, [])).toBe(false)
  })
})

describe("points on the menu", () => {
  const card = (value: GuestLoyalty) =>
    render(<PointsCard loyalty={value} currency="GHS" onOpen={vi.fn()} />)

  it("says what can be claimed, or how far off it is", () => {
    card(loyalty)
    expect(screen.getByText("You can claim: Free beer")).toBeTruthy()
    cleanup()
    card({ ...loyalty, points: 30 })
    expect(screen.getByText("10 more for: Free beer")).toBeTruthy()
    cleanup()
    card(stranger)
    expect(
      screen.getByText("1 point for every GHS 1.00 you spend.")
    ).toBeTruthy()
  })

  const sheet = (value: GuestLoyalty, phoneSignIn: boolean) => {
    const calls = { join: vi.fn(), confirm: vi.fn(), use: vi.fn() }
    render(
      <MockedProvider
        mocks={[
          {
            request: { query: GUEST_AUTH_OPTIONS },
            result: { data: { guestAuthOptions: { phoneSignIn } } },
          },
        ]}
      >
        <PointsSheet
          open
          onOpenChange={vi.fn()}
          loyalty={value}
          restaurantName="Mama's Kitchen"
          currency="GHS"
          menuItems={[beerItem]}
          inUseId={null}
          onJoin={calls.join}
          onConfirmPhone={calls.confirm}
          onUse={calls.use}
          onRemove={vi.fn()}
        />
      </MockedProvider>
    )
    return calls
  }

  it("confirms a new guest's number before joining", async () => {
    const calls = sheet(stranger, true)
    fireEvent.click(
      await screen.findByRole("button", { name: "Join with my phone number" })
    )
    expect(calls.confirm).toHaveBeenCalled()
    expect(calls.join).not.toHaveBeenCalled()
  })

  it("sends them to staff where numbers can't be confirmed", async () => {
    sheet(stranger, false)
    expect(await screen.findByText(/give staff your phone number/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /join/i })).toBeNull()
  })

  it("lets a member use what they have the points for", () => {
    const calls = sheet(loyalty, true)
    fireEvent.click(screen.getByRole("button", { name: "Use Free beer" }))
    expect(calls.use).toHaveBeenCalledWith(beer)
    expect(screen.queryByRole("button", { name: "Use GHS 10 off" })).toBeNull()
    expect(screen.getByText("10 to go")).toBeTruthy()
  })
})

describe("a reward in the cart", () => {
  const venue = {
    restaurant: { name: "Mama's Kitchen", slug: "mamas", currency: "GHS" },
    point: { kind: "TABLE", label: "Table 4" },
    acceptingOrders: true,
    tipPercents: [],
    atMomoPaused: false,
  } as unknown as GuestVenue

  const show = (
    lines: ReturnType<typeof line>[],
    total: number,
    over: Partial<Parameters<typeof CartSheet>[0]> = {}
  ) => {
    const sent = vi.fn()
    const cart = {
      lines,
      count: lines.length,
      estimate: lines.reduce((sum, { unitPrice }) => sum + unitPrice, 0),
      clear: vi.fn(),
    } as unknown as Cart
    const priced = {
      lines: [],
      subtotal: cart.estimate,
      taxAmount: 0,
      total,
    }
    render(
      <MockedProvider
        mocks={[
          {
            request: { query: GUEST_PRICE_CART, variables: () => true },
            result: { data: { guestPriceCart: priced } },
          },
          {
            request: { query: GUEST_PRICE_REWARD, variables: () => true },
            result: {
              data: {
                guestPriceCart: {
                  ...priced,
                  rewardDiscount: cart.estimate - total,
                },
              },
            },
          },
          {
            request: {
              query: PLACE_TABLE_ORDER,
              variables: ({ input }: { input: { rewardId?: string } }) => {
                sent(input.rewardId)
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
          session={{
            accessToken: "a",
            refreshToken: "r",
            account: {
              id: "g1",
              phone: "0241234567",
              contactPhone: null,
              phoneVerified: true,
              displayName: "Ama",
              allergies: [],
              dietaryPreferences: [],
              allergyNotes: null,
              profileTermsAcceptedAt: null,
            },
          }}
          diningType="DINE_IN"
          onDiningTypeChange={vi.fn()}
          onRequireSignIn={vi.fn()}
          onEditProfile={vi.fn()}
          onPlaced={vi.fn()}
          menuItems={[beerItem]}
          loyalty={loyalty}
          onUseReward={vi.fn()}
          onRemoveReward={vi.fn()}
          onOpenPoints={vi.fn()}
          {...over}
        />
      </MockedProvider>
    )
    return sent
  }
  const send = async () => {
    fireEvent.click(screen.getByRole("button", { name: /send to kitchen/i }))
    await screen.findByText(/stop here/)
  }

  it("shows what it takes off, and sends it with the order", async () => {
    const sent = show([line("rice", 5000), line("beer", 2000)], 5000, {
      rewardId: "free-beer",
    })
    expect(await screen.findByText("−GHS 20.00")).toBeTruthy()
    expect(
      screen.getByText("You'll earn 50 points once this is paid.")
    ).toBeTruthy()
    await send()
    expect(sent).toHaveBeenCalledWith("free-beer")
  })

  it("sends none once the free item is out of the cart", async () => {
    const sent = show([line("rice", 5000)], 5000, { rewardId: "free-beer" })
    await send()
    expect(sent).toHaveBeenCalledWith(undefined)
  })

  it("asks for something to pay when paying comes first", async () => {
    show([line("beer", 2000)], 0, {
      rewardId: "free-beer",
      venue: {
        ...venue,
        point: { kind: "WALK_IN", label: "Counter" },
      },
    })
    expect(await screen.findByText(/covers the whole order/)).toBeTruthy()
  })

  it("shows nothing where the restaurant has no points", () => {
    show([line("rice", 5000)], 5000, { loyalty: null })
    expect(screen.queryByText(/points/i)).toBeNull()
  })
})
