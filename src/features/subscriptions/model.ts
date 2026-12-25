import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import { formatMoney } from "@/features/menu/model"
import type { StatusTone } from "@/components/ui/status-badge"
import type { PlanFeature } from "@/lib/plan-access"

export const INTERVALS = ["monthly", "quarterly", "annually"] as const
export type BillingInterval = (typeof INTERVALS)[number]

export interface PlanPrice {
  interval: BillingInterval
  amount: number
}

export interface Plan {
  id: string
  name: string
  description: string | null
  prices: PlanPrice[]
  disabledFeatures: PlanFeature[]
}

export interface Invoice {
  id: string
  number: number
  planName: string
  status: "OPEN" | "PAID" | "VOID"
  periodStart: string
  periodEnd: string
  priceAmount: number
  credit: number
  amount: number
  dueAt: string
  nextAttemptAt: string | null
  paidAt: string | null
  paidVia: string | null
}

export type SubscriptionStatus =
  "TRIAL" | "PENDING" | "ACTIVE" | "PAST_DUE" | "CANCELLED"

export interface Subscription {
  id: string
  status: SubscriptionStatus
  billedByOvaal: boolean
  billingEmail: string | null
  billingPhone: string | null
  lastPaidAt: string | null
  nextPaymentAt: string | null
  interval: BillingInterval
  /** For every branch the plan pays for. */
  price: number
  pricePerBranch: number
  branchCount: number
  standardPrice: number
  customPrice: { amount: number; endsAt: string | null } | null
  creditBalance: number
  card: {
    brand: string | null
    last4: string | null
    expMonth: string | null
    expYear: string | null
  } | null
  graceEndsAt: string | null
  cancelAtPeriodEnd: boolean
  plan: { id: string; name: string }
  pendingPlan: { id: string; name: string } | null
  openInvoice: Invoice | null
}

export const INVOICE_FIELDS = `
  id number planName status periodStart periodEnd priceAmount credit amount
  dueAt nextAttemptAt paidAt paidVia
`

export const SUBSCRIPTION_FIELDS = `
  id status billedByOvaal billingEmail billingPhone lastPaidAt nextPaymentAt
  interval price pricePerBranch branchCount standardPrice creditBalance graceEndsAt cancelAtPeriodEnd
  customPrice { amount endsAt }
  card { brand last4 expMonth expYear }
  plan { id name }
  pendingPlan { id name }
  openInvoice { ${INVOICE_FIELDS} }
`

/** Shared by the banner and the billing screen through the cache. */
export const MY_SUBSCRIPTION: TypedDocumentNode<{
  mySubscription: Subscription | null
}> = gql`
  query MySubscription {
    mySubscription { ${SUBSCRIPTION_FIELDS} }
  }
`

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIAL: "Free trial",
  PENDING: "Payment needed",
  ACTIVE: "Active",
  PAST_DUE: "Past due",
  CANCELLED: "Cancelled",
}

export const STATUS_TONE: Record<SubscriptionStatus, StatusTone> = {
  TRIAL: "info",
  PENDING: "warning",
  ACTIVE: "success",
  PAST_DUE: "destructive",
  CANCELLED: "neutral",
}

export const INTERVAL_LABEL: Record<BillingInterval, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  annually: "Yearly",
}

export const INTERVAL_UNIT: Record<BillingInterval, string> = {
  monthly: "month",
  quarterly: "quarter",
  annually: "year",
}

export const PAID_VIA: Partial<Record<string, string>> = {
  CARD: "Card",
  MOBILE_MONEY: "Mobile money",
  PAYSTACK: "Paystack",
  CREDIT: "Credit",
  RECORDED: "Paid to Ovaal",
}

/** A price of zero is an agreed free plan, not a missing price. */
export function priceLabel(amount: number, free = "Free") {
  return amount === 0 ? free : formatMoney(amount)
}

export function formatDay(value: string | null, locale = "en-GH") {
  if (!value) return "—"
  return new Date(value).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

/** Puts values into a translated sentence: fill("Pay {amount}", { amount }). */
export function fill(text: string, values: Partial<Record<string, string>>) {
  return text.replace(
    /\{(\w+)\}/g,
    (match, key: string) => values[key] ?? match
  )
}
