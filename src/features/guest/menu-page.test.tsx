// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MenuPage } from "./menu-page"
import type { GuestMenuItem } from "./operations"

const item = (name: string, description: string | null = null) =>
  ({ id: name, name, description, imageUrl: null }) as GuestMenuItem

const categories = ["Mains", "Drinks"].map((name, sortOrder) => ({
  id: name,
  name,
  sortOrder,
  color: null,
}))
const itemsByCategory = new Map([
  ["Mains", [item("Waakye", "Rice and beans"), item("Banku")]],
  ["Drinks", [item("Sobolo", "Hibiscus and ginger")]],
])

describe("menu page (OVA-87)", () => {
  beforeEach(() => {
    window.scrollTo = vi.fn()
    Element.prototype.scrollTo = vi.fn()
  })
  afterEach(cleanup)

  const show = () => {
    const onBack = vi.fn()
    render(
      <MenuPage
        categories={categories}
        itemsByCategory={itemsByCategory}
        openAt="Drinks"
        onBack={onBack}
        renderItems={(items) =>
          items.map(({ name }) => <p key={name}>{name}</p>)
        }
      />
    )
    return onBack
  }
  const chip = (name: string) => screen.getByRole("button", { name })

  it("opens at the chosen category and moves with the chips", () => {
    const onBack = show()
    expect(chip("Drinks").getAttribute("aria-current")).toBe("true")
    fireEvent.click(chip("Mains"))
    expect(chip("Mains").getAttribute("aria-current")).toBe("true")
    expect(chip("Drinks").getAttribute("aria-current")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /^Back/ }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it("searches names and descriptions, and says when nothing matches", () => {
    show()
    fireEvent.click(screen.getByRole("button", { name: "Search the menu" }))
    const box = screen.getByRole("searchbox")
    fireEvent.change(box, { target: { value: "GINGER sob" } })
    expect(screen.getByText("Sobolo")).toBeTruthy()
    expect(screen.queryByText("Waakye")).toBeNull()
    fireEvent.change(box, { target: { value: "pizza" } })
    expect(screen.getByRole("status").textContent).toContain("pizza")
    fireEvent.click(screen.getByRole("button", { name: "Close search" }))
    expect(screen.getByText("Waakye")).toBeTruthy()
  })
})
