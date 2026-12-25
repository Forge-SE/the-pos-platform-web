import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import { deliveryLabel, isOffMenu } from "@/features/delivery/model"
import type { OrderDelivery } from "@/features/delivery/model"
import { codeLabel } from "@/features/qr-ordering/labels"
import type { OrderGuestFields } from "@/features/qr-ordering/operations"
import type { ActiveStatus, OrderStatus } from "@/features/orders/kitchen-flow"

export interface Station {
  id: string
  name: string
  guestName: string | null
  isDefault: boolean
  batchSeconds: number
  categoryIds: string[]
  menuItemIds: string[]
}

export interface StationTicket {
  id: string
  stationId: string
  stationName: string
  status: ActiveStatus
  batchId: string | null
  batchClosesAt: string | null
}

export const STATION_TICKET_FIELDS = `
  stationTickets {
    id
    stationId
    stationName
    status
    batchId
    batchClosesAt
  }
`

const STATION_FIELDS = `
  id
  name
  guestName
  isDefault
  batchSeconds
  categoryIds
  menuItemIds
`

export const STATIONS: TypedDocumentNode<{ stations: Station[] }> = gql`
  query Stations {
    stations {${STATION_FIELDS}}
  }
`

export const SAVE_STATION: TypedDocumentNode<
  { saveStation: Station },
  { input: Partial<Omit<Station, "id">> & { id?: string } }
> = gql`
  mutation SaveStation($input: SaveStationInput!) {
    saveStation(input: $input) {${STATION_FIELDS}}
  }
`

export const REMOVE_STATION: TypedDocumentNode<
  { removeStation: boolean },
  { id: string }
> = gql`
  mutation RemoveStation($id: ID!) {
    removeStation(id: $id)
  }
`

export const STATION_SCREEN_SEEN: TypedDocumentNode<
  { stationScreenSeen: boolean },
  { stationId: string; open: boolean }
> = gql`
  mutation StationScreenSeen($stationId: ID!, $open: Boolean!) {
    stationScreenSeen(stationId: $stationId, open: $open)
  }
`

/**
 * The station a device shows. One set to a station that was removed shows the
 * station that takes everything else, so its orders are still seen.
 */
export function stationShown<T extends Pick<Station, "id" | "isDefault">>(
  stations: T[],
  chosen: string | null
): T | null {
  if (!chosen) return null
  return (
    stations.find(({ id }) => id === chosen) ??
    stations.find(({ isDefault }) => isDefault) ??
    null
  )
}

interface Item {
  id: string
  menuItemId?: string | null
  name: string
  quantity: number
  notes: string | null
  stationId: string | null
  modifiers: Array<{ name: string }>
}

interface StationOrder {
  id: string
  ticketNumber: string
  status: OrderStatus
  delivery?: OrderDelivery | null
  items: Item[]
  stationTickets: StationTicket[]
}

export type AtStation<T> = T & {
  /** Set when the order is shown as one station's ticket. */
  stationTicket?: StationTicket
  /** Stations still working on the order, by name. */
  waitingFor?: string[]
}

/**
 * An order as one station sees it: its own items, at its own stage. Null when
 * the station makes none of it. An order placed before there were stations has
 * no tickets, so the station that takes everything else shows all of it.
 */
export function atStation<T extends StationOrder>(
  order: T,
  station: Pick<Station, "id" | "isDefault">
): AtStation<T> | null {
  if (order.stationTickets.length === 0) return station.isDefault ? order : null
  const ticket = order.stationTickets.find(
    ({ stationId }) => stationId === station.id
  )
  if (!ticket) return null
  return {
    ...order,
    status: ticket.status,
    items: order.items.filter((item) => item.stationId === station.id),
    stationTicket: ticket,
    // The order itself moves to ready with its last station.
    waitingFor:
      order.status === "READY"
        ? []
        : order.stationTickets
            .filter(({ status }) => status !== "READY")
            .map(({ stationName }) => stationName),
  }
}

export interface Batch<T> {
  id: string
  closesAt: string | null
  orders: T[]
}

/**
 * Tickets to make together, and the ones left on their own. A batch of one is
 * just a ticket. Finished tickets are handed over one order at a time.
 */
export function splitBatches<T extends { stationTicket?: StationTicket }>(
  orders: T[]
): Array<{ batch: Batch<T> } | { order: T }> {
  const groups = new Map<string, Batch<T>>()
  const result: Array<{ batch: Batch<T> } | { order: T }> = []
  for (const order of orders) {
    const ticket = order.stationTicket
    if (!ticket?.batchId || ticket.status === "READY") {
      result.push({ order })
      continue
    }
    const known = groups.get(ticket.batchId)
    if (known) known.orders.push(order)
    else {
      const batch = {
        id: ticket.batchId,
        closesAt: ticket.batchClosesAt,
        orders: [order],
      }
      groups.set(ticket.batchId, batch)
      result.push({ batch })
    }
  }
  return result.map((entry) =>
    "batch" in entry && entry.batch.orders.length === 1
      ? { order: entry.batch.orders[0] }
      : entry
  )
}

