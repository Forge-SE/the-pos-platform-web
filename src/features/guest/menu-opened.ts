import { track } from "@/lib/analytics"

const KEY = "ovaal.guest.opened"

/**
 * Counts how guests open the menu, to compare NFC tags with QR codes. Once for
 * each code in a tab, so coming back from paying isn't another scan.
 */
export function countMenuOpened(
  slug: string,
  token: string | undefined,
  tapped: boolean
) {
  if (!token) return
  try {
    if (window.sessionStorage.getItem(KEY) === token) return
    window.sessionStorage.setItem(KEY, token)
  } catch {
    // Storage unavailable; a reload is counted again.
  }
  track("guest_menu_opened", {
    restaurant_slug: slug,
    opened_by: tapped ? "tap" : "scan",
  })
}
