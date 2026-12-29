import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

export type OrderPointKind = "TABLE" | "WALK_IN" | "ROOM"
export type ServiceRequestKind = "CALL_WAITER" | "REQUEST_BILL" | "CASH_PAYMENT"
export type ServiceRequestStatus =
  "OPEN" | "ACKNOWLEDGED" | "RESOLVED" | "CANCELLED"

export interface GuestOrderingSettings {
  slug: string
  tableOrderingEnabled: boolean
  walkInOrderingEnabled: boolean
  roomOrderingEnabled: boolean
  /** Whether room guests may ask to put an order on their room. */
  roomChargeEnabled: boolean
  tableCashEnabled: boolean
  /** Whether guests paying by phone are asked for a tip. */
  tipsEnabled: boolean
  tipPercents: number[]
  /** Whether guests are offered something to go with their cart. */
  suggestionsEnabled: boolean
  /** Minutes after a guest's last order to offer it again. 0 is off. */
  roundReminderMinutes: number
  paystackConnected: boolean
  paystackWebhookUrl: string | null
}

export interface OrderPoint {
  id: string
  kind: OrderPointKind
  label: string
  area: string | null
  active: boolean
  /** Guests can still read the menu, call staff and pay, but not order. */
  orderingPaused?: boolean
  url: string
  tokenRotatedAt: string
  createdAt: string
}

export interface ServiceRequest {
  id: string
  kind: ServiceRequestKind
  status: ServiceRequestStatus
  orderPointId: string
  pointLabel: string | null
  tableSessionId: string
  note: string | null
  amountDue: number | null
  cashTendered: number | null
  changeDue: number | null
  acknowledgedAt: string | null
  resolvedAt: string | null
  createdAt: string
}

export interface TableSession {
  id: string
  orderPointId: string
  pointLabel: string
  status: string
  openedAt: string
  orderCount: number
  total: number
  paid: number
  remaining: number
  paymentCount: number
}

export interface FloorPlacement {
  x: number
  y: number
  width: number
  height: number
  shape: "ROUND" | "SQUARE"
}

export interface FloorVisit {
  id: string
  openedAt: string
  orderCount: number
  waitingOrders: number
  readyOrders: number
  total: number
  paid: number
  remaining: number
  paymentCount: number
}

export interface FloorTable {
  id: string
  label: string
  area: string | null
  active: boolean
  orderingPaused?: boolean
  placement: FloorPlacement | null
  visit: FloorVisit | null
}

export interface FloorTableInput {
  id: string
  label: string
  area: string | null
  placement: FloorPlacement | null
}

export interface TableVisitOrder {
  paid: number
  remaining: number
  payments: Array<{ id: string; method: string; amount: number }>
  order: {
    id: string
    ticketNumber: string
    status: string
    total: number
    createdAt: string
    channel: string
    createdBy: { id: string; name: string }
    guestProfile: OrderGuestFields["guestProfile"]
    items: Array<{ id: string; name: string; quantity: number }>
  }
}

/** The QR fields the API adds to every order. */
export interface OrderGuestFields {
  createdBy?: { id: string; name: string } | null
  orderPoint?: { id: string; label: string; kind: OrderPointKind } | null
  guestProfile?: {
    displayName: string | null
    allergies: string[]
    dietaryPreferences: string[]
    allergyNotes: string | null
  } | null
  declaredPayment?: {
    method: string
    cashTendered: number | null
    changeDue: number | null
  } | null
}

/** Spread into an Order selection set to get the QR fields above. */
export const ORDER_GUEST_FIELDS = `
  createdBy { id name }
  orderPoint { id label kind }
  guestProfile { displayName allergies dietaryPreferences allergyNotes }
  declaredPayment { method cashTendered changeDue }
`

const SETTINGS_FIELDS = `slug tableOrderingEnabled walkInOrderingEnabled roomOrderingEnabled roomChargeEnabled tableCashEnabled tipsEnabled tipPercents suggestionsEnabled roundReminderMinutes paystackConnected paystackWebhookUrl`
const POINT_FIELDS = `id kind label area active orderingPaused url tokenRotatedAt createdAt`
const REQUEST_FIELDS = `id kind status orderPointId pointLabel tableSessionId note amountDue cashTendered changeDue acknowledgedAt resolvedAt createdAt`
const SESSION_FIELDS = `id orderPointId pointLabel status openedAt orderCount total paid remaining paymentCount`

export const GUEST_ORDERING_SETTINGS: TypedDocumentNode<{
  guestOrderingSettings: GuestOrderingSettings
}> = gql`
  query GuestOrderingSettings {
    guestOrderingSettings { ${SETTINGS_FIELDS} }
  }
`

