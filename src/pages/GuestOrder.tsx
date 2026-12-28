import { useEffect } from "react"
import { getRouteApi } from "@tanstack/react-router"

import { GuestProvider } from "@/features/guest/guest-provider"
import { GuestVenueScreen } from "@/features/guest/guest-venue"
import { countMenuOpened } from "@/features/guest/menu-opened"

const route = getRouteApi("/r/$slug")

export function GuestOrder() {
  const { slug } = route.useParams()
  const { t, v } = route.useSearch()
  useEffect(() => countMenuOpened(slug, t, v === "tap"), [slug, t, v])
  return (
    <GuestProvider>
      <GuestVenueScreen key={slug} slug={slug} token={t} />
    </GuestProvider>
  )
}
