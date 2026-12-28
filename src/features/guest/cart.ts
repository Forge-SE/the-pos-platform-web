import { useCallback, useEffect, useMemo, useState } from "react"

/** Mirrors the API's limits so the guest hears about them before checkout. */
export const MAX_CART_LINES = 30
export const MAX_LINE_QUANTITY = 20
export const MAX_NOTE_LENGTH = 200

export interface CartModifier {
  id: string
  name: string
  priceDelta: number
}

export interface CartLine {
  /** Same item with the same options and note is one line. */
  key: string
  menuItemId: string
  name: string
  unitPrice: number
  imageUrl: string | null
  quantity: number
  modifiers: CartModifier[]
  notes: string
  /** Added from a suggestion in the cart, so the restaurant can see they help. */
  suggested?: boolean
}

export type NewCartLine = Omit<CartLine, "key">

export function lineKey(
  line: Pick<CartLine, "menuItemId" | "modifiers" | "notes">
) {
  const options = line.modifiers
    .map((modifier) => modifier.id)
    .sort()
    .join(",")
  return `${line.menuItemId}|${options}|${line.notes.trim()}`
}

export function addLine(lines: CartLine[], incoming: NewCartLine): CartLine[] {
  const key = lineKey(incoming)
  const existing = lines.find((line) => line.key === key)
  if (existing)
    return lines.map((line) =>
      line.key === key
        ? {
            ...line,
            quantity: Math.min(
              MAX_LINE_QUANTITY,
              line.quantity + incoming.quantity
            ),
          }
        : line
    )
  if (lines.length >= MAX_CART_LINES) return lines
  return [
    ...lines,
    {
      ...incoming,
      key,
      quantity: Math.min(MAX_LINE_QUANTITY, Math.max(1, incoming.quantity)),
    },
  ]
}

export function setQuantity(
  lines: CartLine[],
  key: string,
  quantity: number
): CartLine[] {
  if (quantity <= 0) return lines.filter((line) => line.key !== key)
  return lines.map((line) =>
    line.key === key
      ? { ...line, quantity: Math.min(MAX_LINE_QUANTITY, quantity) }
      : line
  )
}

/** An estimate from menu prices; the API prices the cart before charging. */
export function estimateTotal(lines: CartLine[]): number {
  return lines.reduce(
    (sum, line) =>
      sum +
      line.quantity *
        (line.unitPrice +
          line.modifiers.reduce((total, mod) => total + mod.priceDelta, 0)),
    0
  )
}

export function itemCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0)
}

export function toCartInput(lines: CartLine[]) {
  return lines.map((line) => ({
    menuItemId: line.menuItemId,
    quantity: line.quantity,
    modifierOptionIds: line.modifiers.map((modifier) => modifier.id),
    notes: line.notes.trim() || null,
    ...(line.suggested ? { suggested: true } : {}),
  }))
}

const storageKey = (slug: string) => `ovaal.guest.cart.${slug}`

function load(slug: string): CartLine[] {
  try {
    const raw = window.sessionStorage.getItem(storageKey(slug))
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as CartLine[]) : []
  } catch {
    return []
  }
}

/** Empties a restaurant's saved cart, e.g. once Paystack confirms a walk-in order. */
export function clearStoredCart(slug: string) {
  try {
    window.sessionStorage.removeItem(storageKey(slug))
  } catch {
    // Nothing stored.
  }
}

/** The cart for one restaurant, kept for this browser tab only. */
export function useCart(slug: string) {
  const [lines, setLines] = useState<CartLine[]>(() => load(slug))

  useEffect(() => {
    try {
      window.sessionStorage.setItem(storageKey(slug), JSON.stringify(lines))
    } catch {
      // Private mode: the cart still works for this page view.
    }
  }, [slug, lines])

  const add = useCallback(
    (line: NewCartLine) => setLines((current) => addLine(current, line)),
    []
  )
  const update = useCallback(
    (key: string, quantity: number) =>
      setLines((current) => setQuantity(current, key, quantity)),
    []
  )
  const clear = useCallback(() => setLines([]), [])

  return useMemo(
    () => ({
      lines,
      add,
      update,
      clear,
      count: itemCount(lines),
      estimate: estimateTotal(lines),
      full: lines.length >= MAX_CART_LINES,
    }),
    [lines, add, update, clear]
  )
}

export type Cart = ReturnType<typeof useCart>
