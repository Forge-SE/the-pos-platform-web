import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { ClockIcon, SpinnerGapIcon } from "@phosphor-icons/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { RegularNote, RegularsProvider } from "@/features/orders/regulars"
import { useLanguage } from "@/components/language-provider"
import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { useListMotion } from "@/components/motion/use-list-motion"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatMoney } from "@/features/menu/model"
import { POLL_INTERVAL } from "@/lib/polling"
import { diningLabel, orderStatusTone, statusLabels } from "./labels"
import {
  actionIcon,
  actionLabel,
  elapsedLabel,
  elapsedMinutes,
  errorCode,
  mergeActiveOrder,
  nextStatus,
} from "./kitchen-flow"
import type { ActiveStatus, OrderStatus } from "./kitchen-flow"
import { queueFor, sourceLabel } from "./live-queue-model"
import type { QueueFilter } from "./live-queue-model"
import {
  CheckPaymentButton,
  ManualMomoDetails,
  MomoProofDetails,
  PAYMENT_STATE_FIELDS,
  PaymentBadge,
} from "./payment-state"
import { isPaid } from "./payment-state-model"
import type { PaymentState } from "./payment-state-model"
import { MOMO_ATTEMPT_FIELDS, MomoRetryPanel } from "./momo-retry-panel"
import type { MomoRetryAttempt } from "./momo-retry-panel"
import { OrderAgeFilter, useShowStale } from "./order-age-filter"
import { splitByAge } from "./order-age"
import { TakeOrderPayment } from "./take-payment-dialog"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"
import {
  OrderGuestDetails,
  AddedBy,
  OrderPointBadge,
} from "@/features/qr-ordering/order-guest-details"
import { ORDER_GUEST_FIELDS } from "@/features/qr-ordering/operations"
import type { OrderGuestFields } from "@/features/qr-ordering/operations"
import { DeliveryBadge, OffMenuNote } from "@/features/delivery/delivery-badge"
import { ORDER_DELIVERY_FIELDS, isOffMenu } from "@/features/delivery/model"
import type { OrderDelivery } from "@/features/delivery/model"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { uiAction } from "@/lib/analytics/ui-actions"
import { hasPermission } from "@/lib/permissions"
import { cooks } from "@/lib/roles"

interface QueueOrder extends OrderGuestFields, PaymentState {
  id: string
  ticketNumber: string
  customerName: string | null
  customerPhone: string | null
  deliveryAddress: string | null
  delivery?: OrderDelivery | null
  status: OrderStatus
  diningType: string
  notes: string | null
  total: number
  version: number
  createdAt: string
  updatedAt: string
  momoAttempt: MomoRetryAttempt | null
  items: Array<{
    id: string
    menuItemId?: string | null
    name: string
    quantity: number
    notes: string | null
    modifiers: Array<{ id: string; name: string }>
  }>
}

type ActiveOrder = QueueOrder & { status: ActiveStatus }

const QUEUE_FIELDS = gql`
  fragment QueueOrderFields on Order {
    id
    ticketNumber
    customerName
    customerPhone
    deliveryAddress
    ${ORDER_DELIVERY_FIELDS}
    status
    diningType
    notes
    total
    version
    createdAt
    updatedAt
    ...OrderPaymentStateFields
    momoAttempt {
      ...MomoRetryAttemptFields
    }
    ${ORDER_GUEST_FIELDS}
    items {
      id
      menuItemId
      name
      quantity
      notes
      modifiers {
        id
        name
      }
    }
  }
  ${MOMO_ATTEMPT_FIELDS}
  ${PAYMENT_STATE_FIELDS}
`

const QUEUE_QUERY = gql`
  query OrderKitchenQueue {
    activeOrders {
      ...QueueOrderFields
    }
  }
  ${QUEUE_FIELDS}
`

const CREATED = gql`
  subscription QueueOrderCreated {
    orderCreated {
      ...QueueOrderFields
    }
  }
  ${QUEUE_FIELDS}
`

