import { MotionValue, useChangeCount } from "@/components/motion/motion-value"
import { useListMotion } from "@/components/motion/use-list-motion"
import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { highlightedStage, isStageVisible } from "./kitchen-stages"
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactNode } from "react"
import { gql } from "@apollo/client"
import {
  OrderGuestDetails,
  AddedBy,
  OrderPointBadge,
} from "@/features/qr-ordering/order-guest-details"
import { ORDER_GUEST_FIELDS } from "@/features/qr-ordering/operations"
import type { OrderGuestFields } from "@/features/qr-ordering/operations"
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"
import {
  ArrowRightIcon,
  ArrowsInIcon,
  ArrowsOutIcon,
  ClockIcon,
  ForkKnifeIcon,
  ListBulletsIcon,
  MagnifyingGlassIcon,
  PrinterIcon,
  SpinnerGapIcon,
  SquaresFourIcon,
  TextAaIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import { RegularNote, RegularsProvider } from "@/features/orders/regulars"
import { useLanguage } from "@/components/language-provider"
import { MealPreparationTime } from "@/components/meal-preparation-time"
import { EmptyState, ErrorState } from "@/components/content-state"
import { diningLabel } from "@/features/orders/labels"
import { DeliveryBadge, OffMenuNote } from "@/features/delivery/delivery-badge"
import { ORDER_DELIVERY_FIELDS, isOffMenu } from "@/features/delivery/model"
import type { OrderDelivery } from "@/features/delivery/model"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { cooks } from "@/lib/roles"
import { hasPermission } from "@/lib/permissions"
import { POLL_INTERVAL } from "@/lib/polling"
import { useUrlState } from "@/lib/url-state"
import { useTablePagination } from "@/lib/table-state"
import { uiAction } from "@/lib/analytics/ui-actions"
import { BatchCard } from "@/features/stations/batch-card"
import { CupBoard } from "@/features/stations/cup-board"
import {
  STATIONS,
  STATION_TICKET_FIELDS,
  atStation,
  batchTicketText,
  splitBatches,
  stationShown,
  ticketText,
} from "@/features/stations/model"
import type { AtStation, Batch, StationTicket } from "@/features/stations/model"
import { printTicket } from "@/features/stations/print-ticket"
import { StationParts } from "@/features/stations/station-parts"
import {
  saveCupView,
  savedCupView,
  setScreenStation,
  useReportScreen,
  useScreenStation,
} from "@/features/stations/station-screen"
import { OrderAgeFilter, useShowStale } from "./order-age-filter"
import { splitByAge } from "./order-age"
import {
  actionIcon,
  actionLabel,
  elapsedLabel,
  elapsedMinutes,
  errorCode,
  isActive,
  mergeActiveOrder,
  nextStatus,
} from "./kitchen-flow"
import type { ActiveStatus, OrderStatus } from "./kitchen-flow"
import {
  CheckPaymentButton,
  ManualMomoDetails,
  MomoProofDetails,
  PAYMENT_STATE_FIELDS,
  PaymentBadge,
  useLivePayments,
} from "./payment-state"
import type { PaymentState } from "./payment-state-model"

type ViewMode = "board" | "table" | "cups"

interface OrderModifier {
  id: string
  name: string
}

interface OrderItem {
  id: string
  menuItemId?: string | null
  name: string
  quantity: number
  preparationTimeMinutes: number | null
  notes: string | null
  imageUrl?: string | null
  stationId: string | null
  modifiers: OrderModifier[]
}

interface KitchenOrder extends OrderGuestFields, PaymentState {
  id: string
  customerName?: string | null
  customerPhone?: string | null
  ticketNumber: string
  status: OrderStatus
  diningType: "DINE_IN" | "TAKEAWAY" | "DELIVERY"
  delivery?: OrderDelivery | null
  notes: string | null
  version: number
  createdAt: string
  updatedAt: string
  items: OrderItem[]
  stationTickets: StationTicket[]
}

/** The whole order, or one station's part of it. */
type ShownOrder = AtStation<KitchenOrder>

interface ActiveOrdersData {
  activeOrders: KitchenOrder[]
}

interface OrderCreatedData {
  orderCreated: KitchenOrder
}

interface OrderStatusChangedData {
  orderStatusChanged: KitchenOrder
}

interface UpdateStatusData {
  updateOrderStatus: KitchenOrder
}

interface UpdateStatusVariables {
  orderId: string
  status: OrderStatus
}

// `createdBy` and `channel` are for the alarm: without them, every order added
// here would send the alarm back to the server for the whole list.
const ORDER_FIELDS = gql`
  fragment KitchenOrderFields on Order {
    id
    ticketNumber
    customerName
    customerPhone
    status
    diningType
    channel
    ${ORDER_DELIVERY_FIELDS}
    notes
    version
    createdAt
    updatedAt
    ...OrderPaymentStateFields
    ${ORDER_GUEST_FIELDS}
    ${STATION_TICKET_FIELDS}
    items {
      id
      menuItemId
      name
      quantity
      preparationTimeMinutes
      notes
      imageUrl
      stationId
      modifiers {
        id
        name
      }
    }
  }
  ${PAYMENT_STATE_FIELDS}
`

const ACTIVE_ORDERS_QUERY = gql`
  query KitchenActiveOrders {
    activeOrders {
      ...KitchenOrderFields
    }
  }
  ${ORDER_FIELDS}
`

const ORDER_CREATED_SUBSCRIPTION = gql`
  subscription KitchenOrderCreated {
    orderCreated {
      ...KitchenOrderFields
    }
  }
  ${ORDER_FIELDS}
`

const ORDER_STATUS_CHANGED_SUBSCRIPTION = gql`
  subscription KitchenOrderStatusChanged {
    orderStatusChanged {
      ...KitchenOrderFields
    }
  }
  ${ORDER_FIELDS}
`

const UPDATE_ORDER_STATUS = gql`
  mutation KitchenUpdateOrderStatus($orderId: ID!, $status: OrderStatus!) {
    updateOrderStatus(orderId: $orderId, status: $status) {
      ...KitchenOrderFields
    }
  }
  ${ORDER_FIELDS}
`

const UPDATE_STATION_TICKETS = gql`
  mutation KitchenUpdateStationTickets(
    $ticketIds: [ID!]!
    $status: StationTicketStatus!
  ) {
    updateStationTickets(ticketIds: $ticketIds, status: $status) {
      ...KitchenOrderFields
    }
  }
  ${ORDER_FIELDS}
`

const columns: Array<{
  status: ActiveStatus
  step: string
  title: string
  empty: string
  dot: string
  rail: string
}> = [
  {
    status: "NEW",
    step: "1",
    title: "NEW",
    empty: "New tickets will land here automatically.",
    dot: "bg-info-foreground",
    rail: "bg-info-foreground",
  },
  {
    status: "PREPARING",
    step: "2",
    title: "PREPARING",
    empty: "Orders being cooked will appear here.",
    dot: "bg-progress-foreground",
    rail: "bg-progress-foreground",
  },
  {
    status: "READY",
    step: "3",
    title: "READY",
    empty: "Finished orders waiting for handoff appear here.",
    dot: "bg-warning-foreground",
    rail: "bg-warning-foreground",
  },
]

function MealImage({
  name,
  imageUrl,
  size,
}: {
  name: string
  imageUrl?: string | null
  size: "md" | "sm"
}) {
  const cls = size === "md" ? "size-14 rounded-lg" : "size-8 rounded-md"
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        className={`${cls} shrink-0 object-cover outline outline-black/10`}
      />
    )
  }
  // Always render a visual: deterministic fallback from the dish name.
  const initial = (name.trim().charAt(0) || "?").toUpperCase()
  return (
    <span
      aria-hidden="true"
      className={`${cls} flex shrink-0 items-center justify-center bg-primary/20 text-sm font-bold text-secondary outline outline-black/5`}
    >
      {initial}
    </span>
  )
}

