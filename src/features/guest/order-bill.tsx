import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { CaretLeftIcon, UsersThreeIcon } from "@phosphor-icons/react"

import { MotionValue } from "@/components/motion/motion-value"
import {
  LanguageSwitch,
  useGuestLanguage,
  useMenuLanguage,
} from "@/features/guest/guest-language"
import { AtNotice } from "@/features/guest/at-notice"
import { BillProgress } from "@/features/guest/bill-progress"
import {
  GuestButton,
  GuestError,
  errorMessage,
} from "@/features/guest/guest-sheet"
import {
  readGuestSession,
  writeGuestSession,
} from "@/features/guest/guest-session"
import { FullPageMessage } from "@/features/guest/guest-venue"
import { formatMoney } from "@/features/guest/money"
import {
  GUEST_ORDER_BILL,
  PAY_ORDER_BILL,
  START_PAYER_SESSION,
} from "@/features/guest/operations"
import type { GuestOrderBill } from "@/features/guest/operations"
import {
  PayShare,
  SPLIT_TITLE,
  SharePicker,
  SplitChoices,
  payable,
  useShare,
} from "@/features/guest/share-picker"
import { PaidArt } from "@/features/guest/split-art"
import { useTip } from "@/features/guest/tip-picker"
import { rememberBill } from "@/features/guest/use-guest-session"
import { useGuestTheme } from "@/features/guest/use-guest-theme"
import { createRetryKey } from "@/lib/retry-key"

const POLL_MS = 5_000

/** What the QR code on a printed bill opens: that order alone, to pay by phone. */
export function OrderBillScreen({ code }: { code: string }) {
  const { t } = useGuestLanguage()
  const { data, error, refetch } = useQuery(GUEST_ORDER_BILL, {
    variables: { code },
    pollInterval: POLL_MS,
    skipPollAttempt: () => document.visibilityState === "hidden",
    fetchPolicy: "cache-and-network",
  })
  const view = data?.guestOrderBill
  if (view)
    return (
      <OrderBill
        view={view}
        code={code}
        refresh={() => refetch().then(() => undefined)}
      />
    )
  if (error)
    return (
      <FullPageMessage
        title={t("This bill didn't open")}
        body={t(errorMessage(error))}
        action={
          <GuestButton
            variant="secondary"
            onClick={() => void refetch().catch(() => undefined)}
          >
            {t("Try again")}
          </GuestButton>
        }
      />
    )
  return (
    <div
      aria-label={t("Loading the bill")}
      className="mx-auto min-h-dvh max-w-lg animate-pulse space-y-4 bg-white p-6 pt-12"
    >
      <div className="size-14 rounded-2xl bg-neutral-100" />
      <div className="h-8 w-48 rounded-full bg-neutral-200" />
      <div className="h-40 rounded-3xl bg-neutral-100" />
    </div>
  )
}

