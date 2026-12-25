import type { CSSProperties } from "react"

export type GuestThemePreset =
  "CLASSIC" | "MIDNIGHT" | "MARKET" | "POSTER" | "PASTEL"
export type GuestThemeLayout = "LIST" | "GRID" | "POSTER"
export type GuestThemeCorners = "ROUND" | "SOFT" | "SQUARE"
export type GuestThemeFont = "MODERN" | "HOUSE" | "GROTESK" | "SERIF"

/** What the restaurant saved. Null parts follow the preset. */
export interface GuestTheme {
  preset: GuestThemePreset
  accent: string | null
  layout: GuestThemeLayout | null
  corners: GuestThemeCorners | null
  font: GuestThemeFont | null
}

export const CLASSIC_THEME: GuestTheme = {
  preset: "CLASSIC",
  accent: null,
  layout: null,
  corners: null,
  font: null,
}

interface Preset {
  name: string
  description: string
  surface: string
  ink: string
  /** Item cards, when they differ from the page. */
  card?: string
  cardInk?: string
  accent: string
  layout: GuestThemeLayout
  corners: GuestThemeCorners
  headingWeight?: number
  /** Opens on category photos, with the dishes on a page of their own. */
  paged?: boolean
  /** Behind items without a photo, and the poster cards: [background, text]. */
  tints?: [string, string][]
}

export const GUEST_PRESETS: Record<GuestThemePreset, Preset> = {
  CLASSIC: {
    name: "Classic",
    description: "Category photos first, then a clean list of dishes.",
    surface: "#ffffff",
    ink: "#171717",
    accent: "#171717",
    layout: "LIST",
    corners: "SOFT",
    paged: true,
  },
  MIDNIGHT: {
    name: "Midnight",
    description: "Black page, bright cards. Suits bars and late nights.",
    surface: "#0e0e0f",
    ink: "#f6f5f1",
    card: "#f3f2ee",
    cardInk: "#141414",
    accent: "#ff8a4c",
    layout: "LIST",
    corners: "ROUND",
    tints: [
      ["#8fae5a", "#10160a"],
      ["#ef6a4a", "#1f0a04"],
      ["#e88bc4", "#2a0a1e"],
      ["#f2c14e", "#241a02"],
      ["#7fb3e6", "#07182a"],
      ["#b79cf0", "#160b2e"],
    ],
  },
  MARKET: {
    name: "Market",
    description: "Fresh greens and a photo grid. Suits cafés and grocers.",
    surface: "#eef8f2",
    ink: "#10261b",
    card: "#ffffff",
    cardInk: "#10261b",
    accent: "#14532d",
    layout: "GRID",
    corners: "ROUND",
    tints: [
      ["#d3f2e0", "#10261b"],
      ["#fbe7c2", "#2b1d04"],
      ["#fbd9d3", "#331009"],
      ["#e2eec0", "#1c2607"],
      ["#cfeaf0", "#08252c"],
      ["#e8e0f5", "#1c1230"],
    ],
  },
  POSTER: {
    name: "Poster",
    description: "Big type on bold colour. Suits street food and burgers.",
    surface: "#fcf7ec",
    ink: "#17120e",
    accent: "#17120e",
    layout: "POSTER",
    corners: "SQUARE",
    headingWeight: 900,
    tints: [
      ["#ff5c1f", "#1d0b02"],
      ["#5b0f1b", "#ffb3dc"],
      ["#c2f032", "#123016"],
      ["#ffc914", "#2b1a00"],
      ["#ff9be3", "#3a0a2c"],
      ["#1f6b55", "#d7ffe9"],
    ],
  },
  PASTEL: {
    name: "Pastel",
    description: "Soft lime and lilac. Suits brunch, bakeries and desserts.",
    surface: "#f3f9d2",
    ink: "#221b33",
    card: "#eadcff",
    cardInk: "#221b33",
    accent: "#4a2f7a",
    layout: "GRID",
    corners: "ROUND",
    tints: [
      ["#d9c2ff", "#221b33"],
      ["#ffd0dc", "#3a1220"],
      ["#ffe2ad", "#33220a"],
      ["#c9efd2", "#0f2b18"],
      ["#cfe4ff", "#0c2038"],
      ["#fbc9f0", "#360f2e"],
    ],
  },
}

