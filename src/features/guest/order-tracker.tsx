import { useEffect, useState } from "react"
import { CaretRightIcon, CheckIcon, XIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { MotionValue } from "@/components/motion/motion-value"
import { useGuestLanguage } from "@/features/guest/guest-language"
import { GuestError, GuestSheet } from "@/features/guest/guest-sheet"
import { formatMoney } from "@/features/guest/money"
import type { TrackedOrder } from "@/features/guest/operations"
import type { OrderPoints } from "@/features/guest/points"
import { OrderParts } from "@/features/guest/order-parts"
import {
  STEP_COUNT,
  isInProgress,
  progressCopy,
  progressSteps,
  stepsReached,
  timeLeft,
} from "@/features/guest/order-progress"

/** The current time, refreshed so "About 12 min" counts down on its own. */
export function useNow(everyMs = 20_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}

const clock = (at: string) =>
  new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })

export function ProgressBar({
  order,
}: {
  order: Pick<TrackedOrder, "status">
}) {
  const reached = stepsReached(order)
  const moving = order.status === "NEW" || order.status === "PREPARING"
  return (
    <div aria-hidden className="flex gap-1.5">
      {Array.from({ length: STEP_COUNT }, (_, index) => (
        <span
          key={index}
          className={cn(
            "h-1.5 flex-1 rounded-full transition-colors duration-500",
            index < reached ? "bg-guest-accent" : "bg-neutral-200",
            moving &&
              index === reached - 1 &&
              "animate-pulse motion-reduce:animate-none"
          )}
        />
      ))}
    </div>
  )
}

/** On the menu: where the guest's order is now. Opens the full timeline. */
export function OrderStatusCard({
  orders,
  now,
  onOpen,
}: {
  orders: TrackedOrder[]
  now: number
  onOpen: () => void
}) {
  const { t } = useGuestLanguage()
  if (orders.length === 0) return null
  const order = orders[0]
  const copy = progressCopy(order)
  const left = timeLeft(order, now, t)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("Order {number}: {status}. See its progress", {
        number: order.ticketNumber,
        status: t(copy.title),
      })}
      className="mt-4 block w-full rounded-2xl border border-neutral-200 p-4 text-left shadow-sm transition active:scale-[0.99]"
    >
      <span className="flex items-start gap-3">
        <span className="min-w-0 flex-1" aria-live="polite">
          <span className="block text-xs font-medium text-neutral-500">
            {t("Order #{number}", { number: order.ticketNumber })}
          </span>
          <span className="block font-heading text-xl leading-tight font-bold">
            <MotionValue value={t(copy.title)} />
          </span>
        </span>
        {left ? (
          <span className="shrink-0 pt-4 text-sm font-semibold">{left}</span>
        ) : null}
        <CaretRightIcon
          weight="bold"
          className="mt-[1.2rem] size-4 shrink-0 text-neutral-400"
        />
      </span>
      {order.status === "CANCELLED" ? null : (
        <span className="mt-3 block">
          <ProgressBar order={order} />
        </span>
      )}
      <span className="mt-2.5 block text-sm text-neutral-500">
        {orders.length > 1
          ? `${t(copy.detail)} ${t("{count} more in progress.", { count: orders.length - 1 })}`
          : t(copy.detail)}
      </span>
    </button>
  )
}

