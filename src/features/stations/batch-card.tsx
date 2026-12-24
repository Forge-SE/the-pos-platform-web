import { useEffect, useState } from "react"
import { PrinterIcon, SpinnerGapIcon, StackIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import { OffMenuNote } from "@/features/delivery/delivery-badge"
import type { OrderDelivery } from "@/features/delivery/model"
import { OrderGuestDetails } from "@/features/qr-ordering/order-guest-details"
import type { OrderGuestFields } from "@/features/qr-ordering/operations"
import { actionIcon } from "@/features/orders/kitchen-flow"
import { uiAction } from "@/lib/analytics/ui-actions"
import { batchLines, secondsLeft } from "./model"
import type { Batch, StationTicket } from "./model"

interface BatchOrder extends OrderGuestFields {
  id: string
  ticketNumber: string
  notes: string | null
  stationTicket?: StationTicket
  delivery?: OrderDelivery | null
  items: Array<{
    id: string
    menuItemId?: string | null
    name: string
    quantity: number
    notes: string | null
    stationId: string | null
    modifiers: Array<{ name: string }>
  }>
}

/** Several orders' tickets as one, with the same items added together. */
export function BatchCard<T extends BatchOrder>({
  batch,
  placeOf,
  canAdvance,
  readOnly,
  pending,
  onAdvance,
  onPrint,
}: {
  batch: Batch<T>
  /** The table, or the order's own number when it has none. */
  placeOf: (order: T) => string
  canAdvance: boolean
  readOnly: boolean
  pending: boolean
  onAdvance: (batch: Batch<T>) => void
  onPrint: (batch: Batch<T>) => void
}) {
  const { t } = useLanguage()
  const status = batch.orders[0].stationTicket?.status ?? "NEW"
  const [now, setNow] = useState(() => Date.now())
  const left = status === "NEW" ? secondsLeft(batch.closesAt, now) : 0
  const gathering = left > 0
  useEffect(() => {
    if (!gathering) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [gathering])
  const Icon = actionIcon[status]
  const notes = batch.orders.filter((order) => order.notes)

  return (
    <article
      data-motion-id={batch.id}
      className="overflow-hidden rounded-xl border border-secondary/60 bg-card"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <p className="flex items-center gap-2 text-base font-semibold">
          <StackIcon aria-hidden="true" className="size-4" />
          {batch.orders.length} {t("orders together")}
        </p>
        {gathering && (
          <span className="rounded-lg bg-info px-2.5 py-1 text-xs font-semibold text-info-foreground tabular-nums">
            {t("Gathering")} · {left}s
          </span>
        )}
      </div>
      <ul className="mt-3 divide-y divide-border/60 border-t border-border/60 px-4">
        {batchLines(batch.orders).map((line) => (
          <li key={line.key} className="py-3 text-sm">
            <p className="text-base font-semibold">
              <span className="tabular-nums">{line.quantity}×</span> {line.name}
            </p>
            {line.offMenu && <OffMenuNote />}
            {line.modifiers.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {line.modifiers.join(", ")}
              </p>
            )}
            {line.notes && (
              <p className="text-xs font-medium text-destructive">
                {t("Note")}: {line.notes}
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {line.for
                .map(({ order, quantity }) => `${placeOf(order)} ×${quantity}`)
                .join(" · ")}
            </p>
          </li>
        ))}
      </ul>
      {batch.orders.map((order) =>
        order.guestProfile ? (
          <div key={order.id} className="mx-4 mb-3">
            <p className="text-xs font-semibold">{placeOf(order)}</p>
            <OrderGuestDetails order={order} className="mt-1" />
          </div>
        ) : null
      )}
      {notes.length > 0 && (
        <ul className="mx-4 mb-3 space-y-1 rounded-lg bg-warning px-3 py-2 text-xs text-warning-foreground">
          {notes.map((order) => (
            <li key={order.id}>
              <span className="font-semibold">{placeOf(order)}:</span>{" "}
              {order.notes}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="flex gap-2 border-t border-border/60 p-3">
          <Button
            variant="outline"
            size="icon"
            aria-label={t("Print these orders together")}
            title={t("Print these orders together")}
            onClick={() => onPrint(batch)}
          >
            <PrinterIcon aria-hidden="true" />
          </Button>
          <Button
            className="min-w-0 flex-1"
            disabled={!canAdvance || pending}
            onClick={() => onAdvance(batch)}
            {...uiAction("kitchen_order_advanced", { from_status: status })}
          >
            {pending ? (
              <SpinnerGapIcon
                aria-hidden="true"
                data-icon="inline-start"
                className="animate-spin motion-reduce:animate-none"
              />
            ) : (
              <Icon aria-hidden="true" data-icon="inline-start" />
            )}
            {t(
              pending
                ? "Updating…"
                : status === "NEW"
                  ? "Start all"
                  : "Mark all ready"
            )}
          </Button>
        </div>
      )}
    </article>
  )
}
