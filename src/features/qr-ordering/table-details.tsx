import { MotionList } from "@/components/motion/motion-list"
import { useEffect, useRef, useState } from "react"
import { useQuery } from "@apollo/client/react"

import { ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { formatPesewas } from "./labels"
import { AddedBy } from "./order-guest-details"
import { OrderingSwitch, takesOrders } from "./ordering-switch"
import { SettleTable } from "./settle-table"
import { TABLE_VISIT_ORDERS } from "./operations"
import type { FloorTable, FloorVisit, ServiceRequest } from "./operations"
import {
  ClearTable,
  PaymentCount,
  RequestCard,
  minutesSince,
} from "./table-cards"

const ORDER_STATUS: Record<string, string> = {
  NEW: "New",
  PREPARING: "Preparing",
  READY: "Ready",
  COMPLETED: "Served",
}

const METHOD: Record<string, string> = {
  CASH: "Cash",
  MOMO: "MoMo",
  MOMO_MANUAL: "MoMo to our number",
  TRANSFER: "Transfer",
  CARD: "Card",
  ROOM: "Charged to room",
}

export function TableDetails({
  table,
  requests,
  now,
  changes,
  canPause,
  onClose,
}: {
  table: FloorTable | undefined
  requests: ServiceRequest[]
  now: number
  changes: number
  canPause: boolean
  onClose: () => void
}) {
  const { t } = useLanguage()
  // Keeps the last table on screen while the panel slides away.
  const [last, setLast] = useState(table)
  if (table && table !== last) setLast(table)
  const shown = table ?? last
  const visit = shown?.visit
  return (
    <MenuDialog
      drawer
      open={Boolean(table)}
      onOpenChange={(open) => !open && onClose()}
      title={shown?.label ?? ""}
      description={[
        shown?.area,
        visit
          ? `${t("Opened")} ${minutesSince(visit.openedAt, now)}`
          : t("Free"),
        shown && !takesOrders(shown) && t("QR ordering is off"),
      ]
        .filter(Boolean)
        .join(" · ")}
      footer={
        shown && visit ? (
          <div
            key={visit.id}
            className="flex flex-wrap items-center justify-end gap-2"
          >
            <ClearTable
              sessionId={visit.id}
              label={shown.label}
              settled={visit.remaining <= 0}
              onCleared={onClose}
            />
            <SettleTable
              sessionId={visit.id}
              label={shown.label}
              remaining={visit.remaining}
            />
          </div>
        ) : undefined
      }
    >
      {requests.length > 0 && (
        <MotionList className="mb-6 grid gap-2">
          {requests.map((request) => (
            <RequestCard key={request.id} request={request} now={now} />
          ))}
        </MotionList>
      )}
      {visit ? (
        <Tab key={visit.id} visit={visit} changes={changes} />
      ) : (
        <p className="rounded-md border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground">
          {t("No one is at this table.")}
        </p>
      )}
      {canPause && shown && (
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-border/70 pt-4">
          <div>
            <p className="text-sm font-medium">{t("Phone ordering")}</p>
            <p className="text-xs text-muted-foreground">
              {t(
                takesOrders(shown)
                  ? "Guests here can order from their phone."
                  : "Off. Guests can still see the menu and pay."
              )}
            </p>
          </div>
          <OrderingSwitch
            label={`${t("Phone ordering")}, ${shown.label}`}
            tables={[shown]}
          />
        </div>
      )}
    </MenuDialog>
  )
}

function Tab({ visit, changes }: { visit: FloorVisit; changes: number }) {
  const { t } = useLanguage()
  const { data, loading, error, refetch } = useQuery(TABLE_VISIT_ORDERS, {
    variables: { sessionId: visit.id },
    fetchPolicy: "cache-and-network",
  })
  const seenChanges = useRef(changes)
  useEffect(() => {
    if (seenChanges.current === changes) return
    seenChanges.current = changes
    // The orders already shown stay up if this fails; the next change retries.
    refetch().catch(() => undefined)
  }, [changes, refetch])

  return (
    <>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        {[
          { label: "Total", amount: visit.total },
          { label: "Paid", amount: visit.paid },
          { label: "Remaining", amount: visit.remaining },
        ].map(({ label, amount }) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{t(label)}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">
              {formatPesewas(amount)}
            </dd>
            {label === "Paid" && <PaymentCount count={visit.paymentCount} />}
          </div>
        ))}
      </dl>
      <h3 className="mt-6 text-sm font-semibold">{t("Orders")}</h3>
      {loading && !data ? (
        <LoadingState label="orders" />
      ) : error && !data ? (
        <ErrorState title="Could not load orders" onRetry={() => refetch()} />
      ) : !data?.tableVisitOrders.length ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Nothing ordered yet.")}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-border/70">
          {data.tableVisitOrders.map(({ order, payments, remaining }) => (
            <li key={order.id} className="py-3 text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-medium">
                  {order.ticketNumber}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {t(ORDER_STATUS[order.status] ?? order.status)}
                  </span>
                </p>
                <p className="font-medium tabular-nums">
                  {formatPesewas(order.total)}
                </p>
              </div>
              <p className="mt-1 text-muted-foreground">
                {order.items
                  .map((item) => `${item.quantity}× ${item.name}`)
                  .join(", ")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                <AddedBy order={order} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {[
                  ...payments.map(
                    (payment) =>
                      `${t(METHOD[payment.method] ?? payment.method)} ${formatPesewas(payment.amount)}`
                  ),
                  remaining > 0 && `${formatPesewas(remaining)} ${t("to pay")}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
