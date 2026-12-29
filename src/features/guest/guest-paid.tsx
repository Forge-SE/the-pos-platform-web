import { OrderParts } from "./order-parts"
import { MotionValue } from "@/components/motion/motion-value"
import { useEffect, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { Link } from "@tanstack/react-router"
import {
  CheckCircleIcon,
  CircleNotchIcon,
  WarningCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react"

import {
  useGuestLanguage,
  useMenuLanguage,
} from "@/features/guest/guest-language"
import { AtNotice } from "@/features/guest/at-notice"
import { clearStoredCart } from "@/features/guest/cart"
import { errorMessage } from "@/features/guest/guest-sheet"
import { REFUND_TITLE, refundText } from "@/features/guest/refund-notice"
import { BillProgress } from "@/features/guest/bill-progress"
import { RateVisit } from "@/features/guest/rate-visit"
import { formatMoney } from "@/features/guest/money"
import { PaidArt } from "@/features/guest/split-art"
import { useTableLive } from "@/features/guest/use-table-live"
import { progressCopy } from "@/features/guest/order-progress"
import { ProgressBar } from "@/features/guest/order-tracker"
import {
  CONFIRM_GUEST_PAYMENT,
  GUEST_ORDER_BILL,
  GUEST_VENUE,
  MY_GUEST_ORDER,
  MY_TABLE_BILL,
} from "@/features/guest/operations"
import type { GuestBill, GuestPayment } from "@/features/guest/operations"
import { useGuestTheme } from "@/features/guest/use-guest-theme"
import {
  recallBill,
  recallPointToken,
} from "@/features/guest/use-guest-session"

const CHECK_EVERY_MS = 3_000
const SLOW_AFTER = 20
/** Then less often: a refused order is settled a few minutes after paying. */
const CHECK_SLOWLY_EVERY_MS = 15_000
const GIVE_UP_AFTER = 80

/**
 * Where Paystack sends the guest back. Confirms the payment with the API
 * (which verifies it with Paystack), then shows the order's progress.
 */
export function GuestPaidScreen({
  slug,
  reference,
}: {
  slug: string
  reference: string | undefined
}) {
  const { t, menuText } = useGuestLanguage()
  useMenuLanguage(slug)
  const [payment, setPayment] = useState<GuestPayment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempts, setAttempts] = useState(0)
  const [confirm] = useMutation(CONFIRM_GUEST_PAYMENT)
  const token = recallPointToken(slug)
  const billCode = payment?.scope === "ORDER" ? recallBill(slug) : undefined
  useGuestTheme(slug)

  useEffect(() => {
    if (!reference) return
    if (payment && payment.status !== "PENDING") return
    if (attempts >= GIVE_UP_AFTER) return
    const timer = setTimeout(
      () => {
        confirm({ variables: { reference } })
          .then(({ data }) => {
            if (!data) return
            setPayment(data.confirmGuestPayment)
            // The cart was paid for: don't offer the same items again.
            if (
              (data.confirmGuestPayment.status === "SUCCESS" ||
                data.confirmGuestPayment.status === "REFUND_DUE") &&
              data.confirmGuestPayment.scope === "CHECKOUT"
            )
              clearStoredCart(slug)
          })
          .catch((failure: unknown) => setError(errorMessage(failure)))
          .finally(() => setAttempts((count) => count + 1))
      },
      attempts === 0
        ? 0
        : attempts < SLOW_AFTER
          ? CHECK_EVERY_MS
          : CHECK_SLOWLY_EVERY_MS
    )
    return () => clearTimeout(timer)
  }, [reference, payment, attempts, confirm, slug])

  const order = useQuery(MY_GUEST_ORDER, {
    variables: { id: payment?.orderId ?? "" },
    skip: !payment?.orderId,
    pollInterval: 10_000,
  }).data?.myGuestOrder

  // Walk-ins pay before they eat, so they are asked once it is ready.
  const served =
    payment?.scope !== "CHECKOUT" ||
    order?.status === "READY" ||
    order?.status === "COMPLETED"

  const back = billCode ? (
    <Link
      to="/pay"
      search={{ b: billCode }}
      className="inline-flex h-12 w-full items-center justify-center rounded-full bg-guest-accent px-5 text-[15px] font-semibold text-guest-on-accent transition active:scale-[0.98]"
    >
      {t("Back to the bill")}
    </Link>
  ) : (
    <Link
      to="/r/$slug"
      params={{ slug }}
      search={token ? { t: token } : {}}
      className="inline-flex h-12 w-full items-center justify-center rounded-full bg-guest-accent px-5 text-[15px] font-semibold text-guest-on-accent transition active:scale-[0.98]"
    >
      {t("Back to the menu")}
    </Link>
  )

  const status = !reference
    ? "missing"
    : payment?.status === "SUCCESS"
      ? "paid"
      : payment?.status === "FAILED"
        ? "failed"
        : payment?.status === "REFUND_DUE"
          ? "refund"
          : attempts >= SLOW_AFTER || (error && attempts >= 3)
            ? "slow"
            : "checking"

  // An AT payer whose code never came ends up here.
  const venue = useQuery(GUEST_VENUE, {
    variables: { slug, token },
    skip: status !== "failed" && status !== "slow",
  }).data?.guestVenue

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-white px-6 pt-16 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-1 flex-col items-center pb-6 text-center">
        {status === "paid" ? (
          <CheckCircleIcon
            weight="fill"
            className="motion-success size-16 text-emerald-500"
          />
        ) : status === "refund" ? (
          <WarningCircleIcon weight="fill" className="size-16 text-amber-500" />
        ) : status === "failed" || status === "missing" ? (
          <XCircleIcon
            weight="fill"
            className="motion-shake size-16 text-red-500"
          />
        ) : (
          <CircleNotchIcon className="size-16 animate-spin text-neutral-300 motion-reduce:animate-none" />
        )}
        <h1
          key={status}
          className="motion-enter mt-5 font-heading text-2xl font-bold"
        >
          {status === "paid"
            ? t("Payment received")
            : status === "refund"
              ? t(REFUND_TITLE)
              : status === "failed"
                ? t("Payment didn't go through")
                : status === "missing"
                  ? t("No payment to check")
                  : status === "slow"
                    ? t("Still confirming your payment")
                    : t("Confirming your payment…")}
        </h1>
        <p className="mt-2 text-neutral-500">
          {status === "paid" && payment
            ? `${
                payment.tip > 0
                  ? t("{amount} paid, including a {tip} tip.", {
                      amount: formatMoney(payment.amount, payment.currency),
                      tip: formatMoney(payment.tip, payment.currency),
                    })
                  : t("{amount} paid.", {
                      amount: formatMoney(payment.amount, payment.currency),
                    })
              } ${
                payment.scope === "CHECKOUT"
                  ? t("Your order is with the kitchen.")
                  : payment.scope === "ORDER"
                    ? t("Thanks, staff can see it on their till.")
                    : t("Thanks, your table's tab is updated.")
              }`
            : status === "refund" && payment
              ? refundText(payment, t)
              : status === "failed"
                ? t("You haven't been charged. Go back and try again.")
                : status === "slow"
                  ? t(
                      "If you approved the prompt on your phone, don't pay again. Keep this page open, or ask staff."
                    )
                  : status === "missing"
                    ? t("Open the menu and try again.")
                    : t("Approve the prompt on your phone if you haven't yet.")}
        </p>

        {(status === "failed" || status === "slow") && venue?.atMomoPaused ? (
          <div className="mt-5 w-full">
            <AtNotice
              cashAllowed={venue.cashAllowed && venue.point?.kind === "TABLE"}
            />
          </div>
        ) : null}

        {payment?.canRate && served ? (
          <RateVisit
            reference={payment.reference}
            googleReviewUrl={payment.googleReviewUrl}
          />
        ) : null}

        {status === "paid" && payment?.scope === "TAB" && token ? (
          <TableProgress
            slug={slug}
            token={token}
            currency={payment.currency}
          />
        ) : null}

        {status === "paid" && billCode && payment ? (
          <OrderBillProgress code={billCode} currency={payment.currency} />
        ) : null}

        {order ? (
          <div className="motion-enter mt-8 w-full rounded-3xl bg-neutral-50 p-5 text-left">
            <div className="flex items-center justify-between">
              <span className="text-sm text-neutral-500">{t("Order")}</span>
              <span className="font-heading text-3xl font-bold">
                #{order.ticketNumber}
              </span>
            </div>
            <p className="mt-3 mb-3 font-heading text-xl font-bold">
              <MotionValue value={t(progressCopy(order).title)} />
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
                  <span>{formatMoney(item.lineTotal, payment?.currency)}</span>
                </li>
              ))}
              {order.tip > 0 ? (
                <li className="flex justify-between gap-3">
                  <span>{t("Tip")}</span>
                  <span>{formatMoney(order.tip, payment?.currency)}</span>
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}
      </div>
      {back}
    </div>
  )
}

