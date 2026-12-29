import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

export interface DeliveryStore {
  id: string
  name: string
  autoAccept: boolean
  acceptMinutes: number
}

export interface DeliveryPlatform {
  key: string
  name: string
  usesOAuth: boolean
  store: DeliveryStore | null
}

/** An order from a platform that still needs something from staff. */
export interface DeliveryOrder {
  id: string
  platformName: string
  number: string | null
  status: "WAITING" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "CANCELLED"
  customerName: string | null
  note: string | null
  items: Array<{
    name: string
    quantity: number
    notes: string | null
    options: Array<{ name: string }>
  }>
  total: number | null
  acceptBy: string | null
  ticketNumber: string | null
  syncFailed: boolean
}

/** Where an accepted order came from. Null when no platform sent it. */
export interface OrderDelivery {
  platformName: string
  number: string | null
  syncFailed: boolean
}

export const ORDER_DELIVERY_FIELDS = `
  delivery {
    platformName
    number
    syncFailed
  }
`

const STORE_FIELDS = `
  id
  name
  autoAccept
  acceptMinutes
`

export const DELIVERY_PLATFORMS: TypedDocumentNode<{
  deliveryPlatforms: DeliveryPlatform[]
}> = gql`
  query DeliveryPlatforms {
    deliveryPlatforms {
      key
      name
      usesOAuth
      store {${STORE_FIELDS}}
    }
  }
`

export const START_DELIVERY_LINK: TypedDocumentNode<
  { startDeliveryLink: { state: string; url: string | null } },
  { platform: string }
> = gql`
  mutation StartDeliveryLink($platform: String!) {
    startDeliveryLink(platform: $platform) {
      state
      url
    }
  }
`

export const FINISH_DELIVERY_LINK: TypedDocumentNode<
  { finishDeliveryLink: boolean },
  { state: string; code: string }
> = gql`
  mutation FinishDeliveryLink($state: String!, $code: String!) {
    finishDeliveryLink(state: $state, code: $code)
  }
`

export const UPDATE_DELIVERY_STORE: TypedDocumentNode<
  { updateDeliveryStore: DeliveryStore },
  { id: string; autoAccept: boolean; acceptMinutes: number }
> = gql`
  mutation UpdateDeliveryStore(
    $id: ID!
    $autoAccept: Boolean!
    $acceptMinutes: Int!
  ) {
    updateDeliveryStore(
      id: $id
      autoAccept: $autoAccept
      acceptMinutes: $acceptMinutes
    ) {${STORE_FIELDS}}
  }
`

export const UNLINK_DELIVERY_STORE: TypedDocumentNode<
  { unlinkDeliveryStore: boolean },
  { id: string }
> = gql`
  mutation UnlinkDeliveryStore($id: ID!) {
    unlinkDeliveryStore(id: $id)
  }
`

export const DELIVERY_ORDERS: TypedDocumentNode<{
  deliveryOrders: DeliveryOrder[]
}> = gql`
  query DeliveryOrders {
    deliveryOrders {
      id
      platformName
      number
      status
      customerName
      note
      items {
        name
        quantity
        notes
        options {
          name
        }
      }
      total
      acceptBy
      ticketNumber
      syncFailed
    }
  }
`

export const DELIVERY_ORDERS_CHANGED = gql`
  subscription DeliveryOrdersChanged {
    deliveryOrdersChanged
  }
`

export const ACCEPT_DELIVERY_ORDER = gql`
  mutation AcceptDeliveryOrder($id: ID!) {
    acceptDeliveryOrder(id: $id) {
      id
      ticketNumber
    }
  }
`

export const REJECT_DELIVERY_ORDER = gql`
  mutation RejectDeliveryOrder($id: ID!, $reason: String!) {
    rejectDeliveryOrder(id: $id, reason: $reason)
  }
`

export const RETRY_DELIVERY_SYNC = gql`
  mutation RetryDeliverySync($id: ID!) {
    retryDeliverySync(id: $id)
  }
`

/** "Uber Eats 4821": what the courier says, and on which app. */
export function deliveryLabel(delivery: {
  platformName: string
  number: string | null
}) {
  return [delivery.platformName, delivery.number].filter(Boolean).join(" ")
}

/** An item the platform sold that isn't on the restaurant's own menu. */
export function isOffMenu(
  order: { delivery?: OrderDelivery | null },
  item: { menuItemId?: string | null }
) {
  return Boolean(order.delivery) && item.menuItemId === null
}

/** Whole seconds until an order is rejected; 0 once its time is up. */
export function secondsToAccept(acceptBy: string | null, now: number) {
  return acceptBy
    ? Math.max(0, Math.ceil((Date.parse(acceptBy) - now) / 1000))
    : 0
}

export function countdown(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

const CHANNELS: Record<string, string> = {
  counter: "Till",
  phone_ai: "Phone",
  self_service: "Self-service",
  delivery_manual: "Own delivery",
  qr_table: "QR at tables",
  qr_walk_in: "QR walk-in",
  qr_room: "Room service",
}

/** A channel in the words staff use: "delivery:some_app" is "Some app". */
export function channelLabel(channel: string) {
  if (channel in CHANNELS) return CHANNELS[channel]
  const name = channel.replace(/^delivery:/, "").replace(/_/g, " ")
  return name.charAt(0).toUpperCase() + name.slice(1)
}
