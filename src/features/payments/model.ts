import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import type { StatusTone } from "@/components/ui/status-badge"
import { formatMoney } from "@/features/menu/model"
import { networkNames } from "@/features/orders/payment-state"

export type LedgerStatus =
  "PAID" | "PAID_MANUAL" | "NO_ORDER" | "PENDING" | "FAILED" | "REFUNDED"
export type LedgerMethod =
  "CASH" | "MOMO" | "MOMO_MANUAL" | "TRANSFER" | "PLATFORM" | "CARD" | "ROOM"

export interface LedgerPayment {
  id: string
  at: string
  orderId: string | null
  tickets: string | null
  method: LedgerMethod
  amount: number
  /** The whole QR payment, when this is only one order's part of it. */
  wholeAmount: number | null
  reference: string | null
  network: keyof typeof networkNames | null
  transactionId: string | null
  transactionIdSuffix: string | null
  status: LedgerStatus
}

export const methodLabels: Record<LedgerMethod, string> = {
  CASH: "Cash",
  MOMO: "Mobile money",
  MOMO_MANUAL: "MoMo to our number",
  TRANSFER: "Transfer",
  PLATFORM: "Delivery app",
  CARD: "Card",
  ROOM: "Charged to room",
}

export const statusLabels: Record<LedgerStatus, string> = {
  PAID: "Paid",
  PAID_MANUAL: "Paid (manual)",
  NO_ORDER: "Needs a refund",
  PENDING: "Awaiting payment",
  FAILED: "Failed",
  REFUNDED: "Refunded",
}

export const statusTones: Record<LedgerStatus, StatusTone> = {
  PAID: "success",
  PAID_MANUAL: "success",
  NO_ORDER: "warning",
  PENDING: "info",
  FAILED: "destructive",
  REFUNDED: "neutral",
}

export const PAYMENT_LEDGER: TypedDocumentNode<{
  paymentLedger: { payments: LedgerPayment[]; totalCount: number }
}> = gql`
  query PaymentLedger($filters: LedgerFilters) {
    paymentLedger(filters: $filters) {
      totalCount
      payments {
        id
        at
        orderId
        tickets
        method
        amount
        wholeAmount
        reference
        network
        transactionId
        transactionIdSuffix
        status
      }
    }
  }
`

export interface PayoutStatus {
  connected: boolean
  testMode: boolean
  destination: string | null
  syncedAt: string | null
}

const STATUS_FIELDS = `
  connected
  testMode
  destination
  syncedAt
`

export const PAYOUT_STATUS: TypedDocumentNode<{ payoutStatus: PayoutStatus }> =
  gql`
  query PayoutStatus {
    payoutStatus {${STATUS_FIELDS}}
  }
`

export const SYNC_PAYOUTS: TypedDocumentNode<{ syncPayouts: PayoutStatus }> =
  gql`
  mutation SyncPayouts {
    syncPayouts {${STATUS_FIELDS}}
  }
`

export const SET_DESTINATION: TypedDocumentNode<{
  setPayoutDestination: PayoutStatus
}> = gql`
  mutation SetPayoutDestination($destination: String!) {
    setPayoutDestination(destination: $destination) {${STATUS_FIELDS}}
  }
`

export interface Settlement {
  id: string
  status: string
  date: string
  collected: number
  fees: number
  paidOut: number
  paymentCount: number
}

export const PAYOUTS: TypedDocumentNode<{
  payouts: {
    settlements: Settlement[]
    expected: Array<{ date: string; amount: number; paymentCount: number }>
  }
}> = gql`
  query Payouts($days: Int!) {
    payouts(days: $days) {
      settlements {
        id
        status
        date
        collected
        fees
        paidOut
        paymentCount
      }
      expected {
        date
        amount
        paymentCount
      }
    }
  }
`

export type MismatchKind =
  "NOT_SETTLED" | "PAYOUT_FAILED" | "AMOUNT_DIFFERS" | "NO_ORDER"

export interface Mismatch {
  kind: MismatchKind
  reference: string
  tickets: string[]
  orderAmount: number
  settledAmount: number
}

export interface ReconciliationDay {
  date: string
  paymentCount: number
  paidAmount: number
  settledAmount: number
  fees: number
  waitingAmount: number
  mismatches: Mismatch[]
}

export const RECONCILIATION: TypedDocumentNode<{
  paymentReconciliation: ReconciliationDay[]
}> = gql`
  query PaymentReconciliation($days: Int!) {
    paymentReconciliation(days: $days) {
      date
      paymentCount
      paidAmount
      settledAmount
      fees
      waitingAmount
      mismatches {
        kind
        reference
        tickets
        orderAmount
        settledAmount
      }
    }
  }
`

/** A plain date such as 2027-02-03, which has no time zone to shift it. */
export function formatDay(date: string, locale: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  })
}

export function formatWhen(value: string, locale: string) {
  return new Date(value).toLocaleString(locale, {
    timeZone: "Africa/Accra",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

type Translate = (text: string) => string

/** What a receipt says, in order. Rows with nothing to say are left out. */
export function receiptRows(
  payment: LedgerPayment,
  t: Translate,
  locale: string
): Array<[string, string]> {
  const rows: Array<[string, string | null]> = [
    [t("Amount"), formatMoney(payment.amount)],
    [
      t("Part of a payment of"),
      payment.wholeAmount === null ? null : formatMoney(payment.wholeAmount),
    ],
    [t("Status"), t(statusLabels[payment.status])],
    [t("Date"), formatWhen(payment.at, locale)],
    [t("Order"), payment.tickets],
    [t("Method"), t(methodLabels[payment.method])],
    [t("Network"), payment.network && networkNames[payment.network]],
    [t("Transaction ID"), payment.transactionId],
    [t("Transaction ID ends in"), payment.transactionIdSuffix],
    [t("Reference"), payment.reference],
  ]
  return rows.filter((row): row is [string, string] => Boolean(row[1]))
}

export function receiptText(
  restaurant: string,
  payment: LedgerPayment,
  t: Translate,
  locale: string
) {
  return [
    `${restaurant} · ${t("Payment receipt")}`,
    ...receiptRows(payment, t, locale).map(
      ([label, value]) => `${label}: ${value}`
    ),
  ].join("\n")
}
