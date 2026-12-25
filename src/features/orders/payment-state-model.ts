export type PaymentStatus =
  "UNPAID" | "PENDING" | "FAILED" | "PAID" | "PAID_MANUAL" | "REFUNDED"

/** A MoMo payment as the network and Paystack recorded it. */
export interface MomoProof {
  network: "MTN" | "VODAFONE" | "AIRTELTIGO" | null
  transactionId: string | null
  reference: string
  amount: number
  paidAt: string
  payerPhone: string | null
}

/** MoMo sent to the restaurant's own number, as staff recorded it. */
export interface ManualMomo {
  network: "MTN" | "VODAFONE" | "AIRTELTIGO"
  transactionIdSuffix: string | null
  amount: number
  recordedAt: string
  recordedBy: string
}

/** How this method is named in reports, apart from MoMo the provider confirmed. */
export const MANUAL_MOMO_LABEL = "MoMo · Paid (manual)"

export interface PaymentState {
  channel: string
  paymentStatus: PaymentStatus
  momoPayment: MomoProof | null
  manualMomoPayment?: ManualMomo | null
}

// UNPAID and PENDING read the same on a badge: the money hasn't come. Cards
// with a MoMo prompt waiting say so beneath it.
export const paymentLabels: Record<PaymentStatus, string> = {
  PAID: "Paid",
  PAID_MANUAL: "Paid (manual)",
  PENDING: "Awaiting payment",
  FAILED: "Failed",
  UNPAID: "Awaiting payment",
  REFUNDED: "Refunded",
}

export const paymentTones = {
  PAID: "success",
  PAID_MANUAL: "success",
  PENDING: "info",
  FAILED: "destructive",
  UNPAID: "warning",
  REFUNDED: "neutral",
} as const

/** The choices in the orders list, and the statuses each one covers. */
export const paymentFilters: Record<
  string,
  { label: string; statuses: PaymentStatus[] }
> = {
  AWAITING: { label: "Awaiting payment", statuses: ["UNPAID", "PENDING"] },
  PAID: { label: "Paid", statuses: ["PAID"] },
  PAID_MANUAL: { label: "Paid (manual)", statuses: ["PAID_MANUAL"] },
  FAILED: { label: "Failed", statuses: ["FAILED"] },
  REFUNDED: { label: "Refunded", statuses: ["REFUNDED"] },
}

export function isPaid(status: PaymentStatus) {
  return status === "PAID" || status === "PAID_MANUAL"
}

/** Nobody is waiting for money on an order cancelled before it was paid. */
export function showsPayment(order: {
  status: string
  paymentStatus: PaymentStatus
}) {
  return (
    order.status !== "CANCELLED" ||
    isPaid(order.paymentStatus) ||
    order.paymentStatus === "REFUNDED"
  )
}

/**
 * A MoMo prompt may be waiting, or a QR guest may have paid on their own
 * phone. An unpaid cash order has nothing to ask the provider about.
 */
export function canCheckPayment(order: {
  status: string
  channel: string
  paymentStatus: PaymentStatus
}) {
  if (order.status === "CANCELLED") return false
  return (
    order.paymentStatus === "PENDING" ||
    (order.channel.startsWith("qr_") &&
      (order.paymentStatus === "UNPAID" || order.paymentStatus === "FAILED"))
  )
}