function OrderBill({
  view,
  code,
  refresh,
}: {
  view: GuestOrderBill
  code: string
  refresh: () => Promise<void>
}) {
  const { restaurant, bill, status } = view
  const { slug, currency } = restaurant
  useGuestTheme(slug)
  useMenuLanguage(slug)
  const { t, menuText } = useGuestLanguage()
  const [choosing, setChoosing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)
  const retryKey = useRef(createRetryKey())
  const [startPayer] = useMutation(START_PAYER_SESSION)
  const [payBill] = useMutation(PAY_ORDER_BILL)
  const share = useShare(bill)
  const tip = useTip(view.tipPercents, share.amount)

  useEffect(() => {
    document.title = `${restaurant.name} · ${t("Bill")}`
  }, [restaurant.name, t])
  useEffect(() => rememberBill(slug, code), [slug, code])
  useEffect(() => {
    // Phones bring this page back as it was when the guest returns from paying.
    const onReturn = (event: PageTransitionEvent) => {
      if (event.persisted) setPaying(false)
    }
    window.addEventListener("pageshow", onReturn)
    return () => window.removeEventListener("pageshow", onReturn)
  }, [])

  const canPay = view.payable && payable(bill) > 0
  const splitting = canPay && share.mode !== "all" ? share.mode : null
  const choosingSplit = canPay && !splitting && choosing

  /** Paying needs no name: this phone just gets a session of its own. */
  const ensureSession = async () => {
    if (readGuestSession()) return
    const started = (await startPayer({ variables: { code } })).data
      ?.startPayerSession
    if (!started) throw new Error("Payment could not be started. Try again.")
    writeGuestSession({
      accessToken: started.accessToken,
      refreshToken: started.refreshToken,
      account: started.account,
    })
  }

  const pay = async () => {
    setError(null)
    setPaying(true)
    try {
      await ensureSession()
      const variables = {
        code,
        tip: tip.amount || null,
        share: share.input,
        expectedAmount: share.amount,
      }
      const send = () =>
        payBill({
          variables: {
            ...variables,
            idempotencyKey: retryKey.current.keyFor({
              ...variables,
              remaining: bill.remaining,
            }),
          },
        })
      const { data } = await send().catch(async (failure: unknown) => {
        // A session from an earlier visit had expired and is gone now.
        if (readGuestSession()) throw failure
        await ensureSession()
        return send()
      })
      const url = data?.payOrderBill.authorizationUrl
      if (!url) throw new Error("Payment could not be started. Try again.")
      retryKey.current.reset()
      window.location.assign(url)
    } catch (failure) {
      setPaying(false)
      setError(errorMessage(failure))
      // Usually the bill changed, so show what it says now.
      void refresh().catch(() => undefined)
    }
  }

  const back = () => {
    setError(null)
    if (splitting) share.setMode("all")
    else setChoosing(false)
  }
  const order = bill.orders.at(0)?.order

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-white shadow-sm">
      <main className="flex-1 space-y-6 px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-6">
        {splitting || choosingSplit ? (
          <>
            <header className="flex items-center gap-3">
              <button
                type="button"
                aria-label={t("Back to the bill")}
                onClick={back}
                className="grid size-11 shrink-0 place-items-center rounded-full bg-neutral-100 transition active:scale-95"
              >
                <CaretLeftIcon weight="bold" className="size-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-heading text-2xl font-bold">
                  {splitting ? t(SPLIT_TITLE[splitting]) : t("Split the bill")}
                </h1>
                <p className="text-sm text-neutral-600">
                  {t("{amount} left to pay", {
                    amount: formatMoney(payable(bill), currency),
                  })}
                </p>
              </div>
            </header>
            {splitting ? (
              <SharePicker bill={bill} share={share} currency={currency} />
            ) : (
              <SplitChoices onChoose={share.setMode} />
            )}
          </>
        ) : (
          <>
            <header>
              <div className="flex items-center gap-3">
                <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-neutral-900 text-white">
                  {restaurant.logoUrl ? (
                    <img
                      src={restaurant.logoUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="font-brand text-2xl font-semibold">
                      {restaurant.name.charAt(0)}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{restaurant.name}</p>
                  <p className="text-sm text-neutral-600">
                    {t("Order {number}", { number: view.ticketNumber })}
                    {view.tableLabel ? ` · ${view.tableLabel}` : ""}
                  </p>
                </div>
                <LanguageSwitch />
              </div>
              {status === "OPEN" ? (
                <div className="mt-7">
                  <p className="text-sm text-neutral-600">{t("Left to pay")}</p>
                  <h1 className="font-heading text-[40px] leading-tight font-bold tracking-tight tabular-nums">
                    <MotionValue
                      value={formatMoney(bill.remaining, currency)}
                    />
                  </h1>
                </div>
              ) : status === "PAID" ? (
                <div className="motion-enter mt-7 text-center">
                  <PaidArt className="mx-auto h-24 w-32" />
                  <h1 className="mt-2 font-heading text-2xl font-bold">
                    {t("This bill is paid")}
                  </h1>
                  <p className="mt-1 text-neutral-600">
                    {t("Thank you. There's nothing left to pay.")}
                  </p>
                </div>
              ) : (
                <div className="mt-7">
                  <h1 className="font-heading text-2xl font-bold">
                    {t("This order was cancelled")}
                  </h1>
                  <p className="mt-1 text-neutral-600">
                    {t(
                      "There's nothing to pay. Ask staff if that's a surprise."
                    )}
                  </p>
                </div>
              )}
            </header>

            <BillProgress bill={bill} currency={currency} />

            {order ? (
              <section
                aria-label={t("What was ordered")}
                className="rounded-3xl bg-neutral-50 p-5 text-sm"
              >
                <ul className="space-y-2.5">
                  {order.items.map((item, index) => (
                    <li key={index} className="flex justify-between gap-3">
                      <span className="min-w-0">
                        {item.quantity}× {menuText(item.name)}
                        {item.modifiers.length > 0 ? (
                          <span className="block text-neutral-600">
                            {item.modifiers
                              .map((mod) => menuText(mod.name))
                              .join(", ")}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatMoney(item.lineTotal, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-4 space-y-1.5 border-t border-neutral-200 pt-4">
                  {order.tip > 0 ? (
                    <Row
                      label={t("Tip")}
                      value={formatMoney(order.tip, currency)}
                    />
                  ) : null}
                  {bill.paid > 0 && status === "OPEN" ? (
                    <Row
                      label={t("Paid")}
                      value={formatMoney(bill.paid, currency)}
                    />
                  ) : null}
                  <div className="flex justify-between text-base font-semibold">
                    <dt>{t("Total")}</dt>
                    <dd className="tabular-nums">
                      {formatMoney(bill.total, currency)}
                    </dd>
                  </div>
                </dl>
              </section>
            ) : null}
          </>
        )}
      </main>

      {status === "OPEN" && !choosingSplit ? (
        <footer className="sticky bottom-0 space-y-2 border-t border-neutral-100 bg-white px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <GuestError message={error} />
          {!view.payable ? (
            <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {view.problem ? t(view.problem) : null}
            </p>
          ) : !canPay ? (
            <p className="rounded-2xl bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
              {t(
                "Someone else is paying the rest now. If they stop, you can pay in about 5 minutes."
              )}
            </p>
          ) : (
            <>
              {view.atMomoPaused ? <AtNotice cashAllowed={false} /> : null}
              <PayShare
                share={share}
                tip={tip}
                tipPercents={view.tipPercents}
                currency={currency}
                busy={paying}
                onPay={() => void pay()}
              />
              {splitting ? null : (
                <GuestButton
                  variant="secondary"
                  className="w-full"
                  onClick={() => setChoosing(true)}
                >
                  <UsersThreeIcon className="size-5" />
                  {t("Split the bill")}
                </GuestButton>
              )}
            </>
          )}
        </footer>
      ) : null}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-neutral-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}
