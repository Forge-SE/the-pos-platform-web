import {
  BellRingingIcon,
  CheckCircleIcon,
  CookingPotIcon,
} from "@phosphor-icons/react"

export type ActiveStatus = "NEW" | "PREPARING" | "READY"
export type OrderStatus = ActiveStatus | "COMPLETED" | "CANCELLED"

export const nextStatus: Record<ActiveStatus, OrderStatus> = {
  NEW: "PREPARING",
  PREPARING: "READY",
  READY: "COMPLETED",
}

export const actionLabel: Record<ActiveStatus, string> = {
  NEW: "Start cooking",
  PREPARING: "Mark ready",
  READY: "Complete order",
}

export const actionIcon: Record<ActiveStatus, typeof CookingPotIcon> = {
  NEW: CookingPotIcon,
  PREPARING: BellRingingIcon,
  READY: CheckCircleIcon,
}

export function isActive(status: OrderStatus): status is ActiveStatus {
  return status === "NEW" || status === "PREPARING" || status === "READY"
}

export function elapsedMinutes(createdAt: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60_000))
}

export function elapsedLabel(createdAt: string, now: number) {
  const minutes = elapsedMinutes(createdAt, now)
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ${minutes % 60}m ago`
  const days = Math.floor(hours / 24)
  return `${days}d ${hours % 24}h ago`
}

export function errorCode(error: unknown) {
  const candidates = error as {
    graphQLErrors?: Array<{ extensions?: { code?: string } }>
    errors?: Array<{ extensions?: { code?: string } }>
  }
  return (
    candidates.graphQLErrors?.[0]?.extensions?.code ??
    candidates.errors?.[0]?.extensions?.code
  )
}

/** Adds, updates or drops one order in a list of active orders. */
export function mergeActiveOrder<T extends { id: string; status: OrderStatus }>(
  orders: T[],
  changed: T
): T[] {
  if (!isActive(changed.status)) {
    return orders.filter((order) => order.id !== changed.id)
  }
  const exists = orders.some((order) => order.id === changed.id)
  return exists
    ? orders.map((order) => (order.id === changed.id ? changed : order))
    : [...orders, changed]
}