export function KitchenDisplay({
  readOnly = false,
  switcher,
}: {
  readOnly?: boolean
  switcher?: ReactNode
} = {}) {
  const { t } = useLanguage()
  const [view, setView] = useState<ViewMode>(() =>
    !readOnly && savedCupView() ? "cups" : "board"
  )
  const [search, setSearch] = useState("")
  const [fullscreenParam, setFullscreenParam] = useUrlState("fullscreen")
  const fullscreen = fullscreenParam === "1"
  const ownsFullscreen = useRef(false)
  const [now, setNow] = useState(() => Date.now())
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // Most recently touched ticket: slides to the top with a flash highlight.
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const highlightTimer = useRef<number | null>(null)

  function touchOrder(id: string) {
    setHighlightId(id)
    if (highlightTimer.current) window.clearTimeout(highlightTimer.current)
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), 2400)
  }

  function chooseView(next: ViewMode) {
    // The large view has no search box, so nothing may stay filtered out.
    if (next === "cups") setSearch("")
    if (!readOnly) saveCupView(next === "cups")
    setView(next)
  }
  const profile = getAccessTokenProfile()
  const canAdvance =
    !readOnly && cooks(profile) && hasPermission(profile, "ORDERS_ADVANCE")

  const client = useApolloClient()
  const { data, loading, error, refetch, subscribeToMore } =
    useQuery<ActiveOrdersData>(ACTIVE_ORDERS_QUERY, {
      // Fully websocket-driven via subscribeToMore below; no polling.
      fetchPolicy: "cache-and-network",
      notifyOnNetworkStatusChange: true,
    })
  const [updateStatus] = useMutation<UpdateStatusData, UpdateStatusVariables>(
    UPDATE_ORDER_STATUS
  )
  const [updateTickets] = useMutation<
    { updateStationTickets: KitchenOrder[] },
    { ticketIds: string[]; status: OrderStatus }
  >(UPDATE_STATION_TICKETS)

  // A cashier follows whole orders; only a working screen belongs to a station.
  const stationsQuery = useQuery(STATIONS, {
    skip: readOnly,
    pollInterval: POLL_INTERVAL.FALLBACK,
  })
  const stations = stationsQuery.data?.stations ?? []
  const screenStation = useScreenStation()
  const station = stationShown(stations, screenStation)
  const shownId = station?.id ?? null
  // This device's station was removed: keep showing orders, and say so.
  const [moved, setMoved] = useState(false)
  const removed = Boolean(stationsQuery.data) && shownId !== screenStation
  if (removed && !moved) setMoved(true)
  useEffect(() => {
    if (removed) setScreenStation(shownId)
  }, [removed, shownId])
  const { refetch: refetchStations } = stationsQuery
  useReportScreen(shownId, () => refetchStations().catch(() => undefined))

  useLivePayments()

  // Local clock for "Xm ago" labels only — not server polling.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const syncFullscreen = () => {
      if (!document.fullscreenElement && ownsFullscreen.current) {
        ownsFullscreen.current = false
        setFullscreenParam(null)
      }
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement)
        setFullscreenParam(null)
    }
    document.addEventListener("fullscreenchange", syncFullscreen)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen)
      document.removeEventListener("keydown", escape)
    }
  }, [setFullscreenParam])

  useEffect(
    () => () => {
      if (ownsFullscreen.current && document.fullscreenElement)
        void document.exitFullscreen().catch(() => undefined)
    },
    []
  )

  async function toggleFullscreen() {
    if (fullscreen) {
      setFullscreenParam(null)
      if (document.fullscreenElement && ownsFullscreen.current)
        await document.exitFullscreen().catch(() => undefined)
      ownsFullscreen.current = false
    } else {
      setFullscreenParam("1")
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        try {
          await document.documentElement.requestFullscreen()
          ownsFullscreen.current = true
        } catch {
          // Keep the expanded workspace when browser fullscreen is unavailable.
        }
      }
    }
  }

  useEffect(() => {
    const unsubscribeCreated = subscribeToMore<OrderCreatedData>({
      document: ORDER_CREATED_SUBSCRIPTION,
      updateQuery: (
        _unsafePrevious,
        { complete, previousData, subscriptionData }
      ) => {
        if (!complete) return
        const created = subscriptionData.data.orderCreated
        touchOrder(created.id)
        return {
          ...previousData,
          activeOrders: mergeActiveOrder(previousData.activeOrders, created),
        }
      },
    })
    const unsubscribeChanged = subscribeToMore<OrderStatusChangedData>({
      document: ORDER_STATUS_CHANGED_SUBSCRIPTION,
      updateQuery: (
        _unsafePrevious,
        { complete, previousData, subscriptionData }
      ) => {
        if (!complete) return
        const changed = subscriptionData.data.orderStatusChanged
        touchOrder(changed.id)
        return {
          ...previousData,
          activeOrders: mergeActiveOrder(previousData.activeOrders, changed),
        }
      },
    })
    return () => {
      unsubscribeCreated()
      unsubscribeChanged()
    }
  }, [subscribeToMore])

  const { live, stale } = useMemo(
    () =>
      splitByAge(
        (data?.activeOrders ?? [])
          .filter(isActiveOrder)
          .flatMap((order) =>
            station ? (atStation(order, station) ?? []) : order
          )
          .filter(isActiveOrder),
        now
      ),
    [data?.activeOrders, now, station]
  )
  const { showStale, setShowStale } = useShowStale(stale.length)
  const orders = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (
      (showStale ? stale : live)
        .filter(
          (order) =>
            !query ||
            order.ticketNumber.toLowerCase().includes(query) ||
            order.items.some((item) =>
              item.name.toLowerCase().includes(query)
            ) ||
            order.notes?.toLowerCase().includes(query)
        )
        // Most recently updated slides to the top; oldest first as tiebreak.
        .sort(
          (first, second) =>
            new Date(second.updatedAt).getTime() -
              new Date(first.updatedAt).getTime() ||
            new Date(first.createdAt).getTime() -
              new Date(second.createdAt).getTime()
        )
    )
  }, [live, search, showStale, stale])

  const counts = useMemo(
    () =>
      Object.fromEntries(
        columns.map((column) => [
          column.status,
          orders.filter((order) => order.status === column.status).length,
        ])
      ) as Record<ActiveStatus, number>,
    [orders]
  )

  function problem(mutationError: unknown) {
    setNotice(
      errorCode(mutationError) === "CONFLICT"
        ? "That ticket changed on another device. The board has been refreshed with its current status."
        : "The ticket could not be updated. Check the connection and try again."
    )
  }

  /** One station's tickets. The order follows when its last station is done. */
  async function advanceTickets(
    key: string,
    tickets: Array<StationTicket | undefined>
  ) {
    const status = tickets[0]?.status
    if (!canAdvance || !status || status === "READY") return
    setNotice(null)
    setPendingOrderId(key)
    try {
      await updateTickets({
        variables: {
          ticketIds: tickets.flatMap((ticket) => ticket?.id ?? []),
          status: nextStatus[status],
        },
      })
    } catch (mutationError) {
      await refetch().catch(() => undefined)
      problem(mutationError)
    } finally {
      setPendingOrderId(null)
    }
  }

  async function advance(shown: ShownOrder) {
    if (shown.stationTicket && shown.status !== "READY") {
      touchOrder(shown.id)
      return advanceTickets(shown.id, [shown.stationTicket])
    }
    // A station's ticket holds only its own items: work from the whole order.
    const order = data?.activeOrders.find(({ id }) => id === shown.id) ?? shown
    if (!isActive(order.status) || !canAdvance) return
    const next = nextStatus[order.status]
    const previous = order
    try {
      setNotice(null)
      setPendingOrderId(order.id)
      touchOrder(order.id)
      // Optimistic UI: move the ticket immediately; the subscription or
      // refetch reconciles afterwards. No success refetch needed.
      client.cache.updateQuery<ActiveOrdersData>(
        { query: ACTIVE_ORDERS_QUERY },
        (prev) => {
          if (!prev) return prev
          return {
            activeOrders: mergeActiveOrder(prev.activeOrders, {
              ...order,
              status: next,
              version: order.version + 1,
              updatedAt: new Date().toISOString(),
            }),
          }
        }
      )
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
    } catch (mutationError) {
      // Roll back to the server truth on failure.
      client.cache.updateQuery<ActiveOrdersData>(
        { query: ACTIVE_ORDERS_QUERY },
        (prev) => {
          if (!prev) return prev
          return {
            activeOrders: mergeActiveOrder(prev.activeOrders, previous),
          }
        }
      )
      await refetch()
      problem(mutationError)
    } finally {
      setPendingOrderId(null)
    }
  }
  // Never changes, so a tap redraws the tickets it touched, not all of them.
  const latestAdvance = useRef(advance)
  useLayoutEffect(() => {
    latestAdvance.current = advance
  })
  const onAdvance = useCallback(
    (order: ShownOrder) => void latestAdvance.current(order),
    []
  )
  const onAdvanceBatch = (batch: Batch<ShownOrder>) =>
    void advanceTickets(
      batch.id,
      batch.orders.map((order) => order.stationTicket)
    )
  const stationName = station?.name
  const onPrint = useCallback(
    (order: ShownOrder) =>
      printTicket(
        `${stationName ?? "Kitchen"} ${order.ticketNumber}`,
        ticketText(stationName ?? "Kitchen", order)
      ),
    [stationName]
  )
  const onPrintBatch = (batch: Batch<ShownOrder>) =>
    printTicket(
      `${stationName ?? "Kitchen"} ${batch.orders.length}`,
      batchTicketText(stationName ?? "Kitchen", batch.orders)
    )

  return (
    <RegularsProvider orders={data?.activeOrders}>
      <div
        className={`content-page mx-auto w-full max-w-[1680px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8 ${view === "table" ? "lg:flex lg:h-full lg:min-h-0 lg:flex-col" : ""} ${readOnly ? "lg:max-h-[calc(100svh-1rem)] lg:overflow-y-auto" : ""}`}
      >
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-emerald-700 uppercase dark:text-emerald-400">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-50 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-600" />
              </span>
              {t(readOnly ? "Live orders" : "Live kitchen")}
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-balance sm:text-4xl">
              {readOnly
                ? t("Order status")
                : (station?.name ?? t("Kitchen display"))}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {t(
                readOnly
                  ? "See each ticket move from new, to preparing, to ready."
                  : "Track incoming orders in real time and move every ticket through a clear, one-way cooking flow."
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {switcher}
            <Button
              variant="outline"
              size="icon"
              aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={fullscreen ? "Exit fullscreen (Esc)" : "Enter fullscreen"}
              aria-pressed={fullscreen}
              {...uiAction("fullscreen_toggled")}
              onClick={() => void toggleFullscreen()}
            >
              {fullscreen ? (
                <ArrowsInIcon aria-hidden="true" />
              ) : (
                <ArrowsOutIcon aria-hidden="true" />
              )}
            </Button>
          </div>
        </header>

        {stations.length > 0 && (
          <div className="mt-5 max-w-2xl">
            <MobileTabs
              label="Station"
              value={station?.id ?? "ALL"}
              onChange={(id) => {
                setMoved(false)
                setScreenStation(id === "ALL" ? null : id)
              }}
              items={[
                { id: "ALL", label: "All stations" },
                ...stations.map(({ id, name }) => ({ id, label: name })),
              ]}
            />
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
          {view === "board" && (
            <label className="relative min-w-0 sm:w-64">
              <MagnifyingGlassIcon
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search ticket or dish"
                className="h-10 w-full rounded-lg border border-input bg-muted/30 pr-3 pl-9 text-sm shadow-xs transition-[background-color,border-color,box-shadow] outline-none placeholder:text-muted-foreground focus:border-ring focus:bg-background focus:ring-3 focus:ring-ring/20"
              />
            </label>
          )}
          <div
            className={`grid rounded-lg border border-border/70 bg-muted/50 p-1 sm:ml-auto ${readOnly ? "grid-cols-2" : "grid-cols-3"}`}
            aria-label="Order view"
          >
            <ViewButton
              active={view === "board"}
              onClick={() => chooseView("board")}
              icon={<SquaresFourIcon aria-hidden="true" />}
            >
              Board
            </ViewButton>
            <ViewButton
              active={view === "table"}
              onClick={() => chooseView("table")}
              icon={<ListBulletsIcon aria-hidden="true" />}
            >
              Table
            </ViewButton>
            {!readOnly && (
              <ViewButton
                active={view === "cups"}
                onClick={() => chooseView("cups")}
                icon={<TextAaIcon aria-hidden="true" />}
              >
                {t("Large text")}
              </ViewButton>
            )}
          </div>
        </div>

        {!error && (
          <OrderAgeFilter
            className="mt-4"
            liveCount={live.length}
            staleCount={stale.length}
            showStale={showStale}
            onChange={setShowStale}
          />
        )}

        {!readOnly && !canAdvance && !loading && !error && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
            <WarningCircleIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <p>
              This role has a read-only view. Kitchen staff, managers, and
              owners can advance tickets.
            </p>
          </div>
        )}

        {moved && !removed && (
          <div
            role="status"
            className="mt-5 flex items-start justify-between gap-4 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100"
          >
            <span>
              {t("The station this screen was showing has been removed.")}{" "}
              {station
                ? `${t("It now shows")} ${station.name}.`
                : t("It now shows every order.")}
            </span>
            <button
              type="button"
              onClick={() => setMoved(false)}
              className="shrink-0 font-semibold underline underline-offset-4"
            >
              {t("Dismiss")}
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-5 flex items-start justify-between gap-4 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100"
          >
            <span className="flex items-start gap-3">
              <WarningCircleIcon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="shrink-0 font-semibold underline underline-offset-4"
            >
              Dismiss
            </button>
          </div>
        )}

        {error ? (
          <ErrorState
            className="mt-6"
            title="The kitchen board is offline"
            description="We couldn't load the latest tickets. Retry to reconcile anything missed while the connection was down."
            onRetry={refetch}
          />
        ) : view === "cups" ? (
          <CupBoard
            orders={orders}
            loading={loading}
            now={now}
            placeOf={placeOf}
            canAdvance={canAdvance}
            pendingOrderId={pendingOrderId}
            onAdvance={onAdvance}
          />
        ) : view === "board" ? (
          <BoardView
            orders={orders}
            counts={counts}
            loading={loading}
            searching={Boolean(search.trim())}
            now={now}
            canAdvance={canAdvance}
            readOnly={readOnly}
            pendingOrderId={pendingOrderId}
            highlightId={highlightId}
            onAdvance={onAdvance}
            onAdvanceBatch={onAdvanceBatch}
            onPrint={onPrint}
            onPrintBatch={onPrintBatch}
          />
        ) : (
          <TableView
            orders={orders}
            search={search}
            onSearchChange={setSearch}
            onRefresh={() => void refetch()}
            loading={loading}
            now={now}
            canAdvance={canAdvance}
            readOnly={readOnly}
            pendingOrderId={pendingOrderId}
            highlightId={highlightId}
            onAdvance={onAdvance}
          />
        )}
      </div>
    </RegularsProvider>
  )
}

function isActiveOrder<T extends KitchenOrder>(
  order: T
): order is T & { status: ActiveStatus } {
  return isActive(order.status)
}

/** Where to take it: the table, or the order's own number without one. */
function placeOf(order: KitchenOrder) {
  return order.orderPoint?.label ?? order.ticketNumber
}

function ViewButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold text-muted-foreground transition-[background-color,color,box-shadow] focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
    >
      <span className="[&>svg]:size-3.5">{icon}</span>
      {children}
    </button>
  )
}

