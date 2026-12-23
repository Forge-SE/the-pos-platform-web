import { isActive } from "./kitchen-flow"
import type { ActiveStatus, OrderStatus } from "./kitchen-flow"

export type PaymentStatus = "UNPAID" | "PENDING" | "FAILED" | "PAID"

export const paymentLabels: Record<PaymentStatus, string> = {
  PAID: "Paid",
  PENDING: "Pending",
  FAILED: "Failed",
  UNPAID: "Unpaid",
}

export const paymentTones = {
  PAID: "success",
  PENDING: "info",
  FAILED: "destructive",
  UNPAID: "warning",
} as const

/** Where an order came from, in the words staff use. */
export function sourceLabel(order: { channel: string; diningType: string }) {
  if (order.channel.startsWith("qr_") || order.channel === "self_service")
    return "QR"
  if (order.channel === "phone_ai") return "Phone"
  if (order.channel === "delivery_manual" || order.diningType === "DELIVERY")
    return "Delivery"
  return "Till"
}

export type QueueFilter = "ALL" | ActiveStatus

/**
 * What to work on, oldest first. Cards keep their place when tapped, so a
 * second tap never lands on a different order.
 */
export function queueFor<
  T extends { status: OrderStatus; createdAt: string; id: string },
>(orders: T[], filter: QueueFilter): Array<T & { status: ActiveStatus }> {
  return orders
    .filter(
      (order): order is T & { status: ActiveStatus } =>
        isActive(order.status) && (filter === "ALL" || order.status === filter)
    )
    .sort(
      (first, second) =>
        Date.parse(first.createdAt) - Date.parse(second.createdAt) ||
        first.id.localeCompare(second.id)
    )
}
