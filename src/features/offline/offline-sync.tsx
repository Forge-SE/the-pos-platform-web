import { useEffect, useState } from "react"
import { gql } from "@apollo/client"
import { useApolloClient, useSubscription } from "@apollo/client/react"

import { KILL_SWITCHES, track } from "@/lib/analytics"
import type { ClientEvents } from "@/lib/analytics"
import { useKillSwitch } from "@/lib/analytics/use-kill-switch"
import { getAccessTokenProfile } from "@/lib/auth-token"
import {
  OFFLINE_QUEUE_EVENT,
  readQueue,
  removeQueued,
  updateQueued,
} from "@/features/offline/queue"
import type { QueuedOrder } from "@/features/offline/queue"

const CREATE_ORDER = gql`
  mutation SyncOfflineOrder($input: CreateOrderInput!) {
    createOrder(input: $input) {
      id
      ticketNumber
      total
    }
  }
`

const RECORD_PAYMENT = gql`
  mutation SyncOfflinePayment($input: RecordPaymentInput!) {
    recordPayment(input: $input) {
      id
    }
  }
`

const NOTIFICATIONS = gql`
  subscription OfflineNotificationRaised {
    notificationRaised {
      id
    }
  }
`

type SyncOutcome = ClientEvents["offline_order_sync_attempted"]["outcome"]

function messageOf(error: unknown) {
  if (error instanceof Error) return error.message
  return "The offline order could not sync."
}

async function syncOne(
  client: ReturnType<typeof useApolloClient>,
  item: QueuedOrder
) {
  const created = await client.mutate({
    mutation: CREATE_ORDER,
    variables: { input: item.input },
  })
  const order = (
    created.data as { createOrder?: { id: string; total: number } } | null
  )?.createOrder
  if (!order) throw new Error("The order was not created.")
  // Orders queued with the till's own total always sync their cash: the
  // server keeps it as charged and records any price difference. Older
  // queued orders without one keep the old rule.
  const tillPriced = typeof item.input.offlineTotal === "number"
  if (item.amount > 0 && (order.total > 0 || tillPriced)) {
    await client.mutate({
      mutation: RECORD_PAYMENT,
      variables: {
        input: {
          idempotencyKey: item.paymentKey,
          orderId: order.id,
          method: "CASH",
          amount: item.amount,
          receiptChannel: "PRINT",
        },
      },
    })
  }
  removeQueued(item.idempotencyKey)
}

export function OfflineSync() {
  const client = useApolloClient()
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine
  )
  const [pending, setPending] = useState(0)
  const [conflicts, setConflicts] = useState(0)
  // Turned on in PostHog if syncing is doing damage. Orders stay queued on
  // the device, and sync resumes as soon as the switch goes off.
  const syncPaused = useKillSwitch(KILL_SWITCHES.offlineSync)
  const offlineOrdersOff = useKillSwitch(KILL_SWITCHES.offlineOrders)
  useSubscription(NOTIFICATIONS, { skip: !getAccessTokenProfile() })

  useEffect(() => {
    function refresh() {
      const mine = readQueue().filter(
        (item) => item.userId === getAccessTokenProfile()?.sub
      )
      setPending(mine.filter((item) => item.status !== "conflict").length)
      setConflicts(mine.filter((item) => item.status === "conflict").length)
    }
    let wentOfflineAt: number | null = navigator.onLine ? null : Date.now()
    function onOnline() {
      setOnline(true)
      track("app_came_online", {
        offline_seconds:
          wentOfflineAt === null
            ? null
            : Math.round((Date.now() - wentOfflineAt) / 1000),
        queued_orders: readQueue().length,
      })
      wentOfflineAt = null
    }
    function onOffline() {
      setOnline(false)
      wentOfflineAt = Date.now()
      track("app_went_offline", { queued_orders: readQueue().length })
    }
    refresh()
    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)
    window.addEventListener(OFFLINE_QUEUE_EVENT, refresh)
    return () => {
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
      window.removeEventListener(OFFLINE_QUEUE_EVENT, refresh)
    }
  }, [])

  useEffect(() => {
    if (!online || syncPaused) return
    const profile = getAccessTokenProfile()
    if (!profile) return
    let cancelled = false
    async function drain() {
      const items = readQueue().filter(
        (item) => item.userId === profile?.sub && item.status !== "conflict"
      )
      for (const item of items) {
        if (cancelled) return
        const report = (outcome: SyncOutcome) =>
          track("offline_order_sync_attempted", {
            outcome,
            minutes_queued: Math.round(
              (Date.now() - new Date(item.createdOfflineAt).getTime()) / 60_000
            ),
          })
        try {
          await syncOne(client, item)
          report("synced")
        } catch (error) {
          const text = messageOf(error)
          if (text.toLowerCase().includes("open shift")) {
            updateQueued(item.idempotencyKey, {
              status: "waiting",
              error: "Waiting for an open shift before this ticket can sync.",
            })
            report("waiting_for_shift")
            continue
          }
          if (
            text.toLowerCase().includes("idempotency") ||
            text.toLowerCase().includes("conflict")
          ) {
            updateQueued(item.idempotencyKey, {
              status: "conflict",
              error:
                "This offline ticket conflicts with an order already saved.",
            })
            report("conflict")
            continue
          }
          updateQueued(item.idempotencyKey, { status: "queued", error: text })
          report("failed")
          return
        }
      }
    }
    void drain()
    return () => {
      cancelled = true
    }
  }, [client, online, pending, syncPaused])

  if (online && pending === 0 && conflicts === 0) return null
  const text = !online
    ? offlineOrdersOff
      ? "This till is offline. New orders wait until the connection returns."
      : "This till is offline. Cash orders stay on this device and MoMo stays off until the connection returns."
    : syncPaused && pending
      ? `${pending} offline ${pending === 1 ? "order is" : "orders are"} saved on this till. Syncing is paused for now, and will pick up automatically.`
      : conflicts
        ? `${conflicts} offline ${conflicts === 1 ? "order conflicts" : "orders conflict"} with the server. A manager should review them.`
        : `Syncing ${pending} offline ${pending === 1 ? "order" : "orders"}.`
  return (
    <div className="sticky top-0 z-40 bg-secondary px-4 py-2 text-center text-sm text-secondary-foreground">
      {text}
    </div>
  )
}
