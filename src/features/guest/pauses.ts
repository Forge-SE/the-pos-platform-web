import { inEnglish } from "@/features/guest/guest-language"
import type { Translate } from "@/features/guest/guest-language"
import type { GuestMenu, GuestPause } from "@/features/guest/operations"

/** The menu with a paused station's items marked, so none can be ordered. */
export function withPauses(menu: GuestMenu, pauses: GuestPause[]): GuestMenu {
  const paused = new Set(pauses.flatMap((pause) => pause.itemIds))
  if (paused.size === 0) return menu
  return {
    ...menu,
    items: menu.items.map((item) =>
      // Something sold out stays sold out.
      item.available && paused.has(item.id)
        ? { ...item, available: false, pausedNow: true }
        : item
    ),
  }
}

/** What to tell a guest while a station is paused; null when none is. */
export function pauseNotice(
  pauses: GuestPause[],
  t: Translate = inEnglish,
  /** Puts a station's name in the guest's language. */
  menuText = (name: string) => name
): string | null {
  const names = pauses.flatMap((pause) => pause.name ?? [])
  if (pauses.length === 0) return null
  if (names.length === 0)
    return t(
      "Phone orders are paused for now. Try again in a few minutes, or order with staff."
    )
  return t(
    "Paused for now: {names}. You can still order anything else, or try again in a few minutes.",
    { names: names.map((name) => menuText(name)).join(", ") }
  )
}
