// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { CartSuggestions } from "./cart-suggestions"
import { toCartInput } from "./cart"
import type { CartLine } from "./cart"
import { GUEST_SUGGESTIONS } from "./operations"
import type { GuestMenuItem } from "./operations"

afterEach(cleanup)

const dish = (
  id: string,
  extra: Partial<GuestMenuItem> = {}
): GuestMenuItem => ({
  id,
  categoryId: "c",
  name: id,
  description: null,
  price: 1500,
  preparationTimeMinutes: null,
  available: true,
  imageUrl: null,
  modifierGroups: [],
  ...extra,
})
const line = (menuItemId: string): CartLine => ({
  key: menuItemId,
  menuItemId,
  name: menuItemId,
  unitPrice: 1500,
  imageUrl: null,
  quantity: 1,
  modifiers: [],
  notes: "",
})

function show(ids: string[] | Error, menuItems: GuestMenuItem[]) {
  const add = vi.fn()
  const onChoose = vi.fn()
  render(
    <MockedProvider
      mocks={[
        {
          request: {
            query: GUEST_SUGGESTIONS,
            variables: { slug: "grill", menuItemIds: ["Burger"] },
          },
          ...(ids instanceof Error
            ? { error: ids }
            : { result: { data: { guestSuggestions: ids } } }),
        },
      ]}
    >
      <CartSuggestions
        slug="grill"
        cart={{ lines: [line("Burger")], add, full: false }}
        menuItems={menuItems}
        currency="GHS"
        onChoose={onChoose}
      />
    </MockedProvider>
  )
  return { add, onChoose }
}

it("adds an offered item in one tap and remembers it was offered", async () => {
  const { add } = show(["Fries"], [dish("Burger"), dish("Fries")])
  fireEvent.click(await screen.findByRole("button", { name: "Add Fries" }))
  expect(add).toHaveBeenCalledWith(
    expect.objectContaining({
      menuItemId: "Fries",
      quantity: 1,
      suggested: true,
    })
  )
})

it("opens an item that needs a choice first", async () => {
  const steak = dish("Steak", {
    modifierGroups: [
      {
        id: "g",
        name: "Cooked",
        minSelections: 1,
        maxSelections: 1,
        options: [],
      },
    ],
  })
  const { add, onChoose } = show(["Steak"], [steak])
  fireEvent.click(
    await screen.findByRole("button", { name: "Add Steak, choose options" })
  )
  expect(onChoose).toHaveBeenCalledWith(steak)
  expect(add).not.toHaveBeenCalled()
})

it("leaves out what has sold out, gone or is already in the cart", async () => {
  show(
    ["Burger", "Gone", "Cola", "Fries"],
    [dish("Burger"), dish("Cola", { available: false }), dish("Fries")]
  )
  await screen.findByRole("button", { name: "Add Fries" })
  expect(screen.getAllByRole("button")).toHaveLength(1)
})

it("shows nothing if suggestions fail", async () => {
  show(new Error("offline"), [dish("Fries")])
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.queryByText(/goes well/i)).toBeNull()
})

it("tells the API only about lines that were offered", () => {
  const [plain, offered] = toCartInput([
    line("Burger"),
    { ...line("Fries"), suggested: true },
  ])
  expect(plain).not.toHaveProperty("suggested")
  expect(offered.suggested).toBe(true)
})
