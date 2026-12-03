import { describe, expect, it } from "vitest"
import {
  closingLines,
  openingLines,
  openingValues,
  reportRange,
} from "./stock-take"
import { switchNotes } from "./inventory-model-settings"

const items = [
  { id: "rice", name: "Rice", unit: "g", carriedForward: 2500 },
  { id: "oil", name: "Oil", unit: "ml", carriedForward: 0 },
]

describe("shift stock-take counts", () => {
  it("prefills the opening count from what was carried forward", () => {
    expect(openingValues(items)).toEqual({ rice: "2500", oil: "0" })
  })

  it("sends only opening lines that were changed", () => {
    expect(openingLines(items, { rice: "2400.5", oil: "0" })).toEqual({
      lines: [{ stockItemId: "rice", quantity: 2400.5 }],
      invalid: [],
    })
    expect(openingLines(items, { rice: "", oil: "-1" }).invalid).toEqual([
      "Rice",
      "Oil",
    ])
  })

  it("needs every item in a closing count, and accepts zero", () => {
    expect(closingLines(items, { rice: "12" })).toMatchObject({
      missing: ["Oil"],
    })
    expect(closingLines(items, { rice: "12", oil: "0" })).toEqual({
      lines: [
        { stockItemId: "rice", quantity: 12 },
        { stockItemId: "oil", quantity: 0 },
      ],
      missing: [],
      invalid: [],
    })
    expect(closingLines(items, { rice: "abc", oil: "1" }).invalid).toEqual([
      "Rice",
    ])
  })

  it("asks for the last N days up to the end of today", () => {
    const { from, to } = reportRange(7, new Date(2026, 11, 3, 10))
    expect(new Date(to).getDate()).toBe(3)
    expect(new Date(from).getDate()).toBe(26)
  })
})

describe("inventory model switch notes", () => {
  it("explains released reservations and the shift count", () => {
    const notes = switchNotes("ORDER_LINKED", "SHIFT_COUNT")
    expect(notes.join(" ")).toContain("released")
    expect(notes.join(" ")).toContain("count every item")
    expect(switchNotes("OFF", "OFF")).toEqual([])
  })
})