function BoardView({
  orders,
  counts,
  loading,
  searching,
  now,
  canAdvance,
  readOnly,
  pendingOrderId,
  highlightId,
  onAdvance,
  onAdvanceBatch,
  onPrint,
  onPrintBatch,
}: {
  orders: Array<ShownOrder & { status: ActiveStatus }>
  counts: Record<ActiveStatus, number>
  loading: boolean
  searching: boolean
  now: number
  canAdvance: boolean
  readOnly: boolean
  pendingOrderId: string | null
  highlightId: string | null
  onAdvance: (order: ShownOrder) => void
  onAdvanceBatch: (batch: Batch<ShownOrder>) => void
  onPrint: (order: ShownOrder) => void
  onPrintBatch: (batch: Batch<ShownOrder>) => void
}) {
  const boardRef = useRef<HTMLElement>(null)
  useListMotion(boardRef)
  const [mobileStage, setMobileStage] = useState<string>("NEW")
  // The stage a tap is scrolling to, so columns passed on the way don't take
  // the highlight. Cleared on arrival, or when the user scrolls instead.
  const tappedStage = useRef<string | null>(null)
  const stopFollowingTap = () => {
    tappedStage.current = null
  }
  const moveStage = (status: string) => {
    setMobileStage(status)
    tappedStage.current = status
    const board = boardRef.current
    const index = columns.findIndex((column) => column.status === status)
    const target = board?.children[index] as HTMLElement | undefined
    if (board && target)
      board.scrollTo({
        left:
          target.offsetLeft -
          (board.firstElementChild as HTMLElement).offsetLeft,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      })
  }
  return (
    <div className="min-w-0 lg:contents">
      <div className="mt-5 lg:hidden">
        <MobileTabs
          label="Kitchen stages"
          value={mobileStage}
          onChange={moveStage}
          items={columns.map((column) => ({
            id: column.status,
            // A badge, not "(7)": the brand font draws "(7)" as a tiny glyph.
            label:
              column.status === "NEW"
                ? "New"
                : column.status === "PREPARING"
                  ? "Preparing"
                  : "Ready",
            count: counts[column.status],
          }))}
        />
      </div>
      <section
        ref={boardRef}
        onScroll={(event) => {
          const board = event.currentTarget
          const stages = Array.from(board.children) as HTMLElement[]
          if (!stages.length) return
          const start = stages[0].offsetLeft
          const boxes = stages.map((stage) => ({
            left: stage.offsetLeft - start,
            width: stage.offsetWidth,
          }))
          const view = { left: board.scrollLeft, width: board.clientWidth }
          const indexOf = (status: string) =>
            columns.findIndex((column) => column.status === status)
          if (tappedStage.current) {
            if (isStageVisible(boxes[indexOf(tappedStage.current)], view))
              tappedStage.current = null
            return
          }
          setMobileStage(
            (current) =>
              columns[highlightedStage(boxes, view, indexOf(current))].status
          )
        }}
        onPointerDown={stopFollowingTap}
        onWheel={stopFollowingTap}
        aria-label="Kitchen order board"
        tabIndex={0}
        className="mobile-kitchen-board mt-6 grid flex-1 gap-4 xl:grid-cols-3"
      >
        {columns.map((column) => {
          const columnOrders = orders.filter(
            (order) => order.status === column.status
          )
          return (
            <section
              key={column.status}
              aria-labelledby={`column-${column.status}`}
              className="relative flex min-w-0 flex-col rounded-2xl border border-border/70 bg-muted/20 pt-1"
            >
              <div
                aria-hidden="true"
                className={`absolute -top-[3px] right-6 left-6 h-1.5 rounded-full ${column.rail}`}
              />
              <header className="flex items-center justify-between gap-3 overflow-hidden rounded-t-2xl border-b border-border/60 bg-card/70 px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`size-2.5 shrink-0 rounded-full ${column.dot}`}
                  />
                  <h2
                    id={`column-${column.status}`}
                    className="truncate text-base font-semibold tracking-[-0.02em]"
                  >
                    {column.step}. {column.title}
                  </h2>
                </div>
                <span className="flex min-w-7 items-center justify-center rounded-full border border-border/70 bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">
                  <MotionValue value={counts[column.status]} />
                </span>
              </header>
              <div className="content-region min-h-64 space-y-3 p-3">
                {loading ? (
                  [0, 1].map((item) => (
                    <div
                      key={item}
                      className="h-64 animate-pulse rounded-xl bg-card motion-reduce:animate-none"
                    />
                  ))
                ) : columnOrders.length === 0 ? (
                  <EmptyState
                    icon={<ForkKnifeIcon />}
                    title={searching ? "No matching tickets" : "Column clear"}
                    description={
                      searching
                        ? "Try a ticket number, dish, or kitchen note."
                        : column.empty
                    }
                  />
                ) : (
                  splitBatches(columnOrders).map((entry) =>
                    "batch" in entry ? (
                      <BatchCard
                        key={entry.batch.id}
                        batch={entry.batch}
                        placeOf={placeOf}
                        canAdvance={canAdvance}
                        readOnly={readOnly}
                        pending={pendingOrderId === entry.batch.id}
                        onAdvance={onAdvanceBatch}
                        onPrint={onPrintBatch}
                      />
                    ) : (
                      <OrderCard
                        key={entry.order.id}
                        order={entry.order}
                        now={now}
                        canAdvance={canAdvance}
                        readOnly={readOnly}
                        pending={pendingOrderId === entry.order.id}
                        highlighted={highlightId === entry.order.id}
                        onAdvance={onAdvance}
                        onPrint={onPrint}
                      />
                    )
                  )
                )}
              </div>
            </section>
          )
        })}
      </section>
    </div>
  )
}