export const UPDATE_GUEST_ORDERING_SETTINGS: TypedDocumentNode<
  { updateGuestOrderingSettings: GuestOrderingSettings },
  {
    input: Partial<
      Pick<
        GuestOrderingSettings,
        | "tableOrderingEnabled"
        | "walkInOrderingEnabled"
        | "roomOrderingEnabled"
        | "roomChargeEnabled"
        | "tableCashEnabled"
        | "tipsEnabled"
        | "tipPercents"
        | "suggestionsEnabled"
        | "roundReminderMinutes"
      >
    >
  }
> = gql`
  mutation UpdateGuestOrderingSettings($input: GuestOrderingSettingsInput!) {
    updateGuestOrderingSettings(input: $input) { ${SETTINGS_FIELDS} }
  }
`

/** Guests with the first item, or anything in the first category, are offered the second. */
export interface MenuPairing {
  id: string
  itemId: string | null
  categoryId: string | null
  name: string
  suggestedItemId: string | null
  suggestedCategoryId: string | null
  suggestedName: string
}

const PAIRING_FIELDS = `id itemId categoryId name suggestedItemId suggestedCategoryId suggestedName`

export const MENU_PAIRINGS: TypedDocumentNode<{ menuPairings: MenuPairing[] }> =
  gql`
  query MenuPairings {
    menuPairings { ${PAIRING_FIELDS} }
  }
`

export const ADD_MENU_PAIRING: TypedDocumentNode<
  { addMenuPairing: MenuPairing[] },
  {
    input: {
      itemId?: string
      categoryId?: string
      suggestedItemId?: string
      suggestedCategoryId?: string
    }
  }
> = gql`
  mutation AddMenuPairing($input: MenuPairingInput!) {
    addMenuPairing(input: $input) { ${PAIRING_FIELDS} }
  }
`

export const REMOVE_MENU_PAIRING: TypedDocumentNode<
  { removeMenuPairing: MenuPairing[] },
  { id: string }
> = gql`
  mutation RemoveMenuPairing($id: ID!) {
    removeMenuPairing(id: $id) { ${PAIRING_FIELDS} }
  }
`

export const ORDER_POINTS: TypedDocumentNode<{ orderPoints: OrderPoint[] }> =
  gql`
  query OrderPoints {
    orderPoints { ${POINT_FIELDS} }
  }
`

export const CREATE_ORDER_POINT: TypedDocumentNode<
  { createOrderPoint: OrderPoint },
  { input: { kind: OrderPointKind; label: string; area?: string | null } }
> = gql`
  mutation CreateOrderPoint($input: CreateOrderPointInput!) {
    createOrderPoint(input: $input) { ${POINT_FIELDS} }
  }
`

export const UPDATE_ORDER_POINT: TypedDocumentNode<
  { updateOrderPoint: OrderPoint },
  {
    id: string
    input: { label?: string; area?: string | null; active?: boolean }
  }
> = gql`
  mutation UpdateOrderPoint($id: ID!, $input: UpdateOrderPointInput!) {
    updateOrderPoint(id: $id, input: $input) { ${POINT_FIELDS} }
  }
`

export const SET_TABLE_ORDERING: TypedDocumentNode<
  { setTableOrdering: OrderPoint[] },
  { ids: string[]; enabled: boolean }
> = gql`
  mutation SetTableOrdering($ids: [ID!]!, $enabled: Boolean!) {
    setTableOrdering(ids: $ids, enabled: $enabled) { ${POINT_FIELDS} }
  }
`

export const SWAP_ORDER_POINT_CODES: TypedDocumentNode<
  { swapOrderPointCodes: OrderPoint[] },
  { id: string; withId: string }
> = gql`
  mutation SwapOrderPointCodes($id: ID!, $withId: ID!) {
    swapOrderPointCodes(id: $id, withId: $withId) { ${POINT_FIELDS} }
  }
`

export const ROTATE_ORDER_POINT_TOKEN: TypedDocumentNode<
  { rotateOrderPointToken: OrderPoint },
  { id: string }
> = gql`
  mutation RotateOrderPointToken($id: ID!) {
    rotateOrderPointToken(id: $id) { ${POINT_FIELDS} }
  }
`

export const SERVICE_REQUESTS: TypedDocumentNode<{
  serviceRequests: ServiceRequest[]
}> = gql`
  query ServiceRequests {
    serviceRequests { ${REQUEST_FIELDS} }
  }
`

export const SERVICE_REQUEST_CHANGED: TypedDocumentNode<{
  serviceRequestChanged: ServiceRequest
}> = gql`
  subscription ServiceRequestChanged {
    serviceRequestChanged { ${REQUEST_FIELDS} }
  }
`

export const ACKNOWLEDGE_SERVICE_REQUEST: TypedDocumentNode<
  { acknowledgeServiceRequest: ServiceRequest },
  { id: string }
