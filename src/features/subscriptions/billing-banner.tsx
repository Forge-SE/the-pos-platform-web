import { useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { formatMoney } from "@/features/menu/model"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { canManagePlan } from "@/lib/plan-access"
import { POLL_INTERVAL } from "@/lib/polling"
import { useUrlState } from "@/lib/url-state"
import { fill, formatDay, MY_SUBSCRIPTION } from "./model"
import type { Subscription } from "./model"

const DAY_MS = 86_400_000
/** Tell a restaurant with no saved card this long before its trial ends. */
const TRIAL_NOTICE_DAYS = 3

export interface BillingNotice {
  message: string
  action: string
  urgent: boolean
  amount?: number
  date?: string | null
}

/** What, if anything, whoever pays the bill needs to be told right now. */
export function billingNotice(
  subscription: Subscription | null | undefined,
  now = Date.now()
): BillingNotice | null {
  if (!subscription?.billedByOvaal) return null
  const { status, card, nextPaymentAt, graceEndsAt } = subscription
  const amount = subscription.openInvoice?.amount ?? subscription.price
  if (status === "PAST_DUE") {
    const over = graceEndsAt != null && Date.parse(graceEndsAt) <= now
    return {
      message: over
        ? "Your plan's features are off until you pay {amount}. You can still take orders and cash."
        : "Your Ovaal payment of {amount} is overdue. Pay by {date} to keep your plan's features on.",
      action: "Pay now",
      urgent: over,
      amount,
      date: graceEndsAt,
    }
  }
  if (status === "PENDING")
    return {
      message: "Finish paying {amount} to start your plan.",
      action: "Finish payment",
      urgent: false,
      amount,
    }
  if (status === "CANCELLED")
    return {
      message: "Your Ovaal plan has ended. You can still take orders and cash.",
      action: "Choose a plan",
      urgent: false,
    }
  if (
    status === "TRIAL" &&
    !card &&
    subscription.price > 0 &&
    !subscription.cancelAtPeriodEnd &&
    nextPaymentAt &&
    Date.parse(nextPaymentAt) - now <= TRIAL_NOTICE_DAYS * DAY_MS
  )
    return {
      message:
        "Your free trial ends on {date}. Save a card now to carry on without a break.",
      action: "Save a card",
      urgent: false,
      date: nextPaymentAt,
    }
  return null
}

export function BillingBanner() {
  const { t, locale } = useLanguage()
  const canManage = canManagePlan(getAccessTokenProfile())
  const [settings, setSettings] = useUrlState("settings")
  const { data } = useQuery(MY_SUBSCRIPTION, {
    skip: !canManage,
    pollInterval: POLL_INTERVAL.FALLBACK,
    notifyOnNetworkStatusChange: false,
  })
  const notice = canManage ? billingNotice(data?.mySubscription) : null
  // The billing screen says all of this itself.
  if (!notice || settings === "subscription") return null
  return (
    <div
      role="status"
      className={`px-4 py-2.5 text-center text-sm ${notice.urgent ? "bg-destructive text-white" : "bg-warning text-warning-foreground"}`}
    >
      {fill(t(notice.message), {
        amount: formatMoney(notice.amount ?? 0),
        date: formatDay(notice.date ?? null, locale),
      })}{" "}
      <button
        type="button"
        onClick={() => setSettings("subscription")}
        className="font-semibold underline underline-offset-4"
      >
        {t(notice.action)}
      </button>
    </div>
  )
}
