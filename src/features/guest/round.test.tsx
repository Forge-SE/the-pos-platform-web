// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { AnotherRound } from "./another-round"
import type { GuestMenu, GuestMenuItem, GuestRound } from "./operations"
import { buildRound } from "./round"

const item = (over: Partial<GuestMenuItem>): GuestMenuItem => ({
  id: "chips",
  categoryId: "food",
  name: "Chips",
  description: null,
  price: 1500,
  preparationTimeMinutes: null,
  available: true,
  imageUrl: null,
  modifierGroups: [],
  ...over,
})
const size = {
  id: "size",
  name: "Size",
  minSelections: 1,
  maxSelections: 1,
  options: [{ id: "large", name: "Large", priceDelta: 500, imageUrl: null }],
}
const beer = item({
  id: "beer",
  categoryId: "bar",
  name: "Club",
  price: 2500,
  modifierGroups: [size],
})
const menu = (...items: GuestMenuItem[]): GuestMenu => ({
  categories: [
    { id: "food", name: "Mains", sortOrder: 0, color: null },
    { id: "bar", name: "Beers", sortOrder: 1, color: null },
  ],
  items,
})
const line = (
  over: Partial<GuestRound["lines"][number]>
): GuestRound["lines"][number] => ({
  menuItemId: "chips",
  name: "Chips",
  quantity: 1,
  modifierOptionIds: [],
  optionsRemoved: false,
  notes: null,
  ...over,
})
const beerLine = line({
  menuItemId: "beer",
  name: "Club",
  quantity: 2,
  modifierOptionIds: ["large"],
  notes: "Very cold",
})
const round = (...lines: GuestRound["lines"]): GuestRound => ({
  orderId: "o1",
  orderedAt: "2026-12-25T20:00:00Z",
  lines,
})

describe("buildRound (OVA-59)", () => {
  it("repeats drinks first, with options, notes and today's prices", () => {
    const result = buildRound(round(line({}), beerLine), menu(item({}), beer))
    expect(result.missing).toEqual([])
    expect(result.lines.map((entry) => entry.name)).toEqual(["Club", "Chips"])
    expect(result.lines[0]).toMatchObject({
      quantity: 2,
      unitPrice: 2500,
      notes: "Very cold",
      modifiers: [{ id: "large", name: "Large", priceDelta: 500 }],
    })
  })

  it.each([
    ["sold out", menu(item({ available: false }), beer), line({})],
    ["off the menu", menu(beer), line({})],
    ["deleted", menu(item({}), beer), line({ menuItemId: null })],
    [
      "missing a deleted option",
      menu(item({}), beer),
      line({ optionsRemoved: true }),
    ],
    [
      "missing a switched-off option",
      menu(item({}), beer),
      line({ modifierOptionIds: ["gone"] }),
    ],
    [
      "now asking for a choice",
      menu(item({ modifierGroups: [size] }), beer),
      line({}),
    ],
  ])("leaves out an item that is %s and names it", (_why, current, chips) => {
    const result = buildRound(round(chips, beerLine), current)
    expect(result.lines.map((entry) => entry.name)).toEqual(["Club"])
    expect(result.missing).toEqual(["Chips"])
  })
})

describe("AnotherRound", () => {
  afterEach(cleanup)

  it("shows the round and what is missing, and opens the review once", async () => {
    let finish = () => {}
    const onReview = vi.fn(
      () => new Promise<void>((resolve) => (finish = resolve))
    )
    const { lines } = buildRound(round(beerLine), menu(beer))
    render(
      <AnotherRound lines={lines} missing={["Chips"]} onReview={onReview} />
    )
    expect(screen.getByText("Not available now: Chips")).toBeTruthy()
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: /Another round\? ?2× Club/,
    })
    act(() => {
      button.click()
      button.click()
    })
    expect(onReview).toHaveBeenCalledOnce()
    finish()
    await waitFor(() => expect(button.disabled).toBe(false))
  })

  it("is hidden when nothing can be ordered again", () => {
    const { container } = render(
      <AnotherRound lines={[]} missing={["Chips"]} onReview={vi.fn()} />
    )
    expect(container.textContent).toBe("")
  })
})
