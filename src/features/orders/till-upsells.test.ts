import { expect, it } from "vitest"

import { favouritesFirst, offersFor } from "./till-upsells"
import type { TillPairing } from "./till-upsells"

const item = (id: string, categoryId: string) => ({ id, categoryId })
const burger = item("burger", "mains")
const pizza = item("pizza", "mains")
const fries = item("fries", "sides")
const [beer, cola, water] = ["beer", "cola", "water"].map((id) =>
  item(id, "drinks")
)
const menu = [burger, pizza, fries, beer, cola, water]
const none = {
  itemId: null,
  categoryId: null,
  suggestedItemId: null,
  suggestedCategoryId: null,
}
const pairings: TillPairing[] = [
  { ...none, itemId: "burger", suggestedItemId: "fries" },
  { ...none, categoryId: "mains", suggestedCategoryId: "drinks" },
]
const offers = (bag: typeof menu, favourites: string[] = [], sellable = menu) =>
  offersFor(bag, pairings, sellable, favourites).map(({ id }) => id)

it("offers up to three items, leading with the staff member's favourites", () => {
  expect(offers([])).toEqual([])
  expect(offers([burger])).toEqual(["fries", "beer", "cola"])
  expect(offers([pizza], ["water"])).toEqual(["water", "beer", "cola"])
})

it("leaves out what is in the bag, sold out, or a kind they already have", () => {
  expect(offers([burger, fries])).toEqual(["beer", "cola", "water"])
  expect(offers([burger, cola])).toEqual(["fries"])
  expect(offers([burger], [], [burger, cola])).toEqual(["cola"])
})

it("keeps the menu's order among favourites and the rest", () => {
  expect(favouritesFirst(menu, ["cola", "fries"]).map(({ id }) => id)).toEqual([
    "fries",
    "cola",
    "burger",
    "pizza",
    "beer",
    "water",
  ])
})