export const GUEST_FONTS: Record<
  GuestThemeFont,
  { name: string; stack: string }
> = {
  MODERN: {
    name: "Modern",
    stack: '"GT Walsheim", "Season Sans", Arial, sans-serif',
  },
  HOUSE: { name: "Season", stack: '"Season Sans", Arial, sans-serif' },
  GROTESK: { name: "Grotesk", stack: '"Tomato Grotesk", Arial, sans-serif' },
  SERIF: { name: "Serif", stack: 'Georgia, "Times New Roman", serif' },
}

const CORNERS: Record<GuestThemeCorners, { radius: string; card: string }> = {
  ROUND: { radius: "0.65rem", card: "22px" },
  SOFT: { radius: "0.55rem", card: "12px" },
  SQUARE: { radius: "0.15rem", card: "3px" },
}

const HEX = /^#[0-9a-f]{6}$/i

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two hex colours, from 1 to 21. */
export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** Black or white, whichever is easier to read on this colour. */
export const readableOn = (hex: string) =>
  contrast(hex, "#ffffff") >= contrast(hex, "#111111") ? "#ffffff" : "#111111"

export interface ResolvedTheme {
  preset: GuestThemePreset
  layout: GuestThemeLayout
  /** Items sit on their own cards rather than straight on the page. */
  cards: boolean
  /** Categories come first and open a menu page, instead of one long page. */
  paged: boolean
  /** The accent is faint on the page or the item cards: buttons still read, but stand out less. */
  faintAccent: boolean
  style: CSSProperties
}

export function resolveGuestTheme(
  saved: GuestTheme | null | undefined
): ResolvedTheme {
  const theme = saved ?? CLASSIC_THEME
  // Anything added by a newer API falls back to a look this version knows.
  const known = theme.preset in GUEST_PRESETS ? theme.preset : "CLASSIC"
  const preset = GUEST_PRESETS[known]
  const accent =
    theme.accent && HEX.test(theme.accent) ? theme.accent : preset.accent
  const corners =
    CORNERS[
      theme.corners && theme.corners in CORNERS ? theme.corners : preset.corners
    ]
  const font = theme.font && theme.font in GUEST_FONTS ? theme.font : "MODERN"
  const card = preset.card ?? preset.surface
  const vars: Record<string, string> = {
    "--guest-surface": preset.surface,
    "--guest-ink": preset.ink,
    "--guest-card": card,
    "--guest-card-ink": preset.cardInk ?? preset.ink,
    "--guest-accent": accent,
    "--guest-on-accent": readableOn(accent),
    "--guest-scheme": luminance(preset.surface) < 0.2 ? "dark" : "light",
    "--guest-font": GUEST_FONTS[font].stack,
    "--guest-heading-weight": String(preset.headingWeight ?? 700),
    "--guest-radius": corners.radius,
    "--guest-card-radius": corners.card,
  }
  preset.tints?.forEach(([background, text], index) => {
    vars[`--guest-tint-${index + 1}`] = background
    vars[`--guest-tint-ink-${index + 1}`] = text
  })
  return {
    preset: known,
    layout: theme.layout ?? preset.layout,
    cards: Boolean(preset.card),
    paged: Boolean(preset.paged),
    // Lower for cards: the round "+" there has a shadow and a clear icon, and
    // Midnight's own orange sits at about 2.
    faintAccent:
      contrast(accent, preset.surface) < 3 || contrast(accent, card) < 1.8,
    style: vars,
  }
}
