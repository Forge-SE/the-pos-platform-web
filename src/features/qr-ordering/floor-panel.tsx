import { MotionList } from "@/components/motion/motion-list"
import { MotionValue } from "@/components/motion/motion-value"
import { useEffect, useRef, useState } from "react"
import {
  useApolloClient,
  useQuery,
  useSubscription,
} from "@apollo/client/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { usePlanAccess } from "@/lib/plan-access"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { SectionPage } from "@/components/layout/section-page"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { playStationChime } from "@/features/orders/station-chime"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import { POLL_INTERVAL } from "@/lib/polling"
import { useUrlState } from "@/lib/url-state"
import { FloorEditor } from "./floor-editor"
import { FloorView } from "./floor-view"
import { formatPesewas, REQUEST_LABEL } from "./labels"
import {
  FLOOR_TABLES,
  OPEN_TABLE_SESSIONS,
  SERVICE_REQUEST_CHANGED,
  SERVICE_REQUESTS,
  TABLE_CHANGED,
} from "./operations"
import type { ServiceRequest, TableSession } from "./operations"
import { RoomCharges } from "./room-charges"
import { SettleTable } from "./settle-table"
import { WaitTimes } from "./wait-times"
import {
  PaymentCount,
  ClearTable,
  RequestCard,
  minutesSince,
  requestDetail,
  useNow,
} from "./table-cards"

/** Several updates land together when an order is placed and paid. */
const RELOAD_DELAY_MS = 250

const LIVE = new Set(["OPEN", "ACKNOWLEDGED"])