const STATUS_CHANGED = gql`
  subscription QueueOrderStatusChanged {
    orderStatusChanged {
      ...QueueOrderFields
    }
  }
  ${QUEUE_FIELDS}
`

const PAYMENT_CHANGED = gql`
  subscription QueueOrderPaymentChanged {
    orderPaymentChanged {
      ...QueueOrderFields
    }
  }
  ${QUEUE_FIELDS}
`

const ADVANCE = gql`
  mutation AdvanceQueueOrder($orderId: ID!, $status: OrderStatus!) {
    updateOrderStatus(orderId: $orderId, status: $status) {
      ...QueueOrderFields
    }
  }
  ${QUEUE_FIELDS}
`

interface QueueData {
  activeOrders: QueueOrder[]
}

/**
 * Every order that still needs work, from any source, with whether it is paid
 * and one button for its next step. The right-hand side of Order & Kitchen.
 */
export function LiveQueue({
  onCount,
}: {
  /** Tells the page how many orders are waiting, for the phone switch. */
  onCount?: (count: number) => void
}) {
  const { t } = useLanguage()
  const [filter, setFilter] = useState<QueueFilter>("ALL")
  const [now, setNow] = useState(() => Date.now())
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [paying, setPaying] = useState<QueueOrder | null>(null)
  const [unpaid, setUnpaid] = useState<ActiveOrder | null>(null)
  const profile = getAccessTokenProfile()
  const canAdvance = cooks(profile) && hasPermission(profile, "ORDERS_ADVANCE")
  const canPay = hasPermission(profile, "PAYMENTS_RECORD")

  const { data, loading, error, refetch, subscribeToMore } =
    useQuery<QueueData>(QUEUE_QUERY, {
      // Kept current by the subscriptions below. The slow poll covers a live
      // connection that dropped, so a paid order never stays "Awaiting payment".
      pollInterval: POLL_INTERVAL.FALLBACK,
      fetchPolicy: "cache-and-network",
    })
  const [updateStatus] = useMutation<
    { updateOrderStatus: QueueOrder },
    { orderId: string; status: OrderStatus }
  >(ADVANCE)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const stops = [CREATED, STATUS_CHANGED, PAYMENT_CHANGED].map((document) =>
      subscribeToMore<Record<string, QueueOrder>>({
        document,
        updateQuery: (
          _unsafe,
          { complete, previousData, subscriptionData }
        ) => {
          const order = Object.values(subscriptionData.data).find(
            (value) => typeof value === "object"
          )
          if (!complete || !order) return
          return {
            ...previousData,
            activeOrders: mergeActiveOrder(previousData.activeOrders, order),
          }
        },
      })
    )
    return () => stops.forEach((stop) => stop())
  }, [subscribeToMore])

  const { live, stale } = useMemo(
    () => splitByAge(queueFor(data?.activeOrders ?? [], "ALL"), now),
    [data?.activeOrders, now]
  )
  const { showStale, setShowStale } = useShowStale(stale.length)
  const shown = showStale ? stale : live
  const orders = useMemo(() => queueFor(shown, filter), [shown, filter])
  const countOf = (status: ActiveStatus) =>
    shown.filter((order) => order.status === status).length
  useEffect(() => onCount?.(live.length), [live.length, onCount])

  async function advance(order: ActiveOrder) {
    if (!canAdvance || pendingId) return
    const next = nextStatus[order.status]
    setNotice(null)
    setPendingId(order.id)
    try {
      await updateStatus({
        variables: { orderId: order.id, status: next },
        optimisticResponse: {
          updateOrderStatus: {
            ...order,
            status: next,
            version: order.version + 1,
            updatedAt: new Date().toISOString(),
          },
        },
      })
    } catch (caught) {
      await refetch().catch(() => undefined)
      setNotice(
        errorCode(caught) === "CONFLICT"
          ? "That order changed on another device. The list is up to date again."
          : "The order could not be updated. Check the connection and try again."
      )
    } finally {
      setPendingId(null)
    }
  }

  function tap(order: ActiveOrder) {
    // Handing over an order nobody paid for is allowed, but never by accident.
    if (order.status === "READY" && !isPaid(order.paymentStatus))
      setUnpaid(order)
    else void advance(order)
  }
  // Never changes, so one update redraws one card, not the whole list.
  const latestTap = useRef(tap)
  useLayoutEffect(() => {
    latestTap.current = tap
  })
  const onAdvance = useCallback(
    (order: ActiveOrder) => latestTap.current(order),
    []
  )
  const onPay = useCallback((order: ActiveOrder) => setPaying(order), [])
  const onRefresh = useCallback(
    () => void refetch().catch(() => undefined),
    [refetch]
  )

  const listRef = useRef<HTMLUListElement>(null)
  useListMotion(listRef)

  return (
    <RegularsProvider orders={data?.activeOrders}>
      <section
        aria-label={t("Live orders")}
        className="flex h-full min-h-0 flex-col bg-muted/20"
      >
        <div className="shrink-0 px-4 pt-4 md:pt-5 lg:pt-8">
          <h2 className="hidden text-xl font-semibold tracking-[-0.03em] md:block">
            {t("Live orders")}
          </h2>
          <div className="md:mt-3">
            <MobileTabs
              compact
              label="Order stage"
              value={filter}
              onChange={(value) => setFilter(value as QueueFilter)}
              items={[
                { id: "ALL", label: "All" },
                { id: "NEW", label: "New", count: countOf("NEW") || undefined },
                {
                  id: "PREPARING",
                  label: "Preparing",
                  count: countOf("PREPARING") || undefined,
                },
                {
                  id: "READY",
                  label: "Ready",
                  count: countOf("READY") || undefined,
                },
              ]}
            />
          </div>
          <OrderAgeFilter
            className="mt-3"
            liveCount={live.length}
            staleCount={stale.length}
            showStale={showStale}
            onChange={setShowStale}
          />
          {notice && (
            <p
              role="status"
              className="mt-3 rounded-lg bg-warning px-3 py-2 text-sm text-warning-foreground"
            >
              {notice}
            </p>
          )}
        </div>
        <div className="content-region min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {error && !data ? (
            <ErrorState
              title="Orders couldn’t load."
              description="Check the connection and try again."
              onRetry={refetch}
            />
          ) : loading && !data ? (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="h-40 animate-pulse rounded-xl bg-muted motion-reduce:animate-none"
                />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <EmptyState
              title={filter === "ALL" ? "No live orders" : "Nothing here"}
              description="New orders from the till, QR codes and the phone appear here by themselves."
            />
          ) : (
            <ul ref={listRef} className="space-y-3">
              {orders.map((order) => (
                <QueueCard
                  key={order.id}
                  order={order}
                  now={now}
                  canAdvance={canAdvance}
                  canPay={canPay}
                  pending={pendingId === order.id}
                  onAdvance={onAdvance}
                  onPay={onPay}
                  onRefresh={onRefresh}
                />
              ))}
            </ul>
          )}
        </div>
        {paying && (
          <TakeOrderPayment
            order={paying}
            onClose={() => setPaying(null)}
            onPaid={onRefresh}
          />
        )}
        {unpaid && (
          <PricingDialog
            open
            onOpenChange={(open) => !open && setUnpaid(null)}
            title={`Order ${unpaid.ticketNumber} isn’t paid`}
            description={`Some or all of its ${formatMoney(unpaid.total)} is still owed. Complete it only if you’ll collect the money later.`}
          >
            <div className="grid gap-2">
              {canPay && unpaid.paymentStatus !== "PENDING" && (
                <Button
                  className="h-11"
                  onClick={() => {
                    setPaying(unpaid)
                    setUnpaid(null)
                  }}
                >
                  {t("Take payment")}
                </Button>
              )}
              <Button
                className="h-11"
                variant="outline"
                onClick={() => {
                  void advance(unpaid)
                  setUnpaid(null)
                }}
              >
                {t("Complete without payment")}
              </Button>
            </div>
          </PricingDialog>
        )}
      </section>
    </RegularsProvider>
  )
}

