import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"

import {
  INVOICE_FIELDS,
  SUBSCRIPTION_FIELDS,
} from "@/features/subscriptions/model"
import type {
  BillingInterval,
  Invoice,
  Plan,
  Subscription,
} from "@/features/subscriptions/model"
import { opsAuthContext } from "@/lib/ops-token"
import { FEATURES } from "@/lib/plan-access"
import type { PlanFeature } from "@/lib/plan-access"

export interface OpsPlan extends Plan {
  amount: number
  interval: BillingInterval
  active: boolean
  isTrialPlan: boolean
}

export interface OpsSubscription extends Omit<Subscription, "customPrice"> {
  restaurantId: string
  restaurantName: string
  customPrice: { amount: number; endsAt: string | null; reason: string } | null
}

export interface OpsInvoice extends Invoice {
  attemptCount: number
  paymentNote: string | null
}

export interface RestaurantFeature {
  feature: PlanFeature
  enabled: boolean
  onPlan: boolean
  override: {
    enabled: boolean
    reason: string
    endsAt: string | null
    changedByName: string | null
  } | null
}

export const OPS_PLAN_FIELDS = `
  id name description amount interval active isTrialPlan disabledFeatures
  prices { interval amount }
`

export const OPS_SUBSCRIPTION_FIELDS = `
  ${SUBSCRIPTION_FIELDS}
  restaurantId restaurantName
  customPrice { reason }
`

const FEATURE_FIELDS = `
  feature enabled onPlan
  override { enabled reason endsAt changedByName }
`

export const OPS_PLANS: TypedDocumentNode<{
  platformSubscriptionPlans: OpsPlan[]
}> = gql`
  query PlatformSubscriptionPlans {
    platformSubscriptionPlans { ${OPS_PLAN_FIELDS} }
  }
`

export const OPS_SUBSCRIPTIONS: TypedDocumentNode<{
  platformRestaurantSubscriptions: OpsSubscription[]
}> = gql`
  query PlatformRestaurantSubscriptions {
    platformRestaurantSubscriptions { ${OPS_SUBSCRIPTION_FIELDS} }
  }
`

export const OPS_RESTAURANT_BILLING: TypedDocumentNode<
  {
    platformRestaurantSubscription:
      (OpsSubscription & { invoices: OpsInvoice[] }) | null
    platformRestaurantFeatures: RestaurantFeature[]
  },
  { restaurantId: string }
> = gql`
  query PlatformRestaurantBilling($restaurantId: ID!) {
    platformRestaurantSubscription(restaurantId: $restaurantId) {
      ${OPS_SUBSCRIPTION_FIELDS}
      invoices(limit: 24) { ${INVOICE_FIELDS} attemptCount paymentNote }
    }
    platformRestaurantFeatures(restaurantId: $restaurantId) { ${FEATURE_FIELDS} }
  }
`

export const CREATE_PLAN = gql`
  mutation PlatformCreateSubscriptionPlan($input: SubscriptionPlanInput!) {
    platformCreateSubscriptionPlan(input: $input) { ${OPS_PLAN_FIELDS} }
  }
`

export const UPDATE_PLAN = gql`
  mutation PlatformUpdateSubscriptionPlan($id: ID!, $input: SubscriptionPlanInput!) {
    platformUpdateSubscriptionPlan(id: $id, input: $input) { ${OPS_PLAN_FIELDS} }
  }
`

export const SET_PLAN_FEATURES = gql`
  mutation PlatformSetPlanFeatures(
    $planId: ID!
    $disabledFeatures: [PlanFeature!]!
  ) {
    platformSetPlanFeatures(
      planId: $planId
      disabledFeatures: $disabledFeatures
    ) {
      id
      disabledFeatures
    }
  }
`

export const APPLY_PLAN_PRICE: TypedDocumentNode<
  { platformApplyPlanPrice: number },
  { planId: string }
> = gql`
  mutation PlatformApplyPlanPrice($planId: ID!) {
    platformApplyPlanPrice(planId: $planId)
  }
`

export const ASSIGN_PLAN = gql`
  mutation PlatformAssignPlan($input: AssignPlanInput!) {
    platformAssignPlan(input: $input) { ${OPS_SUBSCRIPTION_FIELDS} }
  }
`

