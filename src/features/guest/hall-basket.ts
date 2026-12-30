import { useCallback, useEffect, useMemo, useState } from "react"

import {
  MAX_CART_LINES,
  addLine,
  estimateTotal,
  itemCount,
  setQuantity,
  toCartInput,
} from "@/features/guest/cart"
import type { CartLine, NewCartLine } from "@/features/guest/cart"
import type { HallCartInput } from "@/features/guest/hall-operations"

/** One vendor's part of the basket. */
export interface HallBasketPart {
  slug: string
  name: string
  lines: CartLine[]
}

const lineCount = (parts: HallBasketPart[]) =>
  parts.reduce((sum, part) => sum + part.lines.length, 0)

export function addToBasket(
  parts: HallBasketPart[],
  vendor: Pick<HallBasketPart, "slug" | "name">,
  line: NewCartLine
): HallBasketPart[] {
  const current = parts.find((part) => part.slug === vendor.slug)
  const lines = addLine(current?.lines ?? [], line)
  const next = current
    ? parts.map((part) => (part === current ? { ...part, lines } : part))
    : [...parts, { slug: vendor.slug, name: vendor.name, lines }]
  // The limit is for the whole basket, not each vendor.
  return lineCount(next) > MAX_CART_LINES ? parts : next
}

/** A vendor with nothing left is taken out, so it isn't sent an empty order. */
export function changeBasket(
  parts: HallBasketPart[],
  slug: string,
  key: string,
  quantity: number
): HallBasketPart[] {
  return parts
    .map((part) =>
      part.slug === slug
        ? { ...part, lines: setQuantity(part.lines, key, quantity) }
        : part
    )
    .filter((part) => part.lines.length > 0)
}

export const toHallCarts = (
  parts: HallBasketPart[],
  notes: Partial<Record<string, string>> = {}
): HallCartInput[] =>
  parts.map((part) => ({
    vendorSlug: part.slug,
    items: toCartInput(part.lines),
    notes: notes[part.slug]?.trim() || null,
  }))

const storageKey = (slug: string) => `ovaal.guest.hall-basket.${slug}`

function load(slug: string): HallBasketPart[] {
  try {
    const parsed: unknown = JSON.parse(
      window.sessionStorage.getItem(storageKey(slug)) ?? "[]"
    )
    return Array.isArray(parsed) ? (parsed as HallBasketPart[]) : []
  } catch {
    return []
  }
}

/** Empties the saved basket, once Paystack confirms it was paid for. */
export function clearStoredBasket(slug: string) {
  try {
    window.sessionStorage.removeItem(storageKey(slug))
  } catch {
    // Nothing stored.
  }
}

/** One basket across a food hall's vendors, kept for this browser tab only. */
export function useHallBasket(hallSlug: string) {
  const [parts, setParts] = useState(() => load(hallSlug))
  useEffect(() => {
    try {
      window.sessionStorage.setItem(storageKey(hallSlug), JSON.stringify(parts))
    } catch {
      // Private mode: the basket still works for this page view.
    }
  }, [hallSlug, parts])

  const add = useCallback(
    (vendor: Pick<HallBasketPart, "slug" | "name">, line: NewCartLine) =>
      setParts((current) => addToBasket(current, vendor, line)),
    []
  )
  const update = useCallback(
    (slug: string, key: string, quantity: number) =>
      setParts((current) => changeBasket(current, slug, key, quantity)),
    []
  )
  return useMemo(
    () => ({
      parts,
      add,
      update,
      count: parts.reduce((sum, part) => sum + itemCount(part.lines), 0),
      estimate: parts.reduce((sum, part) => sum + estimateTotal(part.lines), 0),
    }),
    [parts, add, update]
  )
}

export type HallBasket = ReturnType<typeof useHallBasket>