export function OrderTimeline({ order }: { order: TrackedOrder }) {
  const { t } = useGuestLanguage()
  const steps = progressSteps(order)
  return (
    <ol className="mt-4">
      {steps.map((step, index) => {
        const last = index === steps.length - 1
        const cancelled = order.status === "CANCELLED" && last
        return (
          <li
            key={step.label}
            aria-current={step.state === "current" ? "step" : undefined}
            className="flex gap-3"
          >
            <span className="flex flex-col items-center">
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full",
                  cancelled
                    ? "bg-red-600 text-white"
                    : step.state === "done"
                      ? "bg-guest-accent text-guest-on-accent"
                      : step.state === "current"
                        ? "border-[6px] border-guest-accent"
                        : "border-2 border-neutral-200"
                )}
              >
                {cancelled ? (
                  <XIcon weight="bold" className="size-3" />
                ) : step.state === "done" ? (
                  <CheckIcon weight="bold" className="size-3" />
                ) : null}
              </span>
              {last ? null : (
                <span
                  className={cn(
                    "my-1 w-0.5 flex-1",
                    step.state === "done" ? "bg-guest-accent" : "bg-neutral-200"
                  )}
                />
              )}
            </span>
            <span
              className={cn(
                "flex flex-1 justify-between gap-3 text-sm",
                last ? "" : "pb-5",
                step.state === "next"
                  ? "text-neutral-400"
                  : "font-semibold text-neutral-900"
              )}
            >
              <span className="pt-0.5">{t(step.label)}</span>
              {step.at ? (
                <time
                  dateTime={step.at}
                  className="pt-0.5 font-normal text-neutral-500"
                >
                  {clock(step.at)}
                </time>
              ) : null}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Every order the guest has placed here today, with a timeline for each live one. */
export function OrdersSheet({
  open,
  onOpenChange,
  orders,
  now,
  currency,
  loading,
  error,
  points = [],
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orders: TrackedOrder[]
  now: number
  currency: string
  /** An order was just placed and its progress is on the way. */
  loading: boolean
  error: string | null
  /** The reward used on each order and what it earned, where there are points. */
  points?: OrderPoints[]
}) {
  const { t } = useGuestLanguage()
  const live = orders.filter((order) => isInProgress(order, now))
  const earlier = orders.filter((order) => !isInProgress(order, now))
  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("Your orders")}
    >
      <div className="space-y-4 pt-1">
        <GuestError message={error} />
        {loading ? (
          <div
            role="status"
            aria-label={t("Getting your order's progress")}
            className="animate-pulse space-y-3 rounded-2xl border border-neutral-200 p-4 motion-reduce:animate-none"
          >
            <div className="h-3 w-24 rounded-full bg-neutral-200" />
            <div className="h-6 w-40 rounded-full bg-neutral-200" />
            <div className="h-4 w-56 rounded-full bg-neutral-100" />
          </div>
        ) : null}
        {orders.length === 0 && !loading && !error ? (
          <p className="py-8 text-center text-neutral-500">
            {t("Orders you place here will show up with their progress.")}
          </p>
        ) : null}
        {live.map((order) => {
          const copy = progressCopy(order)
          const left = timeLeft(order, now, t)
          return (
            <article
              key={order.id}
              className="rounded-2xl border border-neutral-200 p-4"
            >
              <p className="text-xs font-medium text-neutral-500">
                {t("Order #{number}", { number: order.ticketNumber })}
              </p>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-heading text-2xl font-bold">
                  <MotionValue value={t(copy.title)} />
                </h3>
                {left ? (
                  <span className="text-sm font-semibold">{left}</span>
                ) : null}
              </div>
              <p className="mt-0.5 text-sm text-neutral-500">
                {t(copy.detail)}
              </p>
              <OrderParts order={order} className="mt-3 text-neutral-600" />
              <OrderTimeline order={order} />
              <OrderItems
                order={order}
                currency={currency}
                points={points.find(({ id }) => id === order.id)}
              />
            </article>
          )
        })}
        {earlier.length > 0 ? (
          <section>
            <h3 className="mb-1 text-sm font-semibold">
              {live.length > 0 ? t("Earlier") : t("Today")}
            </h3>
            <div className="divide-y divide-neutral-100">
              {earlier.map((order) => (
                <details key={order.id} className="group py-3">
                  <summary className="flex cursor-pointer list-none items-center gap-3 text-sm [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        #{order.ticketNumber}
                      </span>
                      <span className="block truncate text-neutral-500">
                        {t(progressCopy(order).title)} ·{" "}
                        {clock(order.createdAt)}
                      </span>
                    </span>
                    <span>{formatMoney(order.total, currency)}</span>
                    <CaretRightIcon
                      weight="bold"
                      className="size-3.5 text-neutral-400 transition group-open:rotate-90"
                    />
                  </summary>
                  <OrderTimeline order={order} />
                  <OrderItems
                    order={order}
                    currency={currency}
                    points={points.find(({ id }) => id === order.id)}
                  />
                </details>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </GuestSheet>
  )
}

function OrderItems({
  order,
  currency,
  points,
}: {
  order: TrackedOrder
  currency: string
  points?: OrderPoints
}) {
  const { t, menuText } = useGuestLanguage()
  return (
    <ul className="mt-4 space-y-1 border-t border-neutral-100 pt-3 text-sm text-neutral-600">
      {order.items.map((item, index) => (
        <li key={index} className="flex justify-between gap-3">
          <span>
            {item.quantity}× {menuText(item.name)}
            {item.modifiers.length > 0
              ? ` · ${item.modifiers.map((mod) => menuText(mod.name)).join(", ")}`
              : ""}
          </span>
          <span className="shrink-0">
            {formatMoney(item.lineTotal, currency)}
          </span>
        </li>
      ))}
      {points && points.rewardDiscount > 0 ? (
        <li className="flex justify-between gap-3">
          <span>{menuText(points.rewardName ?? t("Reward"))}</span>
          <span className="shrink-0">
            −{formatMoney(points.rewardDiscount, currency)}
          </span>
        </li>
      ) : null}
      {points && points.pointsEarned > 0 ? (
        <li className="font-medium text-neutral-900">
          {t("You earned {count} points", { count: points.pointsEarned })}
        </li>
      ) : null}
      {order.declaredPaymentMethod === "ROOM" ? (
        <li className="font-medium text-neutral-900">
          {t("Charged to your room")}
        </li>
      ) : null}
    </ul>
  )
}