export interface BatchLine<T> {
  key: string
  name: string
  modifiers: string[]
  notes: string | null
  /** The platform sold it, but it isn't on the restaurant's menu. */
  offMenu: boolean
  quantity: number
  for: Array<{ order: T; quantity: number }>
}

/** "6× Club" with who each is for. Different extras or notes stay apart. */
export function batchLines<
  T extends { items: Item[]; delivery?: OrderDelivery | null },
>(orders: T[]): Array<BatchLine<T>> {
  const lines = new Map<string, BatchLine<T>>()
  for (const order of orders)
    for (const item of order.items) {
      const modifiers = item.modifiers.map(({ name }) => name).sort()
      const offMenu = isOffMenu(order, item)
      const key = JSON.stringify([item.name, modifiers, item.notes, offMenu])
      const line = lines.get(key) ?? {
        key,
        name: item.name,
        modifiers,
        notes: item.notes,
        offMenu,
        quantity: 0,
        for: [],
      }
      line.quantity += item.quantity
      const same = line.for.find((entry) => entry.order === order)
      if (same) same.quantity += item.quantity
      else line.for.push({ order, quantity: item.quantity })
      lines.set(key, line)
    }
  return [...lines.values()].sort(
    (first, second) =>
      second.quantity - first.quantity || first.name.localeCompare(second.name)
  )
}

/** Seconds until a batch stops taking orders; 0 once it has. */
export function secondsLeft(closesAt: string | null, now: number) {
  return closesAt
    ? Math.max(0, Math.ceil((new Date(closesAt).getTime() - now) / 1000))
    : 0
}

const RULE = "--------------------------------"

function printedTime(value: string) {
  return new Date(value).toLocaleTimeString("en-GH", {
    timeZone: "Africa/Accra",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** What the kitchen must not miss: allergies, diet and the order's note. */
function careLines(order: { notes: string | null } & OrderGuestFields) {
  const guest = order.guestProfile
  return [
    ...(guest?.allergies.length
      ? [`ALLERGIES: ${guest.allergies.map(codeLabel).join(", ")}`]
      : []),
    ...(guest?.allergyNotes ? [`Allergy note: ${guest.allergyNotes}`] : []),
    ...(guest?.dietaryPreferences.length
      ? [`Diet: ${guest.dietaryPreferences.map(codeLabel).join(", ")}`]
      : []),
    ...(order.notes ? [`Note: ${order.notes}`] : []),
  ]
}

const OFF_MENU = "    * Not on your menu"

const printedPlace = (
  order: Pick<StationOrder, "ticketNumber" | "delivery"> & OrderGuestFields
) =>
  [
    order.ticketNumber,
    order.orderPoint?.label,
    order.delivery && deliveryLabel(order.delivery),
  ]
    .filter(Boolean)
    .join("  ")

/** A station's ticket as plain text, for a narrow thermal printer. */
export function ticketText(
  stationName: string,
  order: Pick<StationOrder, "ticketNumber" | "items" | "delivery"> & {
    notes: string | null
    createdAt: string
  } & OrderGuestFields
) {
  return [
    stationName.toUpperCase(),
    printedPlace(order),
    printedTime(order.createdAt),
    RULE,
    ...order.items.flatMap((item) => [
      `${item.quantity} x ${item.name}`,
      ...(isOffMenu(order, item) ? [OFF_MENU] : []),
      ...item.modifiers.map(({ name }) => `    + ${name}`),
      ...(item.notes ? [`    ! ${item.notes}`] : []),
    ]),
    RULE,
    ...careLines(order),
  ].join("\n")
}

/** A batch as one printed ticket: totals to make, and who each is for. */
export function batchTicketText(
  stationName: string,
  orders: Array<
    Pick<StationOrder, "ticketNumber" | "items" | "delivery"> & {
      notes: string | null
      createdAt: string
    } & OrderGuestFields
  >
) {
  return [
    stationName.toUpperCase(),
    `${orders.length} orders together`,
    ...orders.map(
      (order) => `${printedPlace(order)}  ${printedTime(order.createdAt)}`
    ),
    RULE,
    ...batchLines(orders).flatMap((line) => [
      `${line.quantity} x ${line.name}`,
      ...(line.offMenu ? [OFF_MENU] : []),
      ...line.modifiers.map((name) => `    + ${name}`),
      ...(line.notes ? [`    ! ${line.notes}`] : []),
      ...line.for.map(
        ({ order, quantity }) => `    ${quantity} for ${printedPlace(order)}`
      ),
    ]),
    RULE,
    ...orders.flatMap((order) => {
      const care = careLines(order)
      return care.length ? [`${printedPlace(order)}:`, ...care] : []
    }),
  ].join("\n")
}