const OrderCard = memo(function OrderCard({
  order,
  now,
  canAdvance,
  readOnly,
  pending,
  highlighted = false,
  onAdvance,
  onPrint,
}: {
  order: ShownOrder & { status: ActiveStatus }
  now: number
  canAdvance: boolean
  readOnly: boolean
  pending: boolean
  highlighted?: boolean
  onAdvance: (order: ShownOrder) => void
  onPrint: (order: ShownOrder) => void
}) {
  const minutes = elapsedMinutes(order.createdAt, now)
  const isLate = minutes >= 20
  const ActionIcon = actionIcon[order.status]
  // Handed over as one: this part is done, another station's isn't.
  const waiting = order.status === "READY" && order.waitingFor?.length

  return (
    <article
      data-motion-id={order.id}
      className={`overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_oklch(0.25_0.03_155/0.06)] transition-[border-color,box-shadow] duration-(--motion-slow) ${
        highlighted
          ? "border-secondary shadow-[0_0_0_2px_var(--secondary)]"
          : "border-border/75"
      }`}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-semibold tracking-[0.01em] tabular-nums">
              {order.ticketNumber}
            </p>
            <StatusPill status={order.status} />
            <PaymentBadge order={order} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted-foreground">
            {diningLabel(order.diningType)}
            <OrderPointBadge order={order} />
            {order.orderPoint?.kind === "TABLE" && <AddedBy order={order} />}
            <DeliveryBadge order={order} />
          </p>
        </div>
        <span
          className={`inline-flex min-h-7 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
            isLate
              ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300"
              : "bg-muted text-muted-foreground"
          }`}
        >
          <ClockIcon aria-hidden="true" className="size-3.5" />
          {elapsedLabel(order.createdAt, now)}
        </span>
      </div>

      {!order.stationTicket && (
        <StationParts tickets={order.stationTickets} className="mx-4 mt-3" />
      )}
      <div className="mx-4 mt-3 border-t border-border/60" />
      <ul className="space-y-4 px-4 py-4">
        {order.items.map((item) => (
          <li key={item.id} className="flex gap-3 text-sm">
            <MealImage name={item.name} imageUrl={item.imageUrl} size="md" />
            <div className="min-w-0">
              <p className="leading-5 font-semibold">
                <span className="mr-1 tabular-nums">{item.quantity}×</span>
                {item.name}
              </p>
              {isOffMenu(order, item) && <OffMenuNote />}
              <MealPreparationTime
                minutes={item.preparationTimeMinutes}
                showUnset
              />
              {item.modifiers.length > 0 && (
                <ul className="mt-1.5 space-y-1 pl-5 text-xs leading-4 text-muted-foreground">
                  {item.modifiers.map((modifier) => (
                    <li
                      key={modifier.id}
                      className="relative before:absolute before:-left-3 before:content-['•']"
                    >
                      {modifier.name}
                    </li>
                  ))}
                </ul>
              )}
              {item.notes && (
                <p className="mt-1.5 pl-5 text-xs leading-4 font-medium text-red-600 dark:text-red-400">
                  Note: {item.notes}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>

      {(order.momoPayment || order.paymentStatus !== "PAID") && (
        <div className="mx-4 mb-3 empty:hidden">
          <MomoProofDetails proof={order.momoPayment} />
          <ManualMomoDetails payment={order.manualMomoPayment} />
          <CheckPaymentButton order={order} />
        </div>
      )}
      <OrderGuestDetails order={order} className="mx-4 mb-3" />
      <RegularNote orderId={order.id} className="mx-4 mb-3" />
      {(order.customerName || order.customerPhone) && (
        <dl className="mx-4 mb-3 grid gap-1 text-xs text-muted-foreground">
          {order.customerName && (
            <div>
              <dt className="inline font-medium">Customer: </dt>
              <dd className="ph-mask inline">{order.customerName}</dd>
            </div>
          )}
          {order.customerPhone && (
            <div>
              <dt className="inline font-medium">Phone: </dt>
              <dd className="ph-mask inline">{order.customerPhone}</dd>
            </div>
          )}
        </dl>
      )}
      {order.notes && (
        <div className="mx-4 mb-4 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <span className="font-semibold">Kitchen note:</span> {order.notes}
        </div>
      )}

      {!readOnly && (
        <div className="flex gap-2 border-t border-border/60 p-3">
          {order.stationTicket && (
            <Button
              variant="outline"
              size="icon"
              aria-label={`Print ticket ${order.ticketNumber}`}
              title="Print ticket"
              onClick={() => onPrint(order)}
            >
              <PrinterIcon aria-hidden="true" />
            </Button>
          )}
          <Button
            className="min-w-0 flex-1"
            variant={order.status === "READY" ? "secondary" : "default"}
            onClick={() => onAdvance(order)}
            {...uiAction("kitchen_order_advanced", {
              from_status: order.status,
            })}
            disabled={!canAdvance || pending || Boolean(waiting)}
          >
            {pending ? (
              <SpinnerGapIcon
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
                data-icon="inline-start"
              />
            ) : (
              <ActionIcon aria-hidden="true" data-icon="inline-start" />
            )}
            <span className="truncate">
              {pending
                ? "Updating…"
                : waiting
                  ? `Waiting for ${order.waitingFor?.join(", ")}`
                  : actionLabel[order.status]}
            </span>
            {!pending && !waiting && (
              <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
            )}
          </Button>
        </div>
      )}
    </article>
  )
})

function TableView({
  orders,
  search,
  onSearchChange,
  onRefresh,
  loading,
  now,
  canAdvance,
  readOnly,
  pendingOrderId,
  highlightId,
  onAdvance,
}: {
  orders: Array<ShownOrder & { status: ActiveStatus }>
  search: string
  onSearchChange: (value: string) => void
  onRefresh: () => void
  loading: boolean
  now: number
  canAdvance: boolean
  readOnly: boolean
  pendingOrderId: string | null
  highlightId: string | null
  onAdvance: (order: ShownOrder) => void
}) {
  const tableRef = useRef<HTMLDivElement>(null)
  useListMotion(tableRef)
  const paging = useTablePagination("kitchen")
  const visible = orders.slice(
    paging.windowStart(),
    (paging.pageIndex + 1) * paging.pageSize
  )
  if (loading) {
    return (
      <div className="mt-6 h-72 animate-pulse rounded-2xl border border-border/70 bg-muted/30 motion-reduce:animate-none" />
    )
  }
  return (
    <div
      ref={tableRef}
      className="mt-6 overflow-hidden rounded-md bg-card lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
    >
      <DataTable
        mobileFeedMode="window"
        ariaLabel="Kitchen orders"
        rows={visible}
        search={{
          value: search,
          onChange: (value) => {
            onSearchChange(value)
            paging.resetPage()
          },
          placeholder: "Search ticket or dish",
        }}
        onRefresh={onRefresh}
        pagination={{ ...paging, totalCount: orders.length }}
      >
        <thead>
          <tr className="border-b border-border/70 bg-muted/35 text-xs tracking-[0.08em] text-muted-foreground uppercase">
            <th className="px-4 py-3 font-semibold">Ticket</th>
            <th className="px-4 py-3 font-semibold">Items</th>
            <th className="px-4 py-3 font-semibold">Stage</th>
            <th className="px-4 py-3 font-semibold">Elapsed</th>
            {!readOnly && (
              <th className="px-4 py-3 text-right font-semibold">Action</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {orders.length === 0 && (
            <tr>
              <td colSpan={readOnly ? 4 : 5}>
                <EmptyState
                  icon={<ForkKnifeIcon aria-hidden="true" />}
                  title={search ? "No matching tickets" : "No active tickets"}
                  description={
                    search
                      ? "Try a different ticket or dish."
                      : "New orders will appear here automatically as soon as the counter submits them."
                  }
                />
              </td>
            </tr>
          )}
          {visible.map((order) => {
            const ActionIcon = actionIcon[order.status]
            const pending = pendingOrderId === order.id
            const waiting = order.status === "READY" && order.waitingFor?.length
            const highlighted = highlightId === order.id
            return (
              <tr
                key={order.id}
                data-motion-id={order.id}
                className={`align-middle hover:bg-muted/20 ${
                  highlighted ? "bg-secondary/15" : ""
                }`}
              >
                <td className="px-4 py-4">
                  <p className="font-semibold tabular-nums">
                    {order.ticketNumber}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {diningLabel(order.diningType)}
                    <OrderPointBadge order={order} />
                    {order.orderPoint?.kind === "TABLE" && (
                      <AddedBy order={order} />
                    )}
                    <DeliveryBadge order={order} />
                  </p>
                </td>
                <td className="max-w-lg px-4 py-4">
                  <ul className="space-y-2">
                    {order.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-2 font-medium"
                      >
                        <MealImage
                          name={item.name}
                          imageUrl={item.imageUrl}
                          size="sm"
                        />
                        <div>
                          <span className="tabular-nums">{item.quantity}×</span>{" "}
                          {item.name}
                          {isOffMenu(order, item) && <OffMenuNote />}
                          <MealPreparationTime
                            minutes={item.preparationTimeMinutes}
                            showUnset
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <OrderGuestDetails order={order} className="mt-2" />
                  <RegularNote orderId={order.id} className="mt-2" />
                  {(order.customerName || order.customerPhone) && (
                    <dl className="mx-4 mb-3 grid gap-1 text-xs text-muted-foreground">
                      {order.customerName && (
                        <div>
                          <dt className="inline font-medium">Customer: </dt>
                          <dd className="ph-mask inline">
                            {order.customerName}
                          </dd>
                        </div>
                      )}
                      {order.customerPhone && (
                        <div>
                          <dt className="inline font-medium">Phone: </dt>
                          <dd className="ph-mask inline">
                            {order.customerPhone}
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {order.notes && (
                    <p className="mt-1 truncate text-xs text-amber-700 dark:text-amber-300">
                      {order.notes}
                    </p>
                  )}
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-col items-start gap-1.5">
                    <StatusPill status={order.status} />
                    <PaymentBadge order={order} />
                    <CheckPaymentButton order={order} />
                  </div>
                </td>
                <td className="px-4 py-4 text-muted-foreground tabular-nums">
                  {elapsedLabel(order.createdAt, now)}
                </td>
                {!readOnly && (
                  <td className="px-4 py-4 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canAdvance || pending || Boolean(waiting)}
                      onClick={() => onAdvance(order)}
                      {...uiAction("kitchen_order_advanced", {
                        from_status: order.status,
                      })}
                    >
                      {pending ? (
                        <SpinnerGapIcon
                          aria-hidden="true"
                          className="animate-spin motion-reduce:animate-none"
                          data-icon="inline-start"
                        />
                      ) : (
                        <ActionIcon
                          aria-hidden="true"
                          data-icon="inline-start"
                        />
                      )}
                      {pending
                        ? "Updating…"
                        : waiting
                          ? `Waiting for ${order.waitingFor?.join(", ")}`
                          : actionLabel[order.status]}
                    </Button>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </DataTable>
    </div>
  )
}

function StatusPill({ status }: { status: ActiveStatus }) {
  const changes = useChangeCount(status)
  // Labels match the DB enum exactly: NEW / PREPARING / READY
  const label: Record<ActiveStatus, string> = {
    NEW: "NEW",
    PREPARING: "PREPARING",
    READY: "READY",
  }
  const style: Record<ActiveStatus, string> = {
    NEW: "bg-info text-info-foreground",
    PREPARING: "bg-progress text-progress-foreground",
    READY: "bg-warning text-warning-foreground",
  }
  return (
    <span
      key={changes}
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style[status]} ${changes > 0 ? "motion-bump" : ""}`}
    >
      {label[status]}
    </span>
  )
}
