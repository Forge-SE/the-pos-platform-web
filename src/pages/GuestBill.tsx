import { getRouteApi } from "@tanstack/react-router"

import { GuestProvider } from "@/features/guest/guest-provider"
import { OrderBillScreen } from "@/features/guest/order-bill"

const route = getRouteApi("/pay")

export function GuestBill() {
  const { b } = route.useSearch()
  return (
    <GuestProvider>
      <OrderBillScreen key={b} code={b ?? ""} />
    </GuestProvider>
  )
}
