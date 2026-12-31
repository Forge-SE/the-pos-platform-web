import { useEffect, useState } from "react"
import { useMutation } from "@apollo/client/react"
import { Link } from "@tanstack/react-router"
import {
  CheckCircleIcon,
  CircleNotchIcon,
  XCircleIcon,
} from "@phosphor-icons/react"

import { useGuestLanguage } from "@/features/guest/guest-language"
import { errorMessage } from "@/features/guest/guest-sheet"
import { clearStoredBasket } from "@/features/guest/hall-basket"
import { CONFIRM_HALL_PAYMENT } from "@/features/guest/hall-operations"
import type { HallPart, HallPayment } from "@/features/guest/hall-operations"
import { formatMoney } from "@/features/guest/money"
import { OrderParts } from "@/features/guest/order-parts"
import { progressCopy } from "@/features/guest/order-progress"
import { ProgressBar } from "@/features/guest/order-tracker"
import { recallPointToken } from "@/features/guest/use-guest-session"
import { useGuestTheme } from "@/features/guest/use-guest-theme"

const CHECK_EVERY_MS = 3_000
const SLOW_AFTER = 20
const CHECK_SLOWLY_EVERY_MS = 15_000
const FOLLOW_EVERY_MS = 10_000
const GIVE_UP_AFTER = 80

/** Nothing more will change for this vendor's part. */
const finished = (part: HallPart) =>
  part.status === "REFUND_DUE" ||
  part.status === "REFUNDED" ||
  part.order?.status === "COMPLETED" ||
  part.order?.status === "CANCELLED"

/** When to ask again, or null once there is nothing left to follow. */
export function nextCheck(payment: HallPayment | null, attempts: number) {
  if (attempts === 0) return 0
  if (payment?.status === "FAILED") return null
  if (payment?.status === "PAID")
    return payment.parts.every(finished) ? null : FOLLOW_EVERY_MS
  if (attempts >= GIVE_UP_AFTER) return null
  return attempts < SLOW_AFTER ? CHECK_EVERY_MS : CHECK_SLOWLY_EVERY_MS
}

/**
 * Where Paystack sends a food hall's guest back. Confirms the one payment,
 * then follows each vendor's order.
 */
export function HallPaidScreen({
  slug,
  reference,
}: {
  slug: string
  reference: string | undefined
}) {
  const { t } = useGuestLanguage()
  useGuestTheme(slug)
  const [payment, setPayment] = useState<HallPayment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempts, setAttempts] = useState(0)
  const [confirm] = useMutation(CONFIRM_HALL_PAYMENT)
  const token = recallPointToken(slug)

  useEffect(() => {
    const wait = nextCheck(payment, attempts)
    if (!reference || wait === null) return
    const timer = setTimeout(() => {
      confirm({ variables: { reference } })
        .then(({ data }) => {
          if (!data) return
          setError(null)
          setPayment(data.confirmHallPayment)
        })
        .catch((failure: unknown) => setError(errorMessage(failure)))
        .finally(() => setAttempts((count) => count + 1))
    }, wait)
    return () => clearTimeout(timer)
  }, [reference, payment, attempts, confirm])

  const paid = payment?.status === "PAID"
  // It was paid for: don't offer the same items again.
  useEffect(() => {
    if (paid) clearStoredBasket(slug)
  }, [paid, slug])

  const failed = !reference || payment?.status === "FAILED"
  const slow =
    !paid && !failed && (attempts >= SLOW_AFTER || (error && attempts >= 3))

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-white px-6 pt-16 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-1 flex-col items-center pb-6 text-center">
        {paid ? (
          <CheckCircleIcon
            weight="fill"
            className="motion-success size-16 text-emerald-500"
          />
        ) : failed ? (
          <XCircleIcon weight="fill" className="size-16 text-red-500" />
        ) : (
          <CircleNotchIcon className="size-16 animate-spin text-neutral-300 motion-reduce:animate-none" />
        )}
        <h1 className="mt-5 font-heading text-2xl font-bold">
          {paid
            ? t("Payment received")
            : !reference
              ? t("No payment to check")
              : failed
                ? t("Payment didn't go through")
                : slow
                  ? t("Still confirming your payment")
                  : t("Confirming your payment…")}
        </h1>
        <p className="mt-2 text-neutral-500">
          {paid
            ? t("{amount} paid.", {
                amount: formatMoney(payment.amount, payment.currency),
              })
            : !reference
              ? t("Open the menu and try again.")
              : failed
                ? t("You haven't been charged. Go back and try again.")
                : slow
                  ? t(
                      "If you approved the prompt on your phone, don't pay again. Keep this page open, or ask staff."
                    )
                  : t("Approve the prompt on your phone if you haven't yet.")}
        </p>

        {paid ? (
          <ul className="mt-8 w-full space-y-3 text-left">
            {payment.parts.map((part) => (
              <VendorOrder
                key={part.id}
                part={part}
                currency={payment.currency}
              />
            ))}
          </ul>
        ) : null}
      </div>
      <Link
        to="/r/$slug"
        params={{ slug }}
        search={token ? { t: token } : {}}
        className="inline-flex h-12 w-full items-center justify-center rounded-full bg-guest-accent px-5 text-[15px] font-semibold text-guest-on-accent transition active:scale-[0.98]"
      >
        {t("Back to the vendors")}
      </Link>
    </div>
  )
}

function VendorOrder({ part, currency }: { part: HallPart; currency: string }) {
  const { t, menuText } = useGuestLanguage()
  const { order } = part
  const amount = formatMoney(part.amount, currency)
  return (
    <li className="rounded-3xl bg-neutral-50 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-bold">{part.vendor}</h2>
        {order ? (
          <span className="font-heading text-2xl font-bold">
            #{order.ticketNumber}
          </span>
        ) : null}
      </div>
      {part.status === "REFUND_DUE" ? (
        <p role="status" className="mt-2 text-sm font-semibold text-amber-800">
          {t(
            "{name} couldn't take this order. You are owed {amount} back. Ask staff here if it hasn't arrived.",
            { name: part.vendor, amount }
          )}
        </p>
      ) : part.status === "REFUNDED" ? (
        <p role="status" className="mt-2 text-sm text-neutral-600">
          {t(
            "{name} couldn't take this order. {amount} was sent back to you.",
            { name: part.vendor, amount }
          )}
        </p>
      ) : order ? (
        <>
          <p className="mt-2 mb-3 font-semibold">
            {t(progressCopy(order).title)}
          </p>
          <ProgressBar order={order} />
          <p className="mt-2.5 text-sm text-neutral-500">
            {t(progressCopy(order).detail)}
          </p>
          <OrderParts order={order} className="mt-3 text-neutral-600" />
          <ul className="mt-4 space-y-1 text-sm text-neutral-600">
            {order.items.map((item, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>
                  {item.quantity}× {menuText(item.name)}
                </span>
                <span>{formatMoney(item.lineTotal, currency)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-2 text-sm text-neutral-500">
          {t("Sending your order to {name}…", { name: part.vendor })}
        </p>
      )}
    </li>
  )
}
