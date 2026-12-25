import { useEffect, useMemo } from "react"
import { useQuery } from "@apollo/client/react"

import { resolveGuestTheme } from "@/features/guest/guest-theme"
import { GUEST_THEME } from "@/features/guest/operations"

/**
 * Applies the restaurant's theme to the whole page, so sheets that open
 * outside the page's own element get it too. Falls back to the standard look
 * when the theme can't be loaded.
 */
export function useGuestTheme(slug: string) {
  const { data, loading } = useQuery(GUEST_THEME, { variables: { slug } })
  const saved = data?.guestVenue.restaurant.theme
  const theme = useMemo(() => resolveGuestTheme(saved), [saved])

  useEffect(() => {
    const root = document.documentElement
    const entries = Object.entries(theme.style) as [string, string][]
    for (const [name, value] of entries) root.style.setProperty(name, value)
    root.toggleAttribute("data-guest-themed", theme.preset !== "CLASSIC")
    return () => {
      root.removeAttribute("data-guest-themed")
      for (const [name] of entries) root.style.removeProperty(name)
    }
  }, [theme])

  return { theme, ready: Boolean(data) || !loading }
}