> = gql`
  mutation AcknowledgeServiceRequest($id: ID!) {
    acknowledgeServiceRequest(id: $id) { ${REQUEST_FIELDS} }
  }
`

export const RESOLVE_SERVICE_REQUEST: TypedDocumentNode<
  { resolveServiceRequest: ServiceRequest },
  { id: string }
> = gql`
  mutation ResolveServiceRequest($id: ID!) {
    resolveServiceRequest(id: $id) { ${REQUEST_FIELDS} }
  }
`

export const OPEN_TABLE_SESSIONS: TypedDocumentNode<{
  openTableSessions: TableSession[]
}> = gql`
  query OpenTableSessions {
    openTableSessions { ${SESSION_FIELDS} }
  }
`

export const CLOSE_TABLE_SESSION: TypedDocumentNode<
  { closeTableSession: TableSession },
  { id: string }
> = gql`
  mutation CloseTableSession($id: ID!) {
    closeTableSession(id: $id) { ${SESSION_FIELDS} }
  }
`

export interface SettleTableInput {
  idempotencyKey: string
  sessionId: string
  method: "CASH" | "TRANSFER"
  expectedAmount: number
  /** For part of the tab. */
  amount?: number
  cashReceived?: number | null
}

export const SETTLE_TABLE: TypedDocumentNode<
  {
    settleTable: {
      amount: number
      changeDue: number
      orderCount: number
      closed: boolean
    }
  },
  { input: SettleTableInput }
> = gql`
  mutation SettleTable($input: SettleTableInput!) {
    settleTable(input: $input) {
      amount
      changeDue
      orderCount
      closed
    }
  }
`

export interface TableCharge {
  id: string
  amount: number
  status: "PENDING" | "SUCCESS" | "FAILED"
  needsCode: boolean
  /** The payment page. Empty for a MoMo prompt. */
  url: string | null
  displayText: string | null
}

export interface ChargeTableInput {
  idempotencyKey: string
  sessionId: string
  method: "MOMO" | "CARD" | "QR"
  amount: number
  phone?: string
  network?: "MTN" | "VODAFONE" | "AIRTELTIGO"
}

const CHARGE_FIELDS = `id amount status needsCode url displayText`

export const TABLE_CHARGES: TypedDocumentNode<
  { tableCharges: TableCharge[] },
  { sessionId: string }
> = gql`
  query TableCharges($sessionId: ID!) {
    tableCharges(sessionId: $sessionId) { ${CHARGE_FIELDS} }
  }
`

export const CHARGE_TABLE: TypedDocumentNode<
  { chargeTable: TableCharge },
  { input: ChargeTableInput }
> = gql`
  mutation ChargeTable($input: ChargeTableInput!) {
    chargeTable(input: $input) { ${CHARGE_FIELDS} }
  }
`

export const CHECK_TABLE_CHARGE: TypedDocumentNode<
  { checkTableCharge: TableCharge },
  { id: string }
> = gql`
  mutation CheckTableCharge($id: ID!) {
    checkTableCharge(id: $id) { ${CHARGE_FIELDS} }
  }
`

export const SUBMIT_TABLE_CHARGE_CODE: TypedDocumentNode<
  { submitTableChargeCode: TableCharge },
  { id: string; code: string }
> = gql`
  mutation SubmitTableChargeCode($id: ID!, $code: String!) {
    submitTableChargeCode(id: $id, code: $code) { ${CHARGE_FIELDS} }
  }
`

export const STOP_TABLE_CHARGE: TypedDocumentNode<
  { stopTableCharge: TableCharge },
  { id: string }
> = gql`
  mutation StopTableCharge($id: ID!) {
    stopTableCharge(id: $id) { ${CHARGE_FIELDS} }
  }
`

const FLOOR_FIELDS = `
  id label area active orderingPaused
  placement { x y width height shape }
  visit { id openedAt orderCount waitingOrders readyOrders total paid remaining paymentCount }
`

export const FLOOR_TABLES: TypedDocumentNode<{ floorTables: FloorTable[] }> =
  gql`
  query FloorTables {
    floorTables { ${FLOOR_FIELDS} }
  }
`

/** How long guests are told their order takes, for one station. */
export interface WaitTime {
  /** Null when the restaurant has no stations. */
  stationId: string | null
  name: string | null
  /** What guests see; null when there is nothing to go on. */
  minutes: number | null
  /** What staff set; null while it is estimated. */
  setMinutes: number | null
  until: string | null
  /** Phone orders still being made here. */
  openGuestOrders: number
  /** Null is no limit. */
  orderLimit: number | null
  /** At the limit: pause new phone orders, or show a longer wait. */
  limitPauses: boolean
  /** Why it takes no phone orders; null while it does. */
  paused: "STAFF" | "LIMIT" | null
}

const WAIT_FIELDS = `stationId name minutes setMinutes until openGuestOrders orderLimit limitPauses paused`

