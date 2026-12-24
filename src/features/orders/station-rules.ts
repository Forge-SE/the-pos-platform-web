import type { AccessTokenProfile } from "@/lib/auth-token"
import { hasRole, sells, sellsAndCooks } from "@/lib/roles"

/** What the alarm listens for, by the work someone does. */
export type Station = "KITCHEN" | "CASHIER" | "BOTH"

export function stationFor(
  profile: Pick<AccessTokenProfile, "role" | "roles"> | null
): Station | null {
  if (sellsAndCooks(profile)) return "BOTH"
  if (sells(profile)) return "CASHIER"
  // A manager can move tickets, but the alarm belongs to the kitchen.
  return hasRole(profile, "KITCHEN") ? "KITCHEN" : null
}

/**
 * Whether an order in this state rings. Someone who sells and cooks is not
 * told about the order they just took, or that their own cooking is ready. An
 * auto-accepted delivery order is saved under whoever opened the shift, who
 * hasn't seen it, so it always rings.
 */
export function rings(
  station: Station,
  order: {
    status: string
    channel?: string
    createdBy?: { id: string } | null
  },
  me: string | undefined
): boolean {
  if (station === "CASHIER") return order.status === "READY"
  if (order.status !== "NEW") return false
  if (order.channel?.startsWith("delivery:")) return true
  return station === "KITCHEN" || !me || order.createdBy?.id !== me
}

/** A payment the provider confirmed, not cash someone just put in the drawer. */
export function paymentConfirmed(order: {
  paymentStatus: string
  payment?: { method: string } | null
}): boolean {
  return order.paymentStatus === "PAID" && order.payment?.method === "MOMO"
}

/**
 * The order's status as one station sees it. An order made elsewhere has
 * nothing to ring about; one from before there were stations counts as whole.
 */
export function ticketStatusAt(
  order: {
    status: string
    stationTickets?: Array<{ stationId: string; status: string }>
  },
  stationId: string | null
): string {
  // A cancelled order keeps its tickets as they were, and must not ring.
  if (order.status === "CANCELLED" || order.status === "COMPLETED")
    return order.status
  if (!stationId || !order.stationTickets?.length) return order.status
  return (
    order.stationTickets.find((ticket) => ticket.stationId === stationId)
      ?.status ?? "ELSEWHERE"
  )
}