export const SET_CUSTOM_PRICE = gql`
  mutation PlatformSetCustomPrice($restaurantId: ID!, $input: CustomPriceInput) {
    platformSetCustomPrice(restaurantId: $restaurantId, input: $input) {
      ${OPS_SUBSCRIPTION_FIELDS}
    }
  }
`

export const SET_NEXT_PAYMENT = gql`
  mutation PlatformSetNextPayment($restaurantId: ID!, $date: String!) {
    platformSetNextPayment(restaurantId: $restaurantId, date: $date) {
      ${OPS_SUBSCRIPTION_FIELDS}
    }
  }
`

export const CANCEL_SUBSCRIPTION = gql`
  mutation PlatformCancelSubscription($restaurantId: ID!, $immediately: Boolean) {
    platformCancelSubscription(
      restaurantId: $restaurantId
      immediately: $immediately
    ) { ${OPS_SUBSCRIPTION_FIELDS} }
  }
`

export const RESUME_SUBSCRIPTION = gql`
  mutation PlatformResumeSubscription($restaurantId: ID!) {
    platformResumeSubscription(restaurantId: $restaurantId) {
      ${OPS_SUBSCRIPTION_FIELDS}
    }
  }
`

export const SEND_PAYMENT_LINK = gql`
  mutation PlatformSendPaymentLink($restaurantId: ID!) {
    platformSendPaymentLink(restaurantId: $restaurantId) {
      ${OPS_SUBSCRIPTION_FIELDS}
    }
  }
`

export type ChargeOutcome = "CHARGED" | "FAILED" | "UNCLEAR" | "SKIPPED"

export const RETRY_CHARGE: TypedDocumentNode<
  { platformRetrySubscriptionCharge: ChargeOutcome },
  { restaurantId: string }
> = gql`
  mutation PlatformRetrySubscriptionCharge($restaurantId: ID!) {
    platformRetrySubscriptionCharge(restaurantId: $restaurantId)
  }
`

export const RECORD_PAYMENT = gql`
  mutation PlatformRecordSubscriptionPayment(
    $restaurantId: ID!
    $note: String!
    $paidAt: String
  ) {
    platformRecordSubscriptionPayment(
      restaurantId: $restaurantId
      note: $note
      paidAt: $paidAt
    ) { ${OPS_SUBSCRIPTION_FIELDS} }
  }
`

export const SET_RESTAURANT_FEATURE = gql`
  mutation PlatformSetRestaurantFeature(
    $restaurantId: ID!
    $feature: PlanFeature!
    $enabled: Boolean
    $reason: String
    $endsAt: String
  ) {
    platformSetRestaurantFeature(
      restaurantId: $restaurantId
      feature: $feature
      enabled: $enabled
      reason: $reason
      endsAt: $endsAt
    ) { ${FEATURE_FIELDS} }
  }
`

const OPS_ROLE: TypedDocumentNode<{
  platformMe: { id: string; role: "ADMIN" | "MEMBER" }
}> = gql`
  query PlatformBillingRole {
    platformMe {
      id
      role
    }
  }
`

/** Only ops admins may change plans, prices and features; the API enforces it. */
export function useOpsAdmin() {
  const { data } = useQuery(OPS_ROLE, { context: opsAuthContext() })
  return data?.platformMe.role === "ADMIN"
}

const STARTER: PlanFeature[] = ["DISCOUNTS", "TILL_MOMO", "OFFLINE_SELLING"]

/** Starting points for a new plan. Every feature can still be switched after. */
export const FEATURE_PRESETS: Array<{
  label: string
  disabled: PlanFeature[]
}> = [
  {
    label: "Starter",
    disabled: FEATURES.filter((feature) => !STARTER.includes(feature)),
  },
  { label: "Growth", disabled: ["PHONE_ORDERING"] },
  { label: "Everything", disabled: [] },
]

/** "Until 31 March" includes 31 March. */
export function endOfDay(date: string) {
  return date ? `${date}T23:59:59Z` : null
}

export function toDateInput(value: string | null) {
  return value ? value.slice(0, 10) : ""
}
