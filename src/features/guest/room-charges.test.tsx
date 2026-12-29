// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { CANCEL_ROOM_CHARGE, START_WALK_IN_CHECKOUT } from "./operations"
import type { GuestRoomCharge } from "./operations"
import { RoomCharges } from "./room-charges"

afterEach(cleanup)

const charge = (over: Partial<GuestRoomCharge> = {}): GuestRoomCharge => ({
  id: "c1",
  status: "PENDING_STAFF",
  roomNumber: "204",
  total: 9000,
  notes: null,
  refusalReason: null,
  createdAt: "2026-12-28T10:00:00Z",
  items: [
    {
      menuItemId: "club",
      name: "Club",
      quantity: 2,
      modifierOptionIds: ["large"],
      notes: "No mayo",
    },
  ],
  ...over,
})

function show(shown: GuestRoomCharge) {
  const paid = vi.fn()
  const onChanged = vi.fn().mockResolvedValue(undefined)
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: CANCEL_ROOM_CHARGE, variables: { id: "c1" } },
          result: { data: { cancelRoomCharge: true } },
        },
        {
          request: {
            query: START_WALK_IN_CHECKOUT,
            variables: (variables: { input: object }) => {
              paid(variables.input)
              return true
            },
          },
          error: new Error("stop here"),
        },
      ]}
    >
      <RoomCharges
        charges={[shown]}
        slug="hotel"
        token="t"
        currency="GHS"
        onChanged={onChanged}
      />
    </MockedProvider>
  )
  return { paid, onChanged }
}

it("says the kitchen is waiting for staff, and can be cancelled", async () => {
  const { onChanged } = show(charge())
  expect(screen.getByRole("status").textContent).toMatch(
    /kitchen starts once they accept/i
  )
  expect(screen.queryByRole("button", { name: /^pay/i })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Cancel this order" }))
  await vi.waitFor(() => expect(onChanged).toHaveBeenCalled())
})

it.each(["REFUSED", "EXPIRED"] as const)(
  "offers to pay for the same items by phone when it is %s",
  async (status) => {
    const { paid } = show(charge({ status, refusalReason: "Wrong name" }))
    expect(screen.getByRole("status").textContent).toMatch(/Wrong name/)
    fireEvent.click(screen.getByRole("button", { name: /^pay/i }))
    await screen.findByText(/stop here/)
    expect(paid).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "hotel",
        token: "t",
        items: [
          {
            menuItemId: "club",
            quantity: 2,
            modifierOptionIds: ["large"],
            notes: "No mayo",
          },
        ],
      })
    )
  }
)
