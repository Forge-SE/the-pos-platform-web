import { describe, expect, it } from "vitest"

import {
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
  addLine,
  estimateTotal,
  itemCount,
  setQuantity,
  toCartInput,
} from "@/features/guest/cart"
import type { NewCartLine } from "@/features/guest/cart"
import { parseCashAmount, suggestedNotes } from "@/features/guest/money"

const jollof: NewCartLine = {
  menuItemId: "item-1",
  name: "Jollof",
  unitPrice: 4500,
  imageUrl: null,
  quantity: 1,
  modifiers: [{ id: "opt-chicken", name: "Chicken", priceDelta: 1500 }],
  notes: "",
}

describe("guest cart", () => {
  it("merges the same item with the same options into one line", () => {
    const lines = addLine(addLine([], jollof), { ...jollof, quantity: 2 })
    expect(lines).toHaveLength(1)
    expect(lines[0].quantity).toBe(3)
    expect(itemCount(lines)).toBe(3)
  })

  it("keeps different options or notes on separate lines", () => {
    let lines = addLine([], jollof)
    lines = addLine(lines, { ...jollof, modifiers: [] })
    lines = addLine(lines, { ...jollof, notes: "No pepper" })
    expect(lines).toHaveLength(3)
  })

  it("prices options into the estimate", () => {
    const lines = addLine([], { ...jollof, quantity: 2 })
    expect(estimateTotal(lines)).toBe(2 * (4500 + 1500))
  })

  it("respects the API's quantity and line limits", () => {
    let lines = addLine([], { ...jollof, quantity: 50 })
    expect(lines[0].quantity).toBe(MAX_LINE_QUANTITY)
    lines = setQuantity(lines, lines[0].key, 99)
    expect(lines[0].quantity).toBe(MAX_LINE_QUANTITY)
    expect(setQuantity(lines, lines[0].key, 0)).toEqual([])

    let many = [] as ReturnType<typeof addLine>
    for (let i = 0; i < MAX_CART_LINES + 5; i++)
      many = addLine(many, { ...jollof, menuItemId: `item-${i}` })
    expect(many).toHaveLength(MAX_CART_LINES)
  })

  it("sends option ids and trimmed notes to the API", () => {
    const lines = addLine([], { ...jollof, notes: "  extra shito " })
    expect(toCartInput(lines)).toEqual([
      {
        menuItemId: "item-1",
        quantity: 1,
        modifierOptionIds: ["opt-chicken"],
        notes: "extra shito",
      },
    ])
  })
})

describe("cash amounts", () => {
  it("parses what a guest types into pesewas", () => {
    expect(parseCashAmount("100")).toBe(10000)
    expect(parseCashAmount("GHS 50.5")).toBe(5050)
    expect(parseCashAmount("0")).toBeNull()
    expect(parseCashAmount("abc")).toBeNull()
  })

  it("suggests notes that cover the bill", () => {
    const notes = suggestedNotes(7350)
    expect(notes[0]).toBe(7400)
    expect(notes.every((note) => note >= 7350)).toBe(true)
    expect(notes).toContain(10000)
  })
})
