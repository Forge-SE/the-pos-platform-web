import { getRouteApi } from "@tanstack/react-router"

import { GuestProvider } from "@/features/guest/guest-provider"
import { GuestPaidScreen } from "@/features/guest/guest-paid"

const route = getRouteApi("/r/$slug/paid")

export function GuestPaid() {
  const { slug } = route.useParams()
  const { reference } = route.useSearch()
  return (
    <GuestProvider>
      <GuestPaidScreen slug={slug} reference={reference} />
    </GuestProvider>
  )
}
