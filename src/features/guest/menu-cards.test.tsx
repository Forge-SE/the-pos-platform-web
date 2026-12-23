// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

import { FeaturedCard, ItemRow } from "./menu-cards"
import type { GuestMenuItem } from "./operations"

const item: GuestMenuItem = {
  id: "bissap",
  categoryId: "drinks",
  name: "Bissap",
  description: null,
  price: 1000,
  preparationTimeMinutes: null,
  available: true,
  imageUrl: null,
  modifierGroups: [],
}

afterEach(cleanup)

describe.each([
  ["ItemRow", ItemRow],
  ["FeaturedCard", FeaturedCard],
])("%s add button (OVA-36)", (_name, Card) => {
  const show = (props: {
    canOrder: boolean
    onQuickAdd?: () => void
    available?: boolean
  }) => {
    const onOpen = vi.fn()
    render(
      <Card
        item={{ ...item, available: props.available ?? true }}
        index={0}
        badge={null}
        currency="GHS"
        onOpen={onOpen}
        canOrder={props.canOrder}
        onQuickAdd={props.onQuickAdd ?? null}
      />
    )
    return onOpen
  }

  it("opens the item when it has options to choose", () => {
    const onOpen = show({ canOrder: true })
    fireEvent.click(
      screen.getByRole("button", { name: "Add Bissap, choose options" })
    )
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it("adds an item without options straight away", () => {
    const onQuickAdd = vi.fn()
    const onOpen = show({ canOrder: true, onQuickAdd })
    fireEvent.click(screen.getByRole("button", { name: "Add Bissap" }))
    expect(onQuickAdd).toHaveBeenCalledTimes(1)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it("is hidden when the guest can't order or the item is sold out", () => {
    show({ canOrder: false })
    expect(screen.queryByRole("button", { name: /^Add / })).toBeNull()
    cleanup()
    show({ canOrder: true, available: false })
    expect(screen.queryByRole("button", { name: /^Add / })).toBeNull()
  })
})