export function FloorPanel() {
  const { t } = useLanguage()
  const client = useApolloClient()
  const now = useNow()
  const [view, setView] = useUrlState("view")
  const [editing, setEditing] = useState(false)
  const { has } = usePlanAccess()
  const floorPlan = has("FLOOR_PLAN")
  const listView = view === "list" || !floorPlan
  const canEdit = hasPermission(getAccessTokenProfile(), "SETTINGS_MANAGE")
  const [, setSettings] = useUrlState("settings")
  const floor = useQuery(FLOOR_TABLES, {
    pollInterval: POLL_INTERVAL.WATCHED,
    skip: !floorPlan,
  })
  const requests = useQuery(SERVICE_REQUESTS, {
    pollInterval: POLL_INTERVAL.FALLBACK,
  })
  const sessions = useQuery(OPEN_TABLE_SESSIONS, {
    pollInterval: POLL_INTERVAL.WATCHED,
    skip: !listView,
  })
  // Counted, because two changes at one table carry the same data and would look like one.
  const [tableChanges, setTableChanges] = useState(0)
  useSubscription(TABLE_CHANGED, {
    onData: () => setTableChanges((count) => count + 1),
  })
  const [changes, setChanges] = useState(0)
  const { data: pushed } = useSubscription(SERVICE_REQUEST_CHANGED)
  const seen = useRef(new Set<string>())
  const handled = useRef<ServiceRequest | null>(null)
  const refetchSessions = sessions.refetch
  const refetchFloor = floor.refetch

  useEffect(() => {
    if (tableChanges === 0) return
    const timer = setTimeout(() => {
      // What is on screen stays if this fails; the poll catches up.
      if (floorPlan) refetchFloor().catch(() => undefined)
      if (listView) refetchSessions().catch(() => undefined)
      setChanges((count) => count + 1)
    }, RELOAD_DELAY_MS)
    return () => clearTimeout(timer)
  }, [tableChanges, listView, floorPlan, refetchFloor, refetchSessions])

  useEffect(() => {
    const request = pushed?.serviceRequestChanged
    if (!request || handled.current === request) return
    handled.current = request
    client.cache.updateQuery({ query: SERVICE_REQUESTS }, (current) => {
      if (!current) return current
      const others = current.serviceRequests.filter(
        ({ id }) => id !== request.id
      )
      return {
        serviceRequests: LIVE.has(request.status)
          ? [request, ...others]
          : others,
      }
    })
    if (request.status === "OPEN" && !seen.current.has(request.id)) {
      seen.current.add(request.id)
      playStationChime()
      toast({
        title: `${request.pointLabel ?? "A table"}: ${REQUEST_LABEL[request.kind]}`,
        description: requestDetail(request) ?? undefined,
      })
    }
    // A bill or cash request changes what the table owes.
    if (listView && request.kind !== "CALL_WAITER") void refetchSessions()
  }, [pushed, client, listView, refetchSessions])

  const live = (requests.data?.serviceRequests ?? [])
    .filter((request) => LIVE.has(request.status))
    // Nobody has answered OPEN ones yet, so they go first; oldest first within each.
    .sort(
      (a, b) =>
        Number(b.status === "OPEN") - Number(a.status === "OPEN") ||
        a.createdAt.localeCompare(b.createdAt)
    )

  const tables = floor.data?.floorTables ?? []

  return (
    <SectionPage
      title="Tables"
      description="See every table, who needs help and what is left to pay."
    >
      {!editing && floorPlan && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label={t("Tables view")}
            className="inline-grid grid-cols-2 rounded-lg border border-border/70 bg-muted/50 p-1"
          >
            {[
              { list: false, label: "Floor" },
              { list: true, label: "List" },
            ].map(({ list, label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={listView === list}
                onClick={() => setView(list ? "list" : null)}
                className="h-10 rounded-md px-4 text-sm font-semibold text-muted-foreground transition-[background-color,color,box-shadow] focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
              >
                {t(label)}
              </button>
            ))}
          </div>
          {canEdit && !listView && tables.length > 0 && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t("Edit floor plan")}
            </Button>
          )}
        </div>
      )}
      {!editing && <RoomCharges changes={tableChanges} now={now} />}
      {!editing && has("QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING") && (
        <WaitTimes changes={changes} canLimit={canEdit} />
      )}
      {!listView &&
        (floor.loading && !floor.data ? (
          <LoadingState label="tables" />
        ) : floor.error && !floor.data ? (
          <ErrorState
            title="Could not load tables"
            onRetry={() => floor.refetch()}
          />
        ) : tables.length === 0 ? (
          <EmptyState
            title="No tables yet"
            description="Add your tables and their QR codes in Settings, then lay them out here."
            action={
              canEdit ? (
                <Button size="lg" onClick={() => setSettings("qr")}>
                  {t("Add tables")}
                </Button>
              ) : undefined
            }
          />
        ) : editing ? (
          <FloorEditor tables={tables} onDone={() => setEditing(false)} />
        ) : (
          <FloorView
            tables={tables}
            requests={live}
            now={now}
            changes={changes}
            canPause={canEdit && has("QR_TABLE_ORDERING")}
          />
        ))}
      {listView && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section
            aria-labelledby="requests-heading"
            className="content-region rounded-md p-4"
          >
            <h2
              id="requests-heading"
              className="flex items-center gap-2 text-base font-semibold"
            >
              Requests
              {live.length > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                  <MotionValue value={live.length} />
                </span>
              )}
            </h2>
            {requests.loading && !requests.data ? (
              <LoadingState label="requests" />
            ) : requests.error ? (
              <ErrorState
                title="Could not load requests"
                onRetry={() => requests.refetch()}
              />
            ) : live.length === 0 ? (
              <p className="mt-4 rounded-md border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground">
                No one is waiting. New requests appear here with a chime.
              </p>
            ) : (
              <MotionList className="mt-4 grid gap-2">
                {live.map((request) => (
                  <RequestCard key={request.id} request={request} now={now} />
                ))}
              </MotionList>
            )}
          </section>

          <section
            aria-labelledby="tabs-heading"
            className="content-region rounded-md p-4"
          >
            <h2 id="tabs-heading" className="text-base font-semibold">
              Open tabs
            </h2>
            {sessions.loading && !sessions.data ? (
              <LoadingState label="open tabs" />
            ) : sessions.error ? (
              <ErrorState
                title="Could not load open tabs"
                onRetry={() => sessions.refetch()}
              />
            ) : (sessions.data?.openTableSessions.length ?? 0) === 0 ? (
              <p className="mt-4 rounded-md border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground">
                No table has an open tab.
              </p>
            ) : (
              <MotionList className="mt-4 grid gap-2">
                {sessions.data?.openTableSessions.map((session) => (
                  <SessionCard key={session.id} session={session} now={now} />
                ))}
              </MotionList>
            )}
          </section>
        </div>
      )}
    </SectionPage>
  )
}

function SessionCard({ session, now }: { session: TableSession; now: number }) {
  const settled = session.remaining <= 0
  return (
    <li
      data-motion-id={session.id}
      className="rounded-md border border-border/70 p-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{session.pointLabel}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Opened {minutesSince(session.openedAt, now)} · {session.orderCount}{" "}
            {session.orderCount === 1 ? "order" : "orders"}
          </p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${settled ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-800 dark:text-amber-200"}`}
        >
          {settled ? "Paid" : `${formatPesewas(session.remaining)} to pay`}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-muted-foreground">Total</dt>
          <dd className="font-medium tabular-nums">
            {formatPesewas(session.total)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Paid</dt>
          <dd className="font-medium tabular-nums">
            {formatPesewas(session.paid)}
          </dd>
          <PaymentCount count={session.paymentCount} />
        </div>
        <div>
          <dt className="text-muted-foreground">Remaining</dt>
          <dd className="font-medium tabular-nums">
            {formatPesewas(session.remaining)}
          </dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <ClearTable
          sessionId={session.id}
          label={session.pointLabel}
          settled={settled}
        />
        <SettleTable
          sessionId={session.id}
          label={session.pointLabel}
          remaining={session.remaining}
        />
      </div>
    </li>
  )
}
