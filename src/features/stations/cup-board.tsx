import { CheckCircleIcon, CoffeeIcon } from "@phosphor-icons/react"

import { EmptyState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { elapsedLabel } from "@/features/orders/kitchen-flow"
import type { ActiveStatus } from "@/features/orders/kitchen-flow"
import { queueFor } from "@/features/orders/live-queue-model"
import type { OrderGuestFields } from "@/features/qr-ordering/operations"
import { OrderGuestDetails } from "@/features/qr-ordering/order-guest-details"
import { uiAction } from "@/lib/analytics/ui-actions"

interface CupOrder extends OrderGuestFields {
  id: string
  ticketNumber: string
  customerName?: string | null
  status: ActiveStatus
  createdAt: string
  notes: string | null
  waitingFor?: string[]
  items: Array<{
    id: string
    name: string
    quantity: number
    notes: string | null
    modifiers: Array<{ id: string; name: string }>
  }>
}

/** A barista's screen: what to make, oldest first, readable from a distance. */
export function CupBoard<T extends CupOrder>({
  orders,
  loading,
  now,
  placeOf,
  canAdvance,
  pendingOrderId,
  onAdvance,
}: {
  orders: T[]
  loading: boolean
  now: number
  /** The table, or the order's own number when it has none. */
  placeOf: (order: T) => string
  canAdvance: boolean
  pendingOrderId: string | null
  onAdvance: (order: T) => void
}) {
  const { t } = useLanguage()
  const queue = queueFor(orders, "ALL")
  const making = queue.filter(({ status }) => status !== "READY")
  const ready = queue.filter(({ status }) => status === "READY")
  const nameOf = (order: T) =>
    order.customerName?.trim() ||
    order.guestProfile?.displayName?.trim() ||
    placeOf(order)

  if (loading && !orders.length)
    return (
      <div className="mt-6 h-72 animate-pulse rounded-2xl bg-muted/30 motion-reduce:animate-none" />
    )
  return (
    <>
      {ready.length > 0 && (
        <section aria-labelledby="cups-ready" className="mt-6">
          <h2 id="cups-ready" className="text-lg font-semibold">
            {t("Ready to collect")}
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {ready.map((order) => {
              const waiting = order.waitingFor?.length
                ? `${t("Waiting for")} ${order.waitingFor.join(", ")}`
                : null
              return (
                <li key={order.id} className="max-w-full">
                  <Button
                    variant="outline"
                    className="h-auto min-h-14 max-w-full gap-3 px-4 text-left whitespace-normal"
                    disabled={
                      !canAdvance ||
                      pendingOrderId === order.id ||
                      Boolean(waiting)
                    }
                    onClick={() => onAdvance(order)}
                    {...uiAction("kitchen_order_advanced", {
                      from_status: order.status,
                    })}
                  >
                    <span className="ph-mask min-w-0 text-2xl font-bold break-words">
                      {nameOf(order)}
                    </span>
                    <span className="text-sm">
                      {order.ticketNumber}
                      <span className="block font-semibold">
                        {waiting ?? t("Collected")}
                      </span>
                    </span>
                    {!waiting && (
                      <CheckCircleIcon aria-hidden="true" className="size-6" />
                    )}
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {making.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={<CoffeeIcon aria-hidden="true" />}
          title="Nothing to make."
          description="New orders appear here, oldest first."
        />
      ) : (
        <ol
          aria-label={t("To make")}
          className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] items-start gap-4"
        >
          {making.map((order) => (
            <li
              key={order.id}
              className={`rounded-2xl border-2 bg-card p-4 ${order.status === "PREPARING" ? "border-secondary" : "border-border"}`}
            >
              <h2 className="ph-mask line-clamp-2 text-4xl leading-tight font-bold break-words">
                {nameOf(order)}
              </h2>
              <p className="mt-1 text-lg text-muted-foreground tabular-nums">
                {[
                  order.ticketNumber,
                  order.orderPoint?.label,
                  elapsedLabel(order.createdAt, now),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <ul className="mt-3 divide-y divide-border/60 border-y border-border/60">
                {order.items.map((item) => (
                  <li key={item.id} className="py-3 break-words">
                    <p className="text-2xl font-semibold">
                      <span className="tabular-nums">{item.quantity}×</span>{" "}
                      {item.name}
                    </p>
                    {item.modifiers.map((modifier) => (
                      <p key={modifier.id} className="pl-4 text-2xl font-bold">
                        + {modifier.name}
                      </p>
                    ))}
                    {item.notes && (
                      <p className="pl-4 text-xl font-semibold text-destructive">
                        {t("Note")}: {item.notes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <OrderGuestDetails order={order} className="mt-3 [&]:text-xl" />
              {order.notes && (
                <p className="mt-3 text-xl font-semibold break-words text-destructive">
                  {t("Order note")}: {order.notes}
                </p>
              )}
              <Button
                className="mt-4 h-14 w-full text-xl"
                aria-label={`${t(order.status === "NEW" ? "Start" : "Mark ready")}: ${nameOf(order)}, ${order.ticketNumber}`}
                variant={order.status === "NEW" ? "secondary" : "default"}
                disabled={!canAdvance || pendingOrderId === order.id}
                onClick={() => onAdvance(order)}
                {...uiAction("kitchen_order_advanced", {
                  from_status: order.status,
                })}
              >
                {t(
                  pendingOrderId === order.id
                    ? "Updating…"
                    : order.status === "NEW"
                      ? "Start"
                      : "Mark ready"
                )}
              </Button>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
