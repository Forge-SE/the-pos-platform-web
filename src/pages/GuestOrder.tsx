import { getRouteApi } from "@tanstack/react-router"

import { GuestProvider } from "@/features/guest/guest-provider"
import { GuestVenueScreen } from "@/features/guest/guest-venue"

const route = getRouteApi("/r/$slug")

export function GuestOrder() {
  const { slug } = route.useParams()
  const { t } = route.useSearch()
  return (
    <GuestProvider>
      <GuestVenueScreen key={slug} slug={slug} token={t} />
    </GuestProvider>
  )
}
