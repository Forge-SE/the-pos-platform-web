import { useCallback } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"

import type { AccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import { manages } from "@/lib/roles"

/** Same list as the API's PlanFeature. */
export const FEATURES = [
  "DISCOUNTS",
  "INVENTORY",
  "TILL_MOMO",
  "OFFLINE_SELLING",
  "FLOOR_PLAN",
  "QR_TABLE_ORDERING",
  "QR_WALK_IN_ORDERING",
  "CUSTOMERS",
  "ORDER_READY_SMS",
  "OFFER_TEXTS",
  "PERFORMANCE",
  "DAILY_EMAIL",
  "ACCOUNTANT_EXPORT",
  "STAFF_PERMISSIONS",
  "PHONE_ORDERING",
] as const

export type PlanFeature = (typeof FEATURES)[number]

export const PLAN_ACCESS: TypedDocumentNode<{
  myPlanAccess: { features: PlanFeature[]; restricted: boolean }
}> = gql`
  query MyPlanAccess {
    myPlanAccess {
      features
      restricted
    }
  }
`

/** Screens that need a feature; any one listed is enough. */
const PAGE_FEATURES: Partial<Record<string, readonly PlanFeature[]>> = {
  "/tables": ["FLOOR_PLAN", "QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING"],
  "/inventory": ["INVENTORY"],
  "/customers": ["CUSTOMERS"],
  "/offers": ["OFFER_TEXTS"],
  "/discounts": ["DISCOUNTS"],
  "/performance": ["PERFORMANCE"],
}

export function pageFeatures(pathname: string) {
  return PAGE_FEATURES[pathname]
}

/** Who can open billing: the same people who can open Settings. */
export function canManagePlan(profile: AccessTokenProfile | null) {
  return manages(profile) && hasPermission(profile, "SETTINGS_MANAGE")
}

export type HasFeature = (...anyOf: PlanFeature[]) => boolean

/**
 * What the restaurant's plan includes right now. Everything counts as included
 * until the answer arrives, or if it can't be loaded: the API does the
 * refusing, so a slow connection never hides something they pay for. The main
 * layout keeps it fresh; other screens read it from the cache.
 */
export function usePlanAccess(options: { pollInterval?: number } = {}) {
  const { data } = useQuery(PLAN_ACCESS, {
    notifyOnNetworkStatusChange: false,
    ...options,
  })
  const access = data?.myPlanAccess
  const has = useCallback<HasFeature>(
    (...anyOf) =>
      !access || anyOf.some((feature) => access.features.includes(feature)),
    [access]
  )
  return {
    has,
    restricted: access?.restricted ?? false,
    /** False until the plan has loaded. */
    known: Boolean(access),
  }
}
