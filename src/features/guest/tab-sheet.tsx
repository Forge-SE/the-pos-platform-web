import { OrderParts } from "./order-parts"
import { MotionList } from "@/components/motion/motion-list"
import { MotionValue } from "@/components/motion/motion-value"
import { useRef, useState } from "react"
import type { ReactNode } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import {
  BellRingingIcon,
  MoneyIcon,
  ReceiptIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { createRetryKey } from "@/lib/retry-key"
import { AtNotice } from "@/features/guest/at-notice"
import {
  GuestButton,
  GuestError,
  GuestSheet,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { ORDER_STATUS_LABEL } from "@/features/guest/labels"
import { BillProgress } from "@/features/guest/bill-progress"
import {
  AmountPicker,
  EqualPicker,
  ItemPicker,
  SplitChoices,
  equalShare,
  payable,
  useShare,
} from "@/features/guest/share-picker"
import type { ShareMode } from "@/features/guest/share-picker"
import { PaidArt } from "@/features/guest/split-art"
import { useTableLive } from "@/features/guest/use-table-live"
import { SlideToPay } from "@/features/guest/slide-to-pay"
import { TipPicker, useTip } from "@/features/guest/tip-picker"
import {
  formatMoney,
  parseCashAmount,
  suggestedNotes,
} from "@/features/guest/money"
import {
  CANCEL_SERVICE_REQUEST,
  DECLARE_CASH_PAYMENT,
  MY_SERVICE_REQUESTS,
  MY_TABLE_BILL,
  PAY_TABLE_BILL,
  RAISE_SERVICE_REQUEST,
} from "@/features/guest/operations"
import type {
  GuestRequestKind,
  GuestServiceRequest,
  GuestVenue,
} from "@/features/guest/operations"

/** A safety net: changes normally arrive live. */
const POLL_MS = 10_000

const SPLIT_TITLE: Record<Exclude<ShareMode, "all">, string> = {
  equal: "Split equally",
  items: "Pay for my items",
  amount: "Pay an amount",
}

const REQUEST_LABEL: Record<GuestRequestKind, string> = {
  CALL_WAITER: "Waiter called",
  REQUEST_BILL: "Bill requested",
  CASH_PAYMENT: "Paying cash",
}

const isLive = (request: GuestServiceRequest) =>
  request.status === "OPEN" || request.status === "ACKNOWLEDGED"

/** The table's shared tab: what has been ordered, what is left, and how to pay. */
export function TabSheet({
  open,
  onOpenChange,
  venue,
  slug,
  token,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  venue: GuestVenue
  slug: string
  token: string
}) {
  const currency = venue.restaurant.currency
  const [error, setError] = useState<string | null>(null)
  const [cashOpen, setCashOpen] = useState(false)
  const [cashText, setCashText] = useState("")
  const retryKey = useRef(createRetryKey())
  const [redirecting, setRedirecting] = useState(false)
  const [choosingSplit, setChoosingSplit] = useState(false)

  const bill = useQuery(MY_TABLE_BILL, {
    variables: { slug, token },
    skip: !open,
    pollInterval: open ? POLL_MS : 0,
    fetchPolicy: "cache-and-network",
  })
  const requests = useQuery(MY_SERVICE_REQUESTS, {
    variables: { slug, token },
    skip: !open,
    pollInterval: open ? POLL_MS : 0,
    fetchPolicy: "cache-and-network",
  })
  const refetchAll = () =>
    Promise.all([bill.refetch(), requests.refetch()]).then(() => undefined)

  const [raise, raiseState] = useMutation(RAISE_SERVICE_REQUEST)
  const [declareCash, cashState] = useMutation(DECLARE_CASH_PAYMENT)
  const [cancel] = useMutation(CANCEL_SERVICE_REQUEST)
  const [payByPhone, payState] = useMutation(PAY_TABLE_BILL)

  const tab = bill.data?.myTableBill
  const live = (requests.data?.myServiceRequests ?? []).filter(isLive)
  const liveKinds = new Set(live.map((request) => request.kind))
  const remaining = tab?.remaining ?? 0
  const cashAmount = parseCashAmount(cashText)
  const share = useShare(tab)
  const tip = useTip(venue.tipPercents, share.amount)

  useTableLive({
    slug,
    token,
    active: open,
    onChange: () => void refetchAll().catch(() => undefined),
  })

  // Back to the bill when someone else takes the rest, or staff go cash only.
  const canPayOnline =
    venue.onlinePaymentAllowed && tab !== undefined && payable(tab) > 0
  const splitting = canPayOnline && !cashOpen && share.mode !== "all"
  const choosing = canPayOnline && !cashOpen && !splitting && choosingSplit
  const back = splitting
    ? () => {
        setError(null)
        share.setMode("all")
      }
    : choosing
      ? () => setChoosingSplit(false)
      : undefined
  // Someone started an equal split, and this guest has not paid theirs.
  const invited =
    canPayOnline &&
    tab.splitPeople !== null &&
    tab.splitPaid > 0 &&
    !tab.payers.some((payer) => payer.mine)
      ? tab.splitPeople
      : null

  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
      await refetchAll()
    } catch (failure) {
      setError(errorMessage(failure))
      // Usually the bill changed, so show what it says now.
      void refetchAll().catch(() => undefined)
    }
  }

  const ask = (kind: GuestRequestKind) =>
    run(() => raise({ variables: { slug, token, kind } }))

  const payOnline = () =>
    run(async () => {
      const variables = {
        slug,
        token,
        tip: tip.amount || null,
        share: share.input,
        expectedAmount: share.amount,
      }
      const { data } = await payByPhone({
        variables: {
          ...variables,
          idempotencyKey: retryKey.current.keyFor({ ...variables, remaining }),
        },
      })
      const url = data?.payTableBill.authorizationUrl
      if (!url) throw new Error("Payment could not be started. Try again.")
      retryKey.current.reset()
      setRedirecting(true)
      window.location.assign(url)
    })

  const payCash = (tendered: number) =>
    run(async () => {
      await declareCash({ variables: { slug, token, cashTendered: tendered } })
      setCashOpen(false)
      setCashText("")
    })

  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        splitting && share.mode !== "all"
          ? SPLIT_TITLE[share.mode]
          : choosing
            ? "Split the bill"
            : `${venue.point?.label ?? "Table"} tab`
      }
      description={
        tab && (splitting || choosing)
          ? `${formatMoney(payable(tab), currency)} left to pay`
          : "Everyone at this table shares one tab."
      }
      onBack={back}
      footer={
        tab && remaining > 0 && !choosing ? (
          cashOpen ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold">
                What will you hand over? {formatMoney(remaining, currency)} due
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestedNotes(remaining).map((note) => (
                  <button
                    key={note}
                    type="button"
                    onClick={() => setCashText(String(note / 100))}
                    className={cn(
                      "h-10 rounded-full border px-4 text-sm font-semibold",
                      cashAmount === note
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "border-neutral-200"
                    )}
                  >
                    {formatMoney(note, currency)}
                  </button>
                ))}
              </div>
              <input
                inputMode="decimal"
                placeholder="Other amount"
                value={cashText}
                onChange={(event) => setCashText(event.target.value)}
                className="h-12 w-full rounded-2xl border border-neutral-200 px-4 outline-none focus:border-neutral-900"
              />
              {cashAmount && cashAmount < remaining ? (
                <p className="text-sm font-medium text-neutral-700">
                  That's less than what's due.
                </p>
              ) : null}
              {cashAmount && cashAmount >= remaining ? (
                <p className="text-sm text-neutral-600">
                  {cashAmount > remaining
                    ? `Staff will bring ${formatMoney(cashAmount - remaining, currency)} change.`
                    : "Exact amount, no change needed."}
                </p>
              ) : null}
              <SlideToPay
                label={
                  cashAmount && cashAmount >= remaining
                    ? `Slide to pay ${formatMoney(cashAmount, currency)} cash`
                    : "Choose an amount"
                }
                busyLabel="Telling staff…"
                busy={cashState.loading}
                disabled={!cashAmount || cashAmount < remaining}
                onConfirm={() => cashAmount && void payCash(cashAmount)}
              />
              <GuestButton
                variant="ghost"
                className="h-10 w-full"
                onClick={() => setCashOpen(false)}
              >
                Back
              </GuestButton>
            </div>
          ) : (
            <div className="space-y-2">
              <GuestError message={error} />
              {venue.onlinePaymentAllowed && venue.atMomoPaused ? (
                <AtNotice cashAllowed={venue.cashAllowed} />
              ) : null}
              {venue.onlinePaymentAllowed && payable(tab) === 0 ? (
                <p className="rounded-2xl bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
                  Someone at your table is paying the rest now. If they stop,
                  you can pay in about 5 minutes.
                </p>
              ) : venue.onlinePaymentAllowed ? (
                <>
                  <TipPicker
                    percents={venue.tipPercents}
                    tip={tip}
                    currency={currency}
                  />
                  <SlideToPay
                    label={
                      share.amount > 0
                        ? `Slide to pay ${formatMoney(share.amount + tip.amount, currency)}`
                        : share.mode === "items"
                          ? "Choose your items"
                          : "Enter an amount"
                    }
                    busy={payState.loading || redirecting}
                    disabled={
                      share.amount <= 0 ||
                      Boolean(share.problem) ||
                      Boolean(tip.problem)
                    }
                    onConfirm={() => void payOnline()}
                  />
                </>
              ) : null}
              {splitting ? null : (
                <div className="flex gap-2">
                  {canPayOnline ? (
                    <GuestButton
                      variant="secondary"
                      className="flex-1 px-3"
                      onClick={() => setChoosingSplit(true)}
                    >
                      <UsersThreeIcon className="size-5" />
                      Split the bill
                    </GuestButton>
                  ) : null}
                  {venue.cashAllowed ? (
                    <GuestButton
                      variant="secondary"
                      className="flex-1 px-3"
                      disabled={liveKinds.has("CASH_PAYMENT")}
                      onClick={() => setCashOpen(true)}
                    >
                      <MoneyIcon className="size-5" />
                      Pay with cash
                    </GuestButton>
                  ) : null}
                </div>
              )}
            </div>
          )
        ) : null
      }
    >
      {choosing ? (
        <SplitChoices onChoose={share.setMode} />
      ) : splitting ? (
        <div key={share.mode} className="motion-enter">
          {share.mode === "equal" ? (
            <EqualPicker bill={tab} share={share} currency={currency} />
          ) : share.mode === "items" ? (
            <ItemPicker bill={tab} share={share} currency={currency} />
          ) : (
            <AmountPicker bill={tab} share={share} currency={currency} />
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2">
            <RequestButton
              icon={<BellRingingIcon className="size-5" />}
              label="Call waiter"
              active={liveKinds.has("CALL_WAITER")}
              disabled={raiseState.loading}
              onClick={() => void ask("CALL_WAITER")}
            />
            <RequestButton
              icon={<ReceiptIcon className="size-5" />}
              label="Ask for the bill"
              active={liveKinds.has("REQUEST_BILL")}
              disabled={raiseState.loading || !tab?.orders.length}
              onClick={() => void ask("REQUEST_BILL")}
            />
          </div>

          {live.length > 0 ? (
            <MotionList className="space-y-2">
              {live.map((request) => (
                <li
                  key={request.id}
                  data-motion-id={request.id}
                  className="flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm"
                >
                  <span className="relative flex size-2.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60 motion-reduce:hidden" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
                  </span>
                  <span className="flex-1">
                    <span className="font-semibold text-amber-900">
                      {REQUEST_LABEL[request.kind]}
                    </span>
                    <span className="block text-amber-800">
                      {request.kind === "CASH_PAYMENT" && request.cashTendered
                        ? request.changeDue
                          ? `Handing over ${formatMoney(request.cashTendered, currency)}. Staff are bringing ${formatMoney(request.changeDue, currency)} change.`
                          : `Handing over ${formatMoney(request.cashTendered, currency)}, no change needed.`
                        : request.status === "ACKNOWLEDGED"
                          ? "Someone is on the way."
                          : "Staff have been told."}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void run(() => cancel({ variables: { id: request.id } }))
                    }
                    className="text-xs font-semibold text-amber-900 underline"
                  >
                    Cancel
                  </button>
                </li>
              ))}
            </MotionList>
          ) : null}

          {invited && tab && !cashOpen ? (
            <section className="motion-enter flex items-center gap-3 rounded-3xl bg-neutral-50 p-4">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  Your table is splitting {invited} ways
                </span>
                <span className="block text-sm text-neutral-600">
                  Your share is{" "}
                  <MotionValue
                    value={formatMoney(equalShare(tab, invited), currency)}
                  />
                </span>
              </span>
              <GuestButton
                className="h-11 shrink-0 px-4"
                onClick={share.joinSplit}
              >
                Pay my share
              </GuestButton>
            </section>
          ) : null}

          {!tab && bill.loading ? (
            <div className="space-y-2">
              {[0, 1].map((key) => (
                <div
                  key={key}
                  className="h-20 animate-pulse rounded-2xl bg-neutral-100"
                />
              ))}
            </div>
          ) : !tab || tab.orders.length === 0 ? (
            <p className="py-6 text-center text-neutral-500">
              Nothing on this tab yet. Orders from anyone at the table show
              here.
            </p>
          ) : (
            <>
              {/* Above the orders, so a long bill never hides it. */}
              <BillProgress bill={tab} currency={currency} />
              <ul className="space-y-3">
                {tab.orders.map(({ order, remaining: left }) => (
                  <li
                    key={order.id}
                    className="rounded-2xl border border-neutral-100 p-4"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-semibold">
                        #{order.ticketNumber}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          order.status === "READY"
                            ? "bg-emerald-100 text-emerald-800"
                            : order.status === "CANCELLED"
                              ? "bg-neutral-100 text-neutral-500"
                              : "bg-neutral-100 text-neutral-800"
                        )}
                      >
                        <MotionValue
                          value={
                            left === 0 && order.status !== "CANCELLED"
                              ? "Paid"
                              : ORDER_STATUS_LABEL[order.status]
                          }
                        />
                      </span>
                    </div>
                    <OrderParts
                      order={order}
                      className="mb-2 text-neutral-600"
                    />
                    <ul className="space-y-1 text-sm text-neutral-600">
                      {order.items.map((item, index) => (
                        <li key={index} className="flex justify-between gap-3">
                          <span>
                            {item.quantity}× {item.name}
                            {item.modifiers.length > 0 ? (
                              <span className="text-neutral-400">
                                {" "}
                                ·{" "}
                                {item.modifiers
                                  .map((mod) => mod.name)
                                  .join(", ")}
                              </span>
                            ) : null}
                          </span>
                          <span className="shrink-0">
                            {formatMoney(item.lineTotal, currency)}
                          </span>
                        </li>
                      ))}
                      {order.tip > 0 ? (
                        <li className="flex justify-between gap-3">
                          <span>Tip</span>
                          <span className="shrink-0">
                            {formatMoney(order.tip, currency)}
                          </span>
                        </li>
                      ) : null}
                    </ul>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1.5 rounded-2xl bg-neutral-50 p-4 text-sm">
                <div className="flex justify-between text-neutral-500">
                  <dt>Total</dt>
                  <dd>{formatMoney(tab.total, currency)}</dd>
                </div>
                {tab.paid > 0 ? (
                  <div className="flex justify-between text-neutral-500">
                    <dt>Paid</dt>
                    <dd>{formatMoney(tab.paid, currency)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between text-base font-semibold">
                  <dt>Left to pay</dt>
                  <dd>
                    <MotionValue value={formatMoney(remaining, currency)} />
                  </dd>
                </div>
              </dl>
              {remaining === 0 ? (
                <div className="motion-enter text-center font-semibold">
                  <PaidArt className="mx-auto h-24 w-32" />
                  All paid. Thank you!
                </div>
              ) : null}
            </>
          )}
          {/* The footer shows errors while its pay buttons are visible. */}
          {cashOpen || !tab || remaining === 0 ? (
            <GuestError message={error} />
          ) : null}
        </div>
      )}
    </GuestSheet>
  )
}

function RequestButton({
  icon,
  label,
  active,
  disabled,
  onClick,
}: {
  icon: ReactNode
  label: string
  active: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled || active}
      onClick={onClick}
      className={cn(
        "flex h-20 flex-col items-start justify-between rounded-2xl p-3.5 text-left text-sm font-semibold transition active:scale-[0.98] disabled:active:scale-100",
        active
          ? "bg-amber-100 text-amber-900"
          : "bg-neutral-100 text-neutral-900",
        disabled && !active && "opacity-50"
      )}
    >
      {icon}
      {active ? `${label} · sent` : label}
    </button>
  )
}