const QueueCard = memo(function QueueCard({
  order,
  now,
  canAdvance,
  canPay,
  pending,
  onAdvance,
  onPay,
  onRefresh,
}: {
  order: ActiveOrder
  now: number
  canAdvance: boolean
  canPay: boolean
  pending: boolean
  onAdvance: (order: ActiveOrder) => void
  onPay: (order: ActiveOrder) => void
  onRefresh: () => void
}) {
  const { t } = useLanguage()
  const Icon = actionIcon[order.status]
  const late = elapsedMinutes(order.createdAt, now) >= 20
  // A MoMo prompt has its own next step: check it, or charge again.
  const momo =
    (order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED") &&
    order.momoAttempt
  return (
    <li
      data-motion-id={order.id}
      className="rounded-xl border border-border/70 bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold tabular-nums">
          {order.ticketNumber}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge tone={orderStatusTone(order.status)}>
            {statusLabels[order.status]}
          </StatusBadge>
          <PaymentBadge order={order} />
        </div>
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {t(sourceLabel(order))}
        </span>
        {sourceLabel(order) !== "Delivery" && (
          <span>· {diningLabel(order.diningType)}</span>
        )}
        <OrderPointBadge order={order} />
        {order.orderPoint?.kind === "TABLE" && <AddedBy order={order} />}
        <DeliveryBadge order={order} />
        <span
          className={`ml-auto inline-flex items-center gap-1 tabular-nums ${late ? "font-semibold text-destructive" : ""}`}
        >
          <ClockIcon aria-hidden="true" className="size-3.5" />
          {elapsedLabel(order.createdAt, now)}
        </span>
      </p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-semibold tabular-nums">{item.quantity}×</span>{" "}
            <span className="font-medium">{item.name}</span>
            {isOffMenu(order, item) && <OffMenuNote />}
            {item.modifiers.length > 0 && (
              <span className="block pl-6 text-xs text-muted-foreground">
                {item.modifiers.map((modifier) => modifier.name).join(", ")}
              </span>
            )}
            {item.notes && (
              <span className="block pl-6 text-xs font-medium text-destructive">
                Note: {item.notes}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted-foreground tabular-nums">
        {t("Total")} {formatMoney(order.total)}
      </p>
      {order.notes && (
        <p className="mt-2 rounded-lg bg-warning px-3 py-2 text-xs text-warning-foreground">
          {order.notes}
        </p>
      )}
      <OrderGuestDetails order={order} className="mt-2" />
      <RegularNote orderId={order.id} className="mt-2" />
      {(order.customerName || order.customerPhone || order.deliveryAddress) && (
        <p className="ph-mask mt-2 text-xs text-muted-foreground">
          {[order.customerName, order.customerPhone, order.deliveryAddress]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <MomoProofDetails proof={order.momoPayment} className="mt-2" />
      <ManualMomoDetails payment={order.manualMomoPayment} className="mt-2" />
      {!momo && (
        <CheckPaymentButton
          order={order}
          onChecked={onRefresh}
          className="mt-3"
        />
      )}
      {momo && canPay && (
        <div className="mt-3 border-t border-border/60 pt-3">
          <MomoRetryPanel
            compact
            order={order}
            attempt={momo}
            onChanged={onRefresh}
          />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {canPay &&
          (order.paymentStatus === "UNPAID" ||
            order.paymentStatus === "FAILED") && (
            <Button
              variant="outline"
              className="h-11 flex-1"
              onClick={() => onPay(order)}
              {...uiAction("queue_payment_opened")}
            >
              {t("Take payment")}
            </Button>
          )}
        <Button
          className="h-11 flex-1"
          variant={order.status === "READY" ? "secondary" : "default"}
          disabled={!canAdvance || pending}
          onClick={() => onAdvance(order)}
          {...uiAction("kitchen_order_advanced", { from_status: order.status })}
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
          {t(actionLabel[order.status])}
        </Button>
      </div>
    </li>
  )
})
