import { useEffect, useRef, useState } from "react"
import {
  useApolloClient,
  useMutation,
  useQuery,
  useSubscription,
} from "@apollo/client/react"
import {
  BellRingingIcon,
  CheckIcon,
  HandCoinsIcon,
  ReceiptIcon,
} from "@phosphor-icons/react"
import type { Icon } from "@phosphor-icons/react"

import { ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { SectionPage } from "@/components/layout/section-page"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { playStationChime } from "@/features/orders/station-chime"
import { mutationMessage } from "@/features/menu/model"
import { POLL_INTERVAL } from "@/lib/polling"
import { formatPesewas, REQUEST_LABEL } from "./labels"
import {
  ACKNOWLEDGE_SERVICE_REQUEST,
  CLOSE_TABLE_SESSION,
  OPEN_TABLE_SESSIONS,
  RESOLVE_SERVICE_REQUEST,
  SERVICE_REQUEST_CHANGED,
  SERVICE_REQUESTS,
} from "./operations"
import type {
  ServiceRequest,
  ServiceRequestKind,
  TableSession,
} from "./operations"

const REQUEST_ICON: Record<ServiceRequestKind, Icon> = {
  CALL_WAITER: BellRingingIcon,
  REQUEST_BILL: ReceiptIcon,
  CASH_PAYMENT: HandCoinsIcon,
}

const LIVE = new Set(["OPEN", "ACKNOWLEDGED"])

export function minutesSince(iso: string, now = Date.now()) {
  const minutes = Math.max(
    0,
    Math.floor((now - new Date(iso).getTime()) / 60_000)
  )
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  return `${hours} h ${minutes % 60} min ago`
}

/** What staff need to do, in words, for one request. */
export function requestDetail(request: ServiceRequest) {
  if (request.kind === "CASH_PAYMENT" && request.amountDue !== null) {
    const parts = [`Collect ${formatPesewas(request.amountDue)}`]
    if (request.changeDue)
      parts.push(`bring ${formatPesewas(request.changeDue)} change`)
    return parts.join(" · ")
  }
  if (request.kind === "REQUEST_BILL" && request.amountDue !== null) {
    return `Bill ${formatPesewas(request.amountDue)}`
  }
  return request.note
}

/** Re-renders every 30 seconds so "5 min ago" stays true. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function FloorPanel() {
  const client = useApolloClient()
  const now = useNow()
  const requests = useQuery(SERVICE_REQUESTS, {
    pollInterval: POLL_INTERVAL.FALLBACK,
  })
  const sessions = useQuery(OPEN_TABLE_SESSIONS, {
    pollInterval: POLL_INTERVAL.WATCHED,
  })
  const { data: pushed } = useSubscription(SERVICE_REQUEST_CHANGED)
  const seen = useRef(new Set<string>())
  const handled = useRef<ServiceRequest | null>(null)
  const refetchSessions = sessions.refetch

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
    if (request.kind !== "CALL_WAITER") void refetchSessions()
  }, [pushed, client, refetchSessions])

  const live = (requests.data?.serviceRequests ?? [])
    .filter((request) => LIVE.has(request.status))
    // Nobody has answered OPEN ones yet, so they go first; oldest first within each.
    .sort(
      (a, b) =>
        Number(b.status === "OPEN") - Number(a.status === "OPEN") ||
        a.createdAt.localeCompare(b.createdAt)
    )

  return (
    <SectionPage
      title="Tables"
      description="Guests asking for a waiter, the bill or to pay cash, and the tables with an open QR tab."
    >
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
                {live.length}
              </span>
            )}
          </h2>
          {requests.loading && !requests.data ? (
            <LoadingState label="Loading requests" />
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
            <ul className="mt-4 grid gap-2">
              {live.map((request) => (
                <RequestCard key={request.id} request={request} now={now} />
              ))}
            </ul>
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
            <LoadingState label="Loading open tabs" />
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
            <ul className="mt-4 grid gap-2">
              {sessions.data?.openTableSessions.map((session) => (
                <SessionCard key={session.id} session={session} now={now} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </SectionPage>
  )
}

function RequestCard({
  request,
  now,
}: {
  request: ServiceRequest
  now: number
}) {
  const [acknowledge, { loading: acknowledging }] = useMutation(
    ACKNOWLEDGE_SERVICE_REQUEST
  )
  const [resolve, { loading: resolving }] = useMutation(
    RESOLVE_SERVICE_REQUEST,
    {
      update(cache, { data }) {
        const done = data?.resolveServiceRequest
        if (!done) return
        cache.updateQuery({ query: SERVICE_REQUESTS }, (current) =>
          current
            ? {
                serviceRequests: current.serviceRequests.filter(
                  ({ id }) => id !== done.id
                ),
              }
            : current
        )
      },
    }
  )
  const RequestIcon = REQUEST_ICON[request.kind]
  const open = request.status === "OPEN"
  const detail = requestDetail(request)

  async function run(action: () => Promise<unknown>, fallback: string) {
    try {
      await action()
    } catch (error) {
      toast({ title: mutationMessage(error, fallback), status: "error" })
    }
  }

  return (
    <li
      className={`flex flex-wrap items-center gap-3 rounded-md border p-3 ${open ? "border-primary/60 bg-primary/5" : "border-border/70"}`}
    >
      <span
        aria-hidden="true"
        className={`flex size-10 shrink-0 items-center justify-center rounded-full ${open ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
      >
        <RequestIcon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {request.pointLabel ?? "Table"} · {REQUEST_LABEL[request.kind]}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {minutesSince(request.createdAt, now)}
          {!open && " · on the way"}
        </p>
        {detail && <p className="mt-1 text-sm">{detail}</p>}
      </div>
      <div className="flex basis-full justify-end gap-2 sm:basis-auto">
        {open && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={acknowledging}
            onClick={() =>
              void run(
                () => acknowledge({ variables: { id: request.id } }),
                "Could not update the request."
              )
            }
          >
            On my way
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          disabled={resolving}
          onClick={() =>
            void run(
              () => resolve({ variables: { id: request.id } }),
              "Could not update the request."
            )
          }
        >
          <CheckIcon />
          Done
        </Button>
      </div>
    </li>
  )
}

function SessionCard({ session, now }: { session: TableSession; now: number }) {
  const [confirming, setConfirming] = useState(false)
  const [close, { loading }] = useMutation(CLOSE_TABLE_SESSION, {
    update(cache, { data }) {
      const closed = data?.closeTableSession
      if (!closed) return
      cache.updateQuery({ query: OPEN_TABLE_SESSIONS }, (current) =>
        current
          ? {
              openTableSessions: current.openTableSessions.filter(
                ({ id }) => id !== closed.id
              ),
            }
          : current
      )
    },
  })

  async function closeTable() {
    try {
      await close({ variables: { id: session.id } })
      toast({ title: `${session.pointLabel} cleared`, status: "success" })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not clear the table."),
        status: "error",
      })
    }
  }

  const settled = session.remaining <= 0
  return (
    <li className="rounded-md border border-border/70 p-3">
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
        </div>
        <div>
          <dt className="text-muted-foreground">Remaining</dt>
          <dd className="font-medium tabular-nums">
            {formatPesewas(session.remaining)}
          </dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {confirming ? (
          <>
            <span className="text-xs text-muted-foreground">
              {settled
                ? "Clear the table for the next guests?"
                : "Unpaid orders stay as unpaid orders."}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setConfirming(false)}
            >
              Keep open
            </Button>
            <Button
              type="button"
              size="sm"
              variant={settled ? "default" : "destructive"}
              disabled={loading}
              onClick={() => void closeTable()}
            >
              Clear table
            </Button>
          </>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setConfirming(true)}
          >
            Clear table
          </Button>
        )}
      </div>
    </li>
  )
}
