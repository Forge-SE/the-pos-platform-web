import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery, useSubscription } from "@apollo/client/react"
import {
  BellSlashIcon,
  CaretDownIcon,
  CaretUpIcon,
  MopedIcon,
} from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import {
  playStationChime,
  stopStationChime,
} from "@/features/orders/station-chime"
import { POLL_INTERVAL } from "@/lib/polling"
import { cooks, sells } from "@/lib/roles"
import { useSessionProfile } from "@/lib/use-session-profile"
import {
  ACCEPT_DELIVERY_ORDER,
  DELIVERY_ORDERS,
  DELIVERY_ORDERS_CHANGED,
  REJECT_DELIVERY_ORDER,
  RETRY_DELIVERY_SYNC,
  countdown,
  deliveryLabel,
  secondsToAccept,
} from "./model"
import type { DeliveryOrder } from "./model"

const REASONS = ["Too busy", "Sold out", "Closing soon"]

/**
 * Delivery orders to accept or reject, and ones the platform wasn't told
 * about. It sits over every page, because an order nobody sees is rejected
 * when its time runs out. Rings until each order is answered or silenced.
 */
export function DeliveryOrders() {
  const { t } = useLanguage()
  const profile = useSessionProfile()
  const works = sells(profile) || cooks(profile)
  const { data, refetch } = useQuery(DELIVERY_ORDERS, {
    skip: !profile,
    // The subscription brings changes; this repairs a dropped connection.
    pollInterval: POLL_INTERVAL.FALLBACK,
  })
  useSubscription(DELIVERY_ORDERS_CHANGED, {
    skip: !profile,
    onData: () => void refetch().catch(() => undefined),
  })
  const orders = data?.deliveryOrders ?? []
  const waiting = orders.filter((order) => order.status === "WAITING")
  const [open, setOpen] = useState(true)
  const [silenced, setSilenced] = useState<string[]>([])
  const loud = waiting.filter((order) => !silenced.includes(order.id)).length
  const ringing = works && loud > 0

  // A new order opens the list again, however it was left.
  const seen = useRef(new Set<string>())
  useEffect(() => {
    if (waiting.some((order) => !seen.current.has(order.id))) setOpen(true)
    seen.current = new Set(waiting.map((order) => order.id))
  }, [waiting])

  useEffect(() => {
    if (!ringing) return
    playStationChime()
    const timer = window.setInterval(playStationChime, 8_000)
    return () => {
      window.clearInterval(timer)
      stopStationChime()
    }
  }, [ringing, loud])

  if (!orders.length) return null
  const title = waiting.length
    ? `${t("Delivery orders to accept")}: ${waiting.length}`
    : t("Delivery app not updated")

  return (
    <section
      aria-label={t("Delivery orders")}
      // The walkthrough steps aside while one is waiting.
      data-urgent={waiting.length ? "" : undefined}
      className="fixed inset-x-3 bottom-[calc(var(--mobile-nav-clearance,0px)+0.75rem)] z-[60] mx-auto flex max-h-[70dvh] max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-lg lg:right-4 lg:bottom-4 lg:left-auto lg:w-96"
    >
      <div className="flex shrink-0 items-center gap-2 p-2 pl-4">
        <MopedIcon aria-hidden="true" className="size-5 shrink-0" />
        <h2 className="min-w-0 flex-1 text-sm font-semibold" role="status">
          {title}
        </h2>
        {ringing && (
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={t("Silence the alarm")}
            onClick={() => setSilenced(waiting.map((order) => order.id))}
          >
            <BellSlashIcon aria-hidden="true" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-expanded={open}
          aria-label={t(open ? "Hide delivery orders" : "Show delivery orders")}
          onClick={() => setOpen(!open)}
        >
          {open ? (
            <CaretDownIcon aria-hidden="true" />
          ) : (
            <CaretUpIcon aria-hidden="true" />
          )}
        </Button>
      </div>
      {open && (
        <ul className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto border-t border-border/70">
          {orders.map((order) => (
            <li key={order.id} className="p-4">
              {order.status === "WAITING" ? (
                <WaitingOrder order={order} onDone={refetch} />
              ) : (
                <FailedSync order={order} onDone={refetch} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function useAction(onDone: () => Promise<unknown>) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(mutationMessage(caught, t("Try again in a moment.")))
    }
    // Also after a refusal: someone else may have answered it already.
    await onDone().catch(() => undefined)
    setBusy(false)
  }
  return {
    busy,
    run,
    message: error && (
      <p role="alert" className="mt-2 text-xs text-destructive">
        {error}
      </p>
    ),
  }
}

function WaitingOrder({
  order,
  onDone,
}: {
  order: DeliveryOrder
  onDone: () => Promise<unknown>
}) {
  const { t } = useLanguage()
  const [now, setNow] = useState(() => Date.now())
  const [rejecting, setRejecting] = useState(false)
  const [accept] = useMutation(ACCEPT_DELIVERY_ORDER)
  const [reject] = useMutation(REJECT_DELIVERY_ORDER)
  const { busy, run, message } = useAction(onDone)
  const left = secondsToAccept(order.acceptBy, now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <article aria-label={deliveryLabel(order)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{deliveryLabel(order)}</h3>
        <p
          className={`text-sm font-semibold tabular-nums ${left < 60 ? "text-destructive" : "text-muted-foreground"}`}
        >
          <span className="sr-only">{t("Time left")} </span>
          {countdown(left)}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        {order.customerName && (
          <span className="ph-mask">{order.customerName} · </span>
        )}
        {order.total !== null && formatMoney(order.total)} ·{" "}
        {t("Paid on the delivery app")}
      </p>
      <ul className="mt-2 space-y-1 text-sm">
        {order.items.map((item, index) => (
          <li key={index}>
            <span className="font-semibold tabular-nums">{item.quantity}×</span>{" "}
            {item.name}
            {item.options.length > 0 && (
              <span className="block pl-6 text-xs text-muted-foreground">
                {item.options.map((option) => option.name).join(", ")}
              </span>
            )}
            {item.notes && (
              <span className="block pl-6 text-xs font-medium text-destructive">
                {t("Note")}: {item.notes}
              </span>
            )}
          </li>
        ))}
      </ul>
      {order.note && (
        <p className="ph-mask mt-2 rounded-lg bg-warning px-3 py-2 text-xs text-warning-foreground">
          {order.note}
        </p>
      )}
      {rejecting ? (
        <div className="mt-3">
          <p className="text-xs font-medium">{t("Why reject it?")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {REASONS.map((reason) => (
              <Button
                key={reason}
                variant="outline"
                className="h-11"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    reject({ variables: { id: order.id, reason } })
                  )
                }
              >
                {t(reason)}
              </Button>
            ))}
            <Button
              variant="ghost"
              className="h-11"
              onClick={() => setRejecting(false)}
            >
              {t("Back")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <Button
            variant="outline"
            className="h-11 flex-1"
            disabled={busy}
            onClick={() => setRejecting(true)}
          >
            {t("Reject")}
          </Button>
          <Button
            className="h-11 flex-1"
            disabled={busy}
            onClick={() =>
              void run(() => accept({ variables: { id: order.id } }))
            }
          >
            {t("Accept")}
          </Button>
        </div>
      )}
      {message}
    </article>
  )
}

function FailedSync({
  order,
  onDone,
}: {
  order: DeliveryOrder
  onDone: () => Promise<unknown>
}) {
  const { t } = useLanguage()
  const [retry] = useMutation(RETRY_DELIVERY_SYNC)
  const { busy, run, message } = useAction(onDone)
  const [sent, setSent] = useState(false)
  return (
    <article aria-label={deliveryLabel(order)}>
      <h3 className="text-sm font-semibold">
        {[deliveryLabel(order), order.ticketNumber].filter(Boolean).join(" · ")}
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {t(
          "The delivery app doesn’t have this order’s latest status. Carry on, and update it in their app if this stays here."
        )}
      </p>
      <Button
        variant="outline"
        className="mt-3 h-11"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await retry({ variables: { id: order.id } })
            setSent(true)
          })
        }
      >
        {t(sent ? "Trying again…" : "Try again")}
      </Button>
      {message}
    </article>
  )
}
