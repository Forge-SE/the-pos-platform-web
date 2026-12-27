// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { AnotherRound, RoundReminder } from "./another-round"
import type { GuestMenu, GuestMenuItem, GuestRound } from "./operations"
import { buildRound, isRoundDue } from "./round"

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
  remindAt: null,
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

describe("isRoundDue", () => {
  const remindAt = "2026-12-25T20:20:00Z"
  const at = (time: string) => Date.parse(`2026-12-25T${time}:00Z`)

  it("waits for the restaurant's delay, and never asks when it is off", () => {
    expect(isRoundDue({ remindAt }, "COMPLETED", at("20:19"))).toBe(false)
    expect(isRoundDue({ remindAt }, "COMPLETED", at("20:20"))).toBe(true)
    expect(isRoundDue({ remindAt }, undefined, at("20:20"))).toBe(true)
    expect(isRoundDue({ remindAt: null }, "COMPLETED", at("23:00"))).toBe(false)
  })

  it.each(["NEW", "PREPARING"] as const)(
    "gives a round that is still %s 30 more minutes",
    (status) => {
      expect(isRoundDue({ remindAt }, status, at("20:49"))).toBe(false)
      expect(isRoundDue({ remindAt }, status, at("20:50"))).toBe(true)
    }
  )
})

describe("RoundReminder", () => {
  afterEach(() => {
    cleanup()
    window.sessionStorage.clear()
  })
  const { lines } = buildRound(round(beerLine), menu(beer))
  const setup = (over: Partial<Parameters<typeof RoundReminder>[0]> = {}) => {
    const props = {
      orderId: "o1",
      due: true,
      now: 0,
      lines,
      missing: ["Chips"],
      onCheck: vi.fn(() => Promise.resolve<string | null>("o1")),
      onReview: vi.fn(() => Promise.resolve()),
      ...over,
    }
    const view = render(<RoundReminder {...props} />)
    const update = (next: Partial<typeof props>) =>
      view.rerender(<RoundReminder {...props} {...next} />)
    return { ...props, ...view, update }
  }

  it("asks once the round is checked, and opens the review", async () => {
    const { onCheck, onReview } = setup()
    expect(screen.queryByRole("status")).toBeNull()
    const text = (await screen.findByRole("status")).textContent
    expect(text).toContain("2× Club")
    expect(text).toContain("Not available now: Chips")
    expect(onCheck).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole("button", { name: "Review and order" }))
    await waitFor(() => expect(onReview).toHaveBeenCalledOnce())
  })

  it("stays away after Not now, even after a reload, until the next order", async () => {
    const first = setup()
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }))
    expect(screen.queryByRole("status")).toBeNull()
    first.unmount()

    const again = setup()
    await act(async () => {})
    expect(again.onCheck).not.toHaveBeenCalled()
    expect(screen.queryByRole("status")).toBeNull()

    again.update({ orderId: "o2", onCheck: () => Promise.resolve("o2") })
    expect(await screen.findByRole("status")).toBeTruthy()
  })

  it("tries again later when the check fails", async () => {
    const onCheck = vi
      .fn<() => Promise<string | null>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue("o1")
    const { update } = setup({ onCheck })
    await act(async () => {})
    expect(screen.queryByRole("status")).toBeNull()
    expect(onCheck).toHaveBeenCalledOnce()
    update({ now: 20_000 })
    expect(await screen.findByRole("status")).toBeTruthy()
  })

  it.each([
    ["the visit has closed", { onCheck: () => Promise.resolve(null) }],
    ["there is a newer order", { onCheck: () => Promise.resolve("o2") }],
    ["it is not time yet", { due: false }],
    ["nothing can be ordered again", { lines: [] }],
  ])("does not ask when %s", async (_why, over) => {
    setup(over)
    await act(async () => {})
    expect(screen.queryByRole("status")).toBeNull()
  })
})
