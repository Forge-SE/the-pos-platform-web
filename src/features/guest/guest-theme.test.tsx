// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  CLASSIC_THEME,
  GUEST_PRESETS,
  contrast,
  readableOn,
  resolveGuestTheme,
} from "./guest-theme"
import type {
  GuestThemeCorners,
  GuestThemeFont,
  GuestThemePreset,
} from "./guest-theme"
import { ItemList } from "./menu-cards"
import type { GuestMenuItem } from "./operations"

const presets = Object.entries(GUEST_PRESETS)

describe("guest themes (OVA-87)", () => {
  it.each(presets)("%s is readable everywhere", (_id, preset) => {
    expect(contrast(preset.ink, preset.surface)).toBeGreaterThan(7)
    expect(
      contrast(preset.cardInk ?? preset.ink, preset.card ?? preset.surface)
    ).toBeGreaterThan(7)
    expect(contrast(readableOn(preset.accent), preset.accent)).toBeGreaterThan(
      4.5
    )
    for (const [background, text] of preset.tints ?? [])
      expect(contrast(background, text)).toBeGreaterThan(4.5)
  })

  it("keeps button text readable on any colour a restaurant picks", () => {
    for (const accent of [
      "#ffff00",
      "#808080",
      "#0000ff",
      "#ff0000",
      "#777777",
    ])
      expect(contrast(readableOn(accent), accent)).toBeGreaterThan(4.4)
  })

  it("follows the preset until the restaurant changes a part", () => {
    const market = resolveGuestTheme({ ...CLASSIC_THEME, preset: "MARKET" })
    expect(market.layout).toBe("GRID")
    const changed = resolveGuestTheme({
      ...CLASSIC_THEME,
      preset: "MARKET",
      layout: "LIST",
      accent: "#f2f8f4",
    })
    expect(changed.layout).toBe("LIST")
    expect(changed.faintAccent).toBe(true)
    expect(changed.style).toMatchObject({ "--guest-accent": "#f2f8f4" })
  })

  it("warns when a button colour fades into the item cards, not on its own colours", () => {
    const faint = (preset: GuestThemePreset, accent: string | null) =>
      resolveGuestTheme({ ...CLASSIC_THEME, preset, accent }).faintAccent
    expect(faint("MIDNIGHT", "#f3f2ee")).toBe(true)
    expect(faint("MARKET", "#fdfdfd")).toBe(true)
    for (const [id] of presets)
      expect(faint(id as GuestThemePreset, null), id).toBe(false)
  })

  it("keeps the page working when a newer API sends unknown corners or font", () => {
    const { style } = resolveGuestTheme({
      ...CLASSIC_THEME,
      preset: "MARKET",
      corners: "WAVY" as GuestThemeCorners,
      font: "COMIC" as GuestThemeFont,
    })
    expect(style).toEqual(
      resolveGuestTheme({ ...CLASSIC_THEME, preset: "MARKET" }).style
    )
  })

  it("falls back safely on no theme, an unknown one, or a bad colour", () => {
    expect(resolveGuestTheme(null)).toMatchObject({
      preset: "CLASSIC",
      paged: true,
    })
    const odd = resolveGuestTheme({
      ...CLASSIC_THEME,
      preset: "NEON" as GuestThemePreset,
      accent: "red;x:url(y)",
    })
    expect(odd.preset).toBe("CLASSIC")
    expect(odd.style).toMatchObject({ "--guest-accent": "#171717" })
  })
})

describe("item layouts", () => {
  afterEach(cleanup)
  const item = (over: Partial<GuestMenuItem>): GuestMenuItem => ({
    id: "a",
    categoryId: "c",
    name: "Waakye",
    description: null,
    price: 3000,
    preparationTimeMinutes: 15,
    available: true,
    imageUrl: null,
    modifierGroups: [],
    ...over,
  })

  it.each([
    ["LIST", false],
    ["LIST", true],
    ["GRID", true],
    ["POSTER", false],
  ] as const)(
    "%s (cards: %s) shows price, sold out and the add button",
    (layout, cards) => {
      const add = vi.fn()
      const open = vi.fn()
      render(
        <ItemList
          items={[
            item({}),
            item({ id: "b", name: "Kelewele", available: false }),
          ]}
          theme={{ layout, cards }}
          currency="GHS"
          canOrder
          badgeOf={() => null}
          onOpen={open}
          onQuickAdd={() => add}
        />
      )
      expect(screen.getAllByText(/30\.00/).length).toBeGreaterThan(0)
      expect(screen.getByText("Sold out")).toBeTruthy()
      fireEvent.click(screen.getByRole("button", { name: "Add Waakye" }))
      expect(add).toHaveBeenCalledOnce()
      expect(open).not.toHaveBeenCalled()
      expect(screen.queryByRole("button", { name: "Add Kelewele" })).toBeNull()
      fireEvent.click(screen.getByText("Kelewele"))
      expect(open).toHaveBeenCalledOnce()
    }
  )
})
