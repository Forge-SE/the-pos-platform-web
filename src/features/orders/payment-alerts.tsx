import { useEffect, useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useSubscription } from "@apollo/client/react"
import { CoinsIcon, XIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { formatMoney } from "@/features/menu/model"
import { cooks, sells } from "@/lib/roles"
import { useSessionProfile } from "@/lib/use-session-profile"
import { networkNames } from "./payment-state"
import type { MomoProof } from "./payment-state-model"
import { playPaymentChime, soundsOn } from "./station-chime"

/** Long enough to read from across a kitchen. */
export const BANNER_MS = 12_000
const MAX_BANNERS = 3

const PAYMENT_RECEIVED = gql`
  subscription PaymentReceived {
    paymentReceived {
      reference
      transactionId
      network
      card
      amount
      orders {
        id
        ticketNumber
      }
    }
  }
`

export interface ReceivedPayment {
  reference: string
  transactionId: string | null
  network: MomoProof["network"]
  card?: boolean | null
  amount: number
  orders: Array<{ id: string; ticketNumber: string }>
}

/**
 * Tells the till and the kitchen that money arrived, once for each payment.
 * The server sends this only when a payment is confirmed, so opening the page
 * or reconnecting never brings back an old one.
 */
export function PaymentAlerts() {
  const { t } = useLanguage()
  const profile = useSessionProfile()
  const [shown, setShown] = useState<ReceivedPayment[]>([])
  const seen = useRef(new Set<string>())

  useSubscription<{ paymentReceived: ReceivedPayment }>(PAYMENT_RECEIVED, {
    skip: !sells(profile) && !cooks(profile),
    onData({ data }) {
      const payment = data.data?.paymentReceived
      if (!payment || seen.current.has(payment.reference)) return
      seen.current.add(payment.reference)
      if (soundsOn()) playPaymentChime()
      setShown((current) => [payment, ...current].slice(0, MAX_BANNERS))
    },
  })

  const dismiss = (reference: string) =>
    setShown((current) =>
      current.filter((payment) => payment.reference !== reference)
    )

  return (
    // Always on the page: screen readers only announce changes inside a live
    // region that was already there.
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      aria-label={t("Payments received")}
      // Above the pop-up messages on larger screens. At the top it hid the Bag button.
      className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4 sm:top-auto sm:right-4 sm:bottom-28 sm:left-auto sm:w-96 sm:px-0"
    >
      {shown.map((payment) => (
        <PaymentBanner
          key={payment.reference}
          payment={payment}
          onDismiss={dismiss}
        />
      ))}
    </div>
  )
}

function PaymentBanner({
  payment,
  onDismiss,
}: {
  payment: ReceivedPayment
  onDismiss: (reference: string) => void
}) {
  const { t } = useLanguage()
  const latest = useRef(onDismiss)
  useEffect(() => {
    latest.current = onDismiss
  })
  useEffect(() => {
    const timer = window.setTimeout(
      () => latest.current(payment.reference),
      BANNER_MS
    )
    return () => window.clearTimeout(timer)
  }, [payment.reference])

  const tickets = payment.orders.map((order) => order.ticketNumber).join(", ")
  return (
    <div className="motion-enter pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border border-success-foreground/25 bg-success p-4 text-success-foreground shadow-xl">
      <CoinsIcon
        aria-hidden="true"
        weight="fill"
        className="mt-0.5 size-6 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold tabular-nums">
          {t("Payment received")} · {formatMoney(payment.amount)}
        </p>
        <p className="mt-0.5 text-sm font-medium">
          {t(payment.orders.length > 1 ? "Orders" : "Order")} {tickets} ·{" "}
          {payment.card
            ? t("Card")
            : payment.network
              ? `${networkNames[payment.network]} MoMo`
              : "MoMo"}
        </p>
        <p className="mt-0.5 text-xs break-all">
          {t("Reference")}: {payment.transactionId ?? payment.reference}
        </p>
      </div>
      <button
        type="button"
        aria-label={t("Dismiss payment alert")}
        className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-success-foreground/10 focus-visible:outline-2 focus-visible:outline-current"
        onClick={() => onDismiss(payment.reference)}
      >
        <XIcon aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}