/** After paying a share: how the rest of the table is getting on, live. */
function TableProgress({
  slug,
  token,
  currency,
}: {
  slug: string
  token: string
  currency: string
}) {
  const { t } = useGuestLanguage()
  const { data, refetch } = useQuery(MY_TABLE_BILL, {
    variables: { slug, token },
    pollInterval: 15_000,
    fetchPolicy: "network-only",
  })
  useTableLive({
    slug,
    token,
    active: true,
    onChange: () => void refetch().catch(() => undefined),
  })
  return (
    <RestOfBill
      bill={data?.myTableBill}
      currency={currency}
      paid={t("The whole table is paid")}
    />
  )
}

/** After paying part of a printed bill: how the rest is getting on. */
function OrderBillProgress({
  code,
  currency,
}: {
  code: string
  currency: string
}) {
  const { t } = useGuestLanguage()
  const { data } = useQuery(GUEST_ORDER_BILL, {
    variables: { code },
    pollInterval: 10_000,
    fetchPolicy: "network-only",
  })
  return (
    <RestOfBill
      bill={data?.guestOrderBill.bill}
      currency={currency}
      paid={t("The whole bill is paid")}
    />
  )
}

function RestOfBill({
  bill,
  currency,
  paid,
}: {
  bill: GuestBill | undefined
  currency: string
  paid: string
}) {
  const { t } = useGuestLanguage()
  // Once everything is paid and served, a table's tab closes and there is no bill.
  if (!bill || bill.total === 0) return null
  return (
    <section className="motion-enter mt-8 w-full space-y-4 rounded-3xl bg-neutral-50 p-5 text-left">
      {bill.remaining === 0 ? (
        <div className="motion-enter text-center">
          <PaidArt className="mx-auto h-24 w-32" />
          <h2 className="font-heading text-xl font-bold">{paid}</h2>
        </div>
      ) : (
        <div>
          <h2 className="font-heading text-xl font-bold tabular-nums">
            <MotionValue value={formatMoney(bill.remaining, currency)} />{" "}
            {t("to go")}
          </h2>
          <p className="text-sm text-neutral-600">
            {t("You're done. This updates as others pay.")}
          </p>
        </div>
      )}
      <BillProgress bill={bill} currency={currency} />
    </section>
  )
}
