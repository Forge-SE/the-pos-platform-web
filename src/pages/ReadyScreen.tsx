import { getRouteApi } from "@tanstack/react-router"

import { GuestProvider } from "@/features/guest/guest-provider"
import { ReadyScreenBoard } from "@/features/ready-screen/ready-screen"

const route = getRouteApi("/ready")

export function ReadyScreen() {
  const { t } = route.useSearch()
  return (
    <GuestProvider>
      <ReadyScreenBoard key={t} token={t} />
    </GuestProvider>
  )
}
