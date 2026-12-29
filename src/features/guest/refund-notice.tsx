import { useState } from "react"
import { useQuery } from "@apollo/client/react"

import {
  guestText,
  inEnglish,
  useGuestLanguage,
} from "@/features/guest/guest-language"
import type { Translate } from "@/features/guest/guest-language"
import { formatMoney } from "@/features/guest/money"
import { MY_REFUND_DUE } from "@/features/guest/operations"
import type { GuestPayment } from "@/features/guest/operations"

const HIDDEN_KEY = "ovaal.guest.hiddenRefund"

export const REFUND_TITLE = guestText("Payment received, but no order placed")

export function refundText(
  { amount, currency }: Pick<GuestPayment, "amount" | "currency">,
  t: Translate = inEnglish
) {
  return t(
    "We received {amount}, but your order couldn't be placed. Please speak to staff for a refund.",
    { amount: formatMoney(amount, currency) }
  )
}

function hiddenRefund() {
  try {
    return window.localStorage.getItem(HIDDEN_KEY)
  } catch {
    return null
  }
}

/** On the menu, for a guest whose paid order was refused. */
export function RefundNotice({ slug }: { slug: string }) {
  const { t } = useGuestLanguage()
  const [hidden, setHidden] = useState(hiddenRefund)
  const payment = useQuery(MY_REFUND_DUE, {
    variables: { slug },
    fetchPolicy: "network-only",
    pollInterval: 30_000,
  }).data?.myRefundDue
  if (!payment || payment.id === hidden) return null
  return (
    <div
      role="status"
      className="mt-4 flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950"
    >
      <p className="flex-1">
        <span className="block font-semibold">{t(REFUND_TITLE)}</span>
        {refundText(payment, t)}
      </p>
      <button
        type="button"
        className="text-xs font-semibold"
        onClick={() => {
          setHidden(payment.id)
          try {
            window.localStorage.setItem(HIDDEN_KEY, payment.id)
          } catch {
            // Storage unavailable; it comes back on the next visit.
          }
        }}
      >
        {t("Hide")}
      </button>
    </div>
  )
}
