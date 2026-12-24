import { useEffect, useMemo, useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useQuery, useSubscription } from "@apollo/client/react"
import { BellRingingIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { POLL_INTERVAL } from "@/lib/polling"
import {
  playPaymentChime,
  playStationChime,
  stopStationChime,
  unlockPaymentChime,
  unlockStationChime,
} from "@/features/orders/station-chime"
import {
  paymentConfirmed,
  rings,
  stationFor,
  ticketStatusAt,
} from "@/features/orders/station-rules"
import { STATIONS, stationShown } from "@/features/stations/model"
import { useScreenStation } from "@/features/stations/station-screen"

const STORAGE_KEY = "pos.station-alarm"

// The kitchen board reads the same cached orders. Every object here needs its
// id, or these smaller copies replace the board's.
const ACTIVE_ORDERS = gql`
  query StationAlarmOrders {
    activeOrders {
      id
      version
      ticketNumber
      status
      channel
      createdBy {
        id
      }
      stationTickets {
        id
        stationId
        status
      }
    }
  }
`

const ORDER_CREATED = gql`
  subscription StationAlarmCreated {
    orderCreated {
      id
      version
      ticketNumber
      status
      channel
      createdBy {
        id
      }
      stationTickets {
        id
        stationId
        status
      }
    }
  }
`

const ORDER_CHANGED = gql`
  subscription StationAlarmChanged {
    orderStatusChanged {
      id
      version
      ticketNumber
      status
      channel
      createdBy {
        id
      }
      stationTickets {
        id
        stationId
        status
      }
    }
  }
`

const PAYMENT_CHANGED = gql`
  subscription StationAlarmPayment {
    orderPaymentChanged {
      id
      ticketNumber
      paymentStatus
      payment {
        id
        method
      }
    }
  }
`

type Ticket = {
  id: string
  status: string
  channel?: string
  createdBy?: { id: string } | null
  stationTickets?: Array<{ stationId: string; status: string }>
}
type PaidTicket = {
  id: string
  ticketNumber: string
  paymentStatus: string
  payment: { method: string } | null
}

export function StationAlarm({
  fullscreen = false,
  inline = false,
}: {
  fullscreen?: boolean
  inline?: boolean
}) {
  const profile = getAccessTokenProfile()
  const station = stationFor(profile)
  const me = profile?.sub
  const rang = useRef(new Set<string>())
  const [armed, setArmed] = useState(
    () => localStorage.getItem(STORAGE_KEY) === "on"
  )
  const [pending, setPending] = useState<string[]>([])
  const known = useRef<Map<string, string> | null>(null)
  const screenStation = useScreenStation()
  // Off the kitchen board, only this notices that the station was removed.
  const { data: stationList } = useQuery(STATIONS, {
    skip: station !== "KITCHEN" || !screenStation,
    pollInterval: POLL_INTERVAL.FALLBACK,
  })
  const own =
    station !== "KITCHEN"
      ? null
      : stationList
        ? (stationShown(stationList.stations, screenStation)?.id ?? null)
        : screenStation
  const { data: result } = useQuery<{ activeOrders: Ticket[] }>(ACTIVE_ORDERS, {
    skip: !station,
    // Subscriptions below push changes; this only repairs missed events.
    pollInterval: POLL_INTERVAL.FALLBACK,
  })

  // A station's screen rings for its own tickets, not for every order.
  const data = useMemo(
    () =>
      result && {
        activeOrders: result.activeOrders.map((order) => ({
          ...order,
          status: ticketStatusAt(order, own),
        })),
      },
    [result, own]
  )

  const queued = useRef<Ticket[]>([])

  function absorb(raw: Ticket) {
    if (!station) return
    const order = { ...raw, status: ticketStatusAt(raw, own) }
    if (!known.current) {
      queued.current.push(order)
      return
    }
    const previous = known.current.get(order.id)
    known.current.set(order.id, order.status)
    const hit = rings(station, order, me) && previous !== order.status
    setPending((current) => {
      if (hit)
        return current.includes(order.id) ? current : [...current, order.id]
      if (!rings(station, order, me)) {
        return current.filter((id) => id !== order.id)
      }
      return current
    })
  }

  useEffect(() => {
    if (!station || !data) return
    if (!known.current) {
      known.current = new Map(
        data.activeOrders.map((order) => [order.id, order.status])
      )
      const missed = queued.current.splice(0)
      for (const order of missed) {
        if (rings(station, order, me)) {
          setPending((current) =>
            current.includes(order.id) ? current : [...current, order.id]
          )
        }
      }
      return
    }
    const seen = new Set<string>()
    for (const order of data.activeOrders) {
      seen.add(order.id)
      absorb(order)
    }
    for (const id of known.current.keys()) {
      if (!seen.has(id)) known.current.delete(id)
    }
    setPending((current) => {
      const next = current.filter((id) => {
        const order = data.activeOrders.find((entry) => entry.id === id)
        return order != null && rings(station, order, me)
      })
      if (
        next.length === current.length &&
        next.every((id, index) => id === current[index])
      ) {
        return current
      }
      return next
    })
  }, [data, station, me])

  useSubscription<{ orderCreated: Ticket }>(ORDER_CREATED, {
    skip: !station,
    onData({ data: payload }) {
      const order = payload.data?.orderCreated
      if (order) absorb(order)
    },
  })
  useSubscription<{ orderStatusChanged: Ticket }>(ORDER_CHANGED, {
    skip: !station,
    onData({ data: payload }) {
      const order = payload.data?.orderStatusChanged
      if (order) absorb(order)
    },
  })

  useSubscription<{ orderPaymentChanged: PaidTicket }>(PAYMENT_CHANGED, {
    skip: station !== "BOTH",
    onData({ data: payload }) {
      const order = payload.data?.orderPaymentChanged
      if (!order || !paymentConfirmed(order) || rang.current.has(order.id))
        return
      rang.current.add(order.id)
      if (armed) playPaymentChime()
      toast({
        title: `Order ${order.ticketNumber} is paid`,
        description: "The payment was confirmed.",
        status: "success",
      })
    },
  })

  useEffect(() => {
    if (!armed || !station || pending.length === 0) return
    playStationChime()
    const timer = window.setInterval(() => playStationChime(), 8_000)
    return () => {
      window.clearInterval(timer)
      stopStationChime()
    }
  }, [armed, pending.length, station])

  if (!station) return null

  const ringing = armed && pending.length > 0
  const label = !armed
    ? "Alarm"
    : ringing
      ? station === "CASHIER"
        ? "Order ready"
        : "New order"
      : "Alarm on"

  return (
    <div
      className={
        inline
          ? "relative"
          : fullscreen
            ? "absolute right-4 bottom-4 z-40"
            : "absolute top-3.5 right-[6.75rem] z-30 lg:top-8 lg:right-[4.75rem]"
      }
    >
      <Button
        type="button"
        variant={ringing ? "default" : "outline"}
        size="icon"
        aria-pressed={armed}
        aria-label={
          !armed
            ? station === "CASHIER"
              ? "Turn on the order-ready alarm"
              : station === "BOTH"
                ? "Turn on sounds for new orders and payments"
                : "Turn on the new-ticket alarm"
            : ringing
              ? "Silence the alarm"
              : "Turn the alarm off"
        }
        className={ringing ? "motion-safe:animate-pulse" : undefined}
        title={label}
        onClick={() => {
          if (!armed) {
            unlockStationChime()
            unlockPaymentChime()
            playStationChime()
            localStorage.setItem(STORAGE_KEY, "on")
            setArmed(true)
            return
          }
          if (pending.length > 0) {
            stopStationChime()
            setPending([])
            return
          }
          localStorage.setItem(STORAGE_KEY, "off")
          stopStationChime()
          setArmed(false)
        }}
      >
        <BellRingingIcon aria-hidden="true" />
      </Button>
      <span className="sr-only" aria-live="polite">
        {ringing ? label : ""}
      </span>
    </div>
  )
}
