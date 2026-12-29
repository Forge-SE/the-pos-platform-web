import { expect, it } from "vitest"

import { translator } from "./guest-language"
import { unavailableLabel } from "./menu-cards"
import type { GuestMenu, GuestMenuItem } from "./operations"
import { pauseNotice, withPauses } from "./pauses"

const item = (id: string, available = true): GuestMenuItem => ({
  id,
  categoryId: "all",
  name: id,
  description: null,
  price: 1000,
  preparationTimeMinutes: null,
  available,
  imageUrl: null,
  modifierGroups: [],
})
const menu: GuestMenu = {
  categories: [],
  items: [item("jollof"), item("banku", false), item("club")],
}

it("marks a paused station's items, and only those, as paused and not sold out", () => {
  const { items } = withPauses(menu, [
    { name: "Food", itemIds: ["jollof", "banku"] },
  ])
  expect(items.map((each) => each.available)).toEqual([false, false, true])
  expect(items.slice(0, 2).map(unavailableLabel)).toEqual([
    "Paused for now",
    "Sold out",
  ])
  expect(withPauses(menu, [])).toBe(menu)
})

it("says what is paused, and that the rest can still be ordered", () => {
  expect(pauseNotice([])).toBeNull()
  expect(pauseNotice([{ name: "Food", itemIds: [] }])).toMatch(
    /Paused for now: Food\. You can still order/
  )
  expect(pauseNotice([{ name: null, itemIds: [] }])).toMatch(/order with staff/)
  expect(
    pauseNotice(
      [{ name: "Food", itemIds: [] }],
      translator("fr"),
      () => "Plats"
    )
  ).toMatch(/^En pause\s: Plats\./)
})
