// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  ASK_STAFF,
  NO_FILTER,
  allergenLine,
  allergyWarning,
  dietsOn,
  safeToOffer,
  withDiet,
} from "./allergies"
import type { ItemDiet } from "./allergies"
import { DietFilter } from "./diet-filter"
import { ItemSheet } from "./item-sheet"
import { ItemList } from "./menu-cards"
import type { GuestMenuItem } from "./operations"

afterEach(cleanup)

const item = (
  id: string,
  over: Partial<GuestMenuItem> = {}
): GuestMenuItem => ({
  id,
  categoryId: "mains",
  name: id,
  description: null,
  price: 1000,
  preparationTimeMinutes: null,
  available: true,
  imageUrl: null,
  modifierGroups: [],
  ...over,
})
const diet = (
  allergens: string[] | null,
  dietaryTags: string[] = []
): ItemDiet => ({ allergens, dietaryTags })

const items = [item("Waakye"), item("Groundnut soup"), item("Salad")]
const diets = new Map([
  ["Waakye", diet(null)],
  ["Groundnut soup", diet(["PEANUT", "FISH"], ["HALAL"])],
  ["Salad", diet([], ["VEGAN", "HALAL"])],
])
const names = (list: GuestMenuItem[]) => list.map(({ name }) => name)

describe("offering items unasked", () => {
  it("offers only what is checked and free of their allergens", () => {
    const offered = (allergies: string[], notes?: string) =>
      names(safeToOffer(withDiet(items, diets, allergies, NO_FILTER), notes))
    expect(offered(["PEANUT"])).toEqual(["Salad"])
    expect(offered([])).toEqual(["Waakye", "Groundnut soup", "Salad"])
    expect(offered([], "No kiwi please")).toEqual([])
  })
})

describe("allergy warnings", () => {
  it("warns unless the restaurant has checked and found none of theirs", () => {
    expect(allergyWarning(diet(["PEANUT", "MILK"]), ["MILK"])).toEqual({
      text: "Contains dairy",
      contains: true,
    })
    expect(allergyWarning(diet(["PEANUT"]), ["MILK"])).toBeNull()
    expect(allergyWarning(diet([]), ["MILK"])).toBeNull()
    // Not checked, and not loaded (or an older API), are both unknown.
    for (const unknown of [diet(null), undefined])
      expect(allergyWarning(unknown, ["MILK"])).toEqual({
        text: ASK_STAFF,
        contains: false,
      })
    expect(allergyWarning(diet(null), [])).toBeNull()
  })

  it("never words an unchecked item like one with none", () => {
    expect(allergenLine(diet(null))).toBe(ASK_STAFF)
    expect(allergenLine(undefined)).toBe(ASK_STAFF)
    expect(allergenLine(diet([]))).toMatch(/lists no common allergens/)
  })

  it.each([
    { layout: "LIST", cards: false },
    { layout: "LIST", cards: true },
    { layout: "GRID", cards: true },
    { layout: "POSTER", cards: true },
  ] as const)("shows on the menu in every layout %o", (theme) => {
    render(
      <ItemList
        items={withDiet(items, diets, ["PEANUT"], NO_FILTER)}
        theme={theme}
        currency="GHS"
        canOrder
        badgeOf={() => null}
        onOpen={vi.fn()}
        onQuickAdd={() => null}
      />
    )
    expect(screen.getAllByText("Contains peanut")).toHaveLength(1)
    expect(screen.getAllByText(ASK_STAFF)).toHaveLength(1)
  })
})

describe("filtering the menu", () => {
  it("hides only what has their allergen, never what nobody has checked", () => {
    const shown = withDiet(items, diets, ["PEANUT"], {
      diets: [],
      hideAllergens: true,
    })
    expect(names(shown)).toEqual(["Waakye", "Salad"])
    expect(shown[0].allergyWarning?.text).toBe(ASK_STAFF)
  })

  it("keeps only items marked for every diet chosen", () => {
    const by = (...codes: string[]) =>
      names(withDiet(items, diets, [], { diets: codes, hideAllergens: false }))
    expect(by("HALAL")).toEqual(["Groundnut soup", "Salad"])
    expect(by("HALAL", "VEGAN")).toEqual(["Salad"])
    expect(names(withDiet(items, new Map(), [], NO_FILTER))).toHaveLength(3)
  })

  it("offers the diets on this menu, and hiding only to guests with allergies", () => {
    const onChange = vi.fn()
    const choices = dietsOn(diets)
    expect(choices).toEqual(["HALAL", "VEGAN"])
    const { rerender, container } = render(
      <DietFilter
        diets={choices}
        hasAllergies={false}
        filter={NO_FILTER}
        onChange={onChange}
      />
    )
    expect(screen.queryByText("Hide my allergens")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Vegan" }))
    expect(onChange).toHaveBeenCalledWith({
      diets: ["VEGAN"],
      hideAllergens: false,
    })
    rerender(
      <DietFilter
        diets={choices}
        hasAllergies
        filter={{ diets: [], hideAllergens: true }}
        onChange={onChange}
      />
    )
    expect(screen.getByRole("status").textContent).toMatch(/still show/)
    fireEvent.click(screen.getByRole("button", { name: "Show everything" }))
    expect(onChange).toHaveBeenLastCalledWith(NO_FILTER)
    rerender(
      <DietFilter
        diets={[]}
        hasAllergies={false}
        filter={NO_FILTER}
        onChange={onChange}
      />
    )
    expect(container.textContent).toBe("")
  })
})

describe("the item itself", () => {
  const open = (target: GuestMenuItem, allergies: string[], notes?: string) => {
    render(
      <ItemSheet
        item={withDiet([target], diets, allergies, NO_FILTER)[0]}
        currency="GHS"
        canOrder
        allergyNotes={notes}
        onClose={vi.fn()}
        onAdd={vi.fn()}
      />
    )
    return document.body.textContent
  }

  it("says who should ask staff, even without saved allergies", () => {
    expect(open(items[0], [])).toContain(ASK_STAFF)
  })

  it("lists everything it contains, and says which matters to this guest", () => {
    const text = open(items[1], ["PEANUT"])
    expect(text).toContain("Contains peanut, which you told us")
    expect(text).toContain("Contains peanut, fish")
  })

  it("warns that choices can add allergens, and repeats the guest's own note", () => {
    const withChoices = item("Salad", {
      modifierGroups: [
        {
          id: "extras",
          name: "Extras",
          minSelections: 0,
          maxSelections: 1,
          options: [],
        },
      ],
    })
    const text = open(withChoices, [], "kiwi")
    expect(text).toContain("Choices and extras can add others")
    expect(text).toContain("tell staff: “kiwi”")
  })
})
