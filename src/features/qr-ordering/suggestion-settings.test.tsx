// @vitest-environment jsdom
import { InMemoryCache } from "@apollo/client"
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { MENU_MANAGEMENT_QUERY } from "@/features/menu/model"
import {
  ADD_MENU_PAIRING,
  MENU_PAIRINGS,
  REMOVE_MENU_PAIRING,
} from "./operations"
import { SuggestionPairings } from "./suggestion-settings"

afterEach(cleanup)

const item = (id: string, name: string, categoryId: string) => ({
  __typename: "MenuItem",
  id,
  categoryId,
  name,
  description: null,
  price: 1500,
  preparationTimeMinutes: null,
  active: true,
  available: true,
  imageUrl: null,
  shared: false,
  sharedPrice: null,
  ownPrice: false,
  hiddenHere: false,
  modifierGroups: [],
})
const category = (id: string, name: string) => ({
  __typename: "MenuCategory",
  id,
  name,
  sortOrder: 0,
  color: null,
  off: false,
  offUntil: null,
})
const pairing = {
  __typename: "MenuPairing",
  id: "p1",
  itemId: "burger",
  categoryId: null,
  name: "Burger",
  suggestedItemId: null,
  suggestedCategoryId: "drinks",
  suggestedName: "Drinks",
}

function show(saved: (typeof pairing)[]) {
  render(
    <MockedProvider
      cache={new InMemoryCache()}
      mocks={[
        {
          request: { query: MENU_PAIRINGS },
          result: { data: { menuPairings: saved } },
        },
        {
          request: { query: MENU_MANAGEMENT_QUERY },
          result: {
            data: {
              menuCategories: [
                category("mains", "Mains"),
                category("drinks", "Drinks"),
                category("empty", "Desserts"),
              ],
              menuItems: [
                item("burger", "Burger", "mains"),
                item("cola", "Cola", "drinks"),
              ],
              modifierGroups: [],
            },
          },
        },
        {
          request: {
            query: ADD_MENU_PAIRING,
            variables: {
              input: { itemId: "burger", suggestedCategoryId: "drinks" },
            },
          },
          result: { data: { addMenuPairing: [pairing] } },
        },
        {
          request: { query: REMOVE_MENU_PAIRING, variables: { id: "p1" } },
          result: { data: { removeMenuPairing: [] } },
        },
      ]}
    >
      <SuggestionPairings />
    </MockedProvider>
  )
}

async function pick(label: string, typed: string) {
  const input = await screen.findByRole("combobox", { name: label })
  fireEvent.focus(input)
  fireEvent.keyDown(input, { key: "ArrowDown" })
  fireEvent.change(input, { target: { value: typed } })
  fireEvent.click(
    await screen.findByRole("option", { name: new RegExp(typed) })
  )
}

it("pairs an item with a category and lists it", async () => {
  show([])
  await pick("When someone orders", "Burger")
  await pick("Offer", "Drinks")
  fireEvent.click(screen.getByRole("button", { name: "Add" }))
  expect(await screen.findByText("Any Drinks")).toBeTruthy()
})

it("removes a pairing", async () => {
  show([pairing])
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Stop offering Drinks with Burger",
    })
  )
  await waitFor(() => expect(screen.queryByText("Any Drinks")).toBeNull())
})
