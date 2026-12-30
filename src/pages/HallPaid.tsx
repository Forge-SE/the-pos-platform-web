import { getRouteApi } from "@tanstack/react-router"

import { GuestProvider } from "@/features/guest/guest-provider"
import { HallPaidScreen } from "@/features/guest/hall-paid"

const route = getRouteApi("/r/$slug/hall-paid")

export function HallPaid() {
  const { slug } = route.useParams()
  const { reference } = route.useSearch()
  return (
    <GuestProvider>
      <HallPaidScreen slug={slug} reference={reference} />
    </GuestProvider>
  )
}