export const WAIT_TIMES: TypedDocumentNode<{ waitTimes: WaitTime[] }> = gql`
  query WaitTimes {
    waitTimes { ${WAIT_FIELDS} }
  }
`

export const SET_WAIT_TIME: TypedDocumentNode<
  { setWaitTime: WaitTime[] },
  { stationId: string | null; minutes: number | null }
> = gql`
  mutation SetWaitTime($stationId: ID, $minutes: Int) {
    setWaitTime(stationId: $stationId, minutes: $minutes) { ${WAIT_FIELDS} }
  }
`

export const SET_STATION_ORDERING: TypedDocumentNode<
  { setStationOrdering: WaitTime[] },
  { stationId: string | null; paused: boolean }
> = gql`
  mutation SetStationOrdering($stationId: ID, $paused: Boolean!) {
    setStationOrdering(stationId: $stationId, paused: $paused) { ${WAIT_FIELDS} }
  }
`

export const SET_STATION_LIMIT: TypedDocumentNode<
  { setStationLimit: WaitTime[] },
  { stationId: string | null; limit: number | null; pauses: boolean }
> = gql`
  mutation SetStationLimit($stationId: ID, $limit: Int, $pauses: Boolean!) {
    setStationLimit(stationId: $stationId, limit: $limit, pauses: $pauses) { ${WAIT_FIELDS} }
  }
`

export const SAVE_FLOOR_LAYOUT: TypedDocumentNode<
  { saveFloorLayout: FloorTable[] },
  { tables: FloorTableInput[] }
> = gql`
  mutation SaveFloorLayout($tables: [FloorTableInput!]!) {
    saveFloorLayout(tables: $tables) { ${FLOOR_FIELDS} }
  }
`

export const TABLE_CHANGED: TypedDocumentNode<{
  tableChanged: { orderPointId: string | null }
}> = gql`
  subscription TableChanged {
    tableChanged {
      orderPointId
    }
  }
`

export const TABLE_VISIT_ORDERS: TypedDocumentNode<
  { tableVisitOrders: TableVisitOrder[] },
  { sessionId: string }
> = gql`
  query TableVisitOrders($sessionId: ID!) {
    tableVisitOrders(sessionId: $sessionId) {
      paid
      remaining
      payments {
        id
        method
        amount
      }
      order {
        id
        ticketNumber
        status
        total
        createdAt
        channel
        createdBy {
          id
          name
        }
        # All of it: a smaller copy would replace the kitchen board's, allergies included.
        guestProfile {
          displayName
          allergies
          dietaryPreferences
          allergyNotes
        }
        items {
          id
          name
          quantity
        }
      }
    }
  }
`

/** An order a hotel guest asked to put on their room. Not an order until staff accept it. */
export interface RoomCharge {
  id: string
  /** What the guest typed, to check against the hotel's records. */
  guestName: string
  roomNumber: string
  pointLabel: string
  total: number
  notes: string | null
  createdAt: string
  expiresAt: string
  items: {
    name: string
    quantity: number
    options: string[]
    notes: string | null
  }[]
}

export const ROOM_CHARGES: TypedDocumentNode<{ roomCharges: RoomCharge[] }> =
  gql`
    query RoomCharges {
      roomCharges {
        id
        guestName
        roomNumber
        pointLabel
        total
        notes
        createdAt
        expiresAt
        items {
          name
          quantity
          options
          notes
        }
      }
    }
  `

export const ACCEPT_ROOM_CHARGE: TypedDocumentNode<
  { acceptRoomCharge: { id: string; ticketNumber: string } },
  { id: string }
> = gql`
  mutation AcceptRoomCharge($id: ID!) {
    acceptRoomCharge(id: $id) {
      id
      ticketNumber
    }
  }
`

export const REFUSE_ROOM_CHARGE: TypedDocumentNode<
  { refuseRoomCharge: boolean },
  { id: string; reason: string }
> = gql`
  mutation RefuseRoomCharge($id: ID!, $reason: String) {
    refuseRoomCharge(id: $id, reason: $reason)
  }
`

export interface RoomChargeStatement {
  date: string
  charged: number
  refunded: number
  total: number
  csv: string
  lines: {
    id: string
    kind: "CHARGE" | "REFUND"
    at: string
    roomNumber: string
    guestName: string
    ticketNumber: string
    amount: number
  }[]
}

export const ROOM_CHARGE_STATEMENT: TypedDocumentNode<
  { roomChargeStatement: RoomChargeStatement },
  { date: string | null }
> = gql`
  query RoomChargeStatement($date: String) {
    roomChargeStatement(date: $date) {
      date
      charged
      refunded
      total
      csv
      lines {
        id
        kind
        at
        roomNumber
        guestName
        ticketNumber
        amount
      }
    }
  }
`
