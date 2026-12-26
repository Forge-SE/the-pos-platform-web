import { useEffect, useState } from "react"
import { useMutation } from "@apollo/client/react"
import {
  BellRingingIcon,
  CheckIcon,
  HandCoinsIcon,
  ReceiptIcon,
} from "@phosphor-icons/react"
import type { Icon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { formatPesewas, REQUEST_LABEL } from "./labels"
import {
  ACKNOWLEDGE_SERVICE_REQUEST,
  CLOSE_TABLE_SESSION,
  FLOOR_TABLES,
  OPEN_TABLE_SESSIONS,
  RESOLVE_SERVICE_REQUEST,
  SERVICE_REQUESTS,
} from "./operations"
import type { ServiceRequest, ServiceRequestKind } from "./operations"

const REQUEST_ICON: Record<ServiceRequestKind, Icon> = {
  CALL_WAITER: BellRingingIcon,
  REQUEST_BILL: ReceiptIcon,
  CASH_PAYMENT: HandCoinsIcon,
}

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

/** How many people have paid towards a tab. Nothing until someone has. */
export function PaymentCount({ count }: { count: number }) {
  const { t } = useLanguage()
  if (count === 0) return null
  return (
    <dd className="text-xs text-muted-foreground">
      {count === 1 ? t("1 payment") : `${count} ${t("payments")}`}
    </dd>
  )
}

/** Re-renders every 30 seconds so "5 min ago" stays true. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function RequestCard({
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
      data-motion-id={request.id}
      className={`flex flex-wrap items-center gap-3 rounded-md border p-3 transition-colors ${open ? "border-primary/60 bg-primary/5" : "border-border/70"}`}
    >
      <span
        aria-hidden="true"
        className={`flex size-10 shrink-0 items-center justify-center rounded-full transition-colors ${open ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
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

/** Asks once more before clearing, then closes the table's tab. */
export function ClearTable({
  sessionId,
  label,
  settled,
  onCleared,
}: {
  sessionId: string
  label: string
  settled: boolean
  onCleared?: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [close, { loading }] = useMutation(CLOSE_TABLE_SESSION, {
    update(cache, { data }) {
      const closed = data?.closeTableSession
      if (!closed) return
      cache.updateQuery({ query: FLOOR_TABLES }, (current) =>
        current
          ? {
              floorTables: current.floorTables.map((table) =>
                table.visit?.id === closed.id
                  ? { ...table, visit: null }
                  : table
              ),
            }
          : current
      )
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
      await close({ variables: { id: sessionId } })
      toast({ title: `${label} cleared`, status: "success" })
      onCleared?.()
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not clear the table."),
        status: "error",
      })
    }
  }

  return (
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
  )
}
