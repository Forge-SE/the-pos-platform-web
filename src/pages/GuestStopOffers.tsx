import { getRouteApi } from "@tanstack/react-router"

import { GuestProvider } from "@/features/guest/guest-provider"
import { StopOffersScreen } from "@/features/guest/stop-offers"

const route = getRouteApi("/stop/$token")

export function GuestStopOffers() {
  const { token } = route.useParams()
  return (
    <GuestProvider>
      <StopOffersScreen key={token} token={token} />
    </GuestProvider>
  )
}
