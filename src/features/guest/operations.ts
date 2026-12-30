import { gql } from "@apollo/client"
import type { AllergyWarning, ItemDiet } from "@/features/guest/allergies"
import type { GuestTheme } from "@/features/guest/guest-theme"
import type { TypedDocumentNode } from "@apollo/client"

import {
  GUEST_ACCOUNT_FIELDS,
  GUEST_SESSION_FIELDS,
} from "@/features/guest/guest-session"
import type { GuestAccount, GuestSession } from "@/features/guest/guest-session"

export type OrderPointKind = "TABLE" | "WALK_IN" | "ROOM"
export type GuestOrderStatus =
  "NEW" | "PREPARING" | "READY" | "COMPLETED" | "CANCELLED"
export type GuestRequestKind = "CALL_WAITER" | "REQUEST_BILL" | "CASH_PAYMENT"

export interface GuestVenue {
  restaurant: {
    name: string
    slug: string
    currency: string
    description: string | null
    logoUrl: string | null
    coverUrl: string | null
  }
  point: { kind: OrderPointKind; label: string } | null
  acceptingOrders: boolean
  /** Staff stopped orders at this table only. Guests here can still pay. */
  orderingPausedHere?: boolean
  cashAllowed: boolean
  onlinePaymentAllowed: boolean
  /** Tips to offer before paying by phone. Empty when the restaurant does not ask. */
  tipPercents: number[]
  atMomoPaused: boolean
}

/** How long orders take now. No name when everything is made in one place. */
export interface GuestWait {
  name: string | null
  minutes: number
}

export interface GuestModifierOption {
  id: string
  name: string
  priceDelta: number
  imageUrl: string | null
}
export interface GuestModifierGroup {
  id: string
  name: string
  minSelections: number
  maxSelections: number
  options: GuestModifierOption[]
}
export interface GuestMenuItem {
  id: string
  categoryId: string
  name: string
  description: string | null
  price: number
  preparationTimeMinutes: number | null
  available: boolean
  /** Its whole category is off for now, so it isn't sold out. */
  categoryOff?: boolean
  /** Missing until it loads, which counts as nobody having checked. */
  diet?: ItemDiet
  /** For a guest with saved allergies: it has one, or nobody has checked. */
  allergyWarning?: AllergyWarning | null
  /** The bar or kitchen that makes it is taking no phone orders for now. */
  pausedNow?: boolean
  imageUrl: string | null
  modifierGroups: GuestModifierGroup[]
}
export interface GuestMenuCategory {
  id: string
  name: string
  sortOrder: number
  color: string | null
  off?: boolean
  offUntil?: string | null
}
export interface GuestMenu {
  categories: GuestMenuCategory[]
  items: GuestMenuItem[]
}

export interface GuestOrderItem {
  name: string
  quantity: number
  unitPrice: number
  lineTotal: number
  notes: string | null
  modifiers: { name: string; priceDelta: number }[]
}
export interface GuestOrder {
  id: string
  ticketNumber: string
  status: GuestOrderStatus
  channel: string
  subtotal: number
  taxAmount: number
  /** Part of the total. */
  tip: number
  total: number
  declaredPaymentMethod: "CASH" | "PAYSTACK" | "ROOM" | null
  declaredCashTendered: number | null
  changeDue: number | null
  paid: boolean
  createdAt: string
  items: GuestOrderItem[]
  /** One for each station making part of it, such as Drinks. */
  parts: { name: string; status: GuestOrder["status"] }[]
}
/** An order with the time of each step, for the progress timeline. */
export interface TrackedOrder extends GuestOrder {
  preparingAt: string | null
  readyAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  estimatedReadyAt: string | null
}
/** An item on the table's bill, for guests who pay for what they had. */
export interface GuestBillItem {
  id: string
  name: string
  quantity: number
  /** The whole line, with its part of any tax or discount. */
  amount: number
  /** How many nobody has paid for, or is paying for now. */
  left: number
  leftAmount: number
  /** This guest ordered it. */
  mine: boolean
  /** First names of those who paid for it, or are paying now. */
  takenBy: string[]
}
/** Someone at the table paying by phone towards the bill. */
export interface GuestBillPayer {
  id: string
  name: string | null
  status: "PAYING" | "PAID"
  /** Without any tip. */
  amount: number
  mine: boolean
}
export interface GuestBill {
  orders: { order: GuestOrder; paid: number; remaining: number }[]
  items: GuestBillItem[]
  total: number
  paid: number
  remaining: number
  /** The part of what remains that others at the table are paying right now. */
  beingPaid: number
  /** Set once someone has paid an equal share. */
  splitPeople: number | null
  splitPaid: number
  payers: GuestBillPayer[]
  /** What staff took at the till, such as cash. */
  paidWithStaff: number
}
/** One order's own bill, opened from the QR code printed on it. */
export interface GuestOrderBill {
  restaurant: Pick<
    GuestVenue["restaurant"],
    "name" | "slug" | "currency" | "logoUrl"
  >
  ticketNumber: string
  tableLabel: string | null
  status: "OPEN" | "PAID" | "CANCELLED"
  bill: GuestBill
  payable: boolean
  /** Why an open bill can't be paid by phone. */
  problem: string | null
  tipPercents: number[]
  atMomoPaused: boolean
}
/** Which part of the bill to pay: exactly one of these. */
export type TableShare =
  | { people: number }
  | { items: { id: string; quantity: number }[] }
  | { amount: number }
export interface GuestServiceRequest {
  id: string
  kind: GuestRequestKind
  status: string
  amountDue: number | null
  cashTendered: number | null
  changeDue: number | null
  createdAt: string
}
/** The guest's last order on this visit, with the ids to order it again. */
export interface GuestRound {
  orderId: string
  orderedAt: string
  /** When to ask about another round. Null when the restaurant doesn't. */
  remindAt: string | null
  lines: {
    menuItemId: string | null
    name: string
    quantity: number
    modifierOptionIds: string[]
    optionsRemoved: boolean
    notes: string | null
  }[]
}
export interface GuestPricedCart {
  lines: {
    menuItemId: string
    name: string
    quantity: number
    unitPrice: number
    lineTotal: number
    modifiers: { name: string; priceDelta: number }[]
  }[]
  subtotal: number
  taxAmount: number
  total: number
}
export interface GuestPayment {
  id: string
  /** TAB pays a table's bill, ORDER one order from its printed bill. */
  scope: "CHECKOUT" | "TAB" | "ORDER"
  /** REFUND_DUE: paid, but the order could not be placed. */
  status: "PENDING" | "SUCCESS" | "FAILED" | "REFUND_DUE"
  amount: number
  /** The part of the amount that is a tip. */
  tip: number
  currency: string
  reference: string
  authorizationUrl: string | null
  orderId: string | null
  paidAt: string | null
  /** Asked for only when confirming: whether to ask how the visit was. */
  canRate?: boolean
  /** Asked for only when confirming: the restaurant's Google review page. */
  googleReviewUrl?: string | null
}
export type GuestRatingTag = "FOOD" | "DRINKS" | "SERVICE" | "WAIT_TIME"

export interface CartItemInput {
  menuItemId: string
  quantity: number
  modifierOptionIds: string[]
  notes: string | null
  suggested?: boolean
}

export const ORDER_FIELDS = `
  id ticketNumber status channel subtotal taxAmount tip total
  declaredPaymentMethod declaredCashTendered changeDue paid createdAt
  items { name quantity unitPrice lineTotal notes modifiers { name priceDelta } }
  parts { name status }
`
const REQUEST_FIELDS = `id kind status amountDue cashTendered changeDue createdAt`
const BILL_FIELDS = `
  orders { order { ${ORDER_FIELDS} } paid remaining }
  items { id name quantity amount left leftAmount mine takenBy }
  total paid remaining beingPaid splitPeople splitPaid
  payers { id name status amount mine }
  paidWithStaff
`
const PAYMENT_FIELDS = `id scope status amount tip currency reference authorizationUrl orderId paidAt`

export const GUEST_VENUE: TypedDocumentNode<
  { guestVenue: GuestVenue },
  { slug: string; token?: string | null }
> = gql`
  query GuestVenue($slug: String!, $token: String) {
    guestVenue(slug: $slug, token: $token) {
      restaurant {
        name
        slug
        currency
        description
        logoUrl
        coverUrl
      }
      point {
        kind
        label
      }
      acceptingOrders
      orderingPausedHere
      cashAllowed
      onlinePaymentAllowed
      tipPercents
      atMomoPaused
    }
  }
`

export const GUEST_MENU: TypedDocumentNode<
  { guestMenu: GuestMenu },
  { slug: string }
> = gql`
  query GuestMenu($slug: String!) {
    guestMenu(slug: $slug) {
      categories {
        id
        name
        sortOrder
        color
        off
        offUntil
      }
      items {
        id
        categoryId
        name
        description
        price
        preparationTimeMinutes
        available
        imageUrl
        modifierGroups {
          id
          name
          minSelections
          maxSelections
          options {
            id
            name
            priceDelta
            imageUrl
          }
        }
      }
    }
  }
`

/** Items of a station that takes no phone orders for now. */
export interface GuestPause {
  name: string | null
  itemIds: string[]
}

/** Apart from GUEST_MENU so an older API still serves the menu. */
export const GUEST_PAUSES: TypedDocumentNode<
  { guestPauses: GuestPause[] },
  { slug: string }
> = gql`
  query GuestPauses($slug: String!) {
    guestPauses(slug: $slug) {
      name
      itemIds
    }
  }
`

/** Apart from GUEST_VENUE so an older API still serves the menu. */
export const GUEST_WAITS: TypedDocumentNode<
  { guestVenue: { waits: GuestWait[] } },
  { slug: string; token?: string | null }
> = gql`
  query GuestWaits($slug: String!, $token: String) {
    guestVenue(slug: $slug, token: $token) {
      waits {
        name
        minutes
      }
    }
  }
`

/** Apart from GUEST_VENUE so an older API still serves the menu. */
export const GUEST_THEME: TypedDocumentNode<
  {
    guestVenue: { restaurant: { slug: string; theme: GuestTheme | null } }
  },
  { slug: string }
> = gql`
  query GuestTheme($slug: String!) {
    guestVenue(slug: $slug) {
      restaurant {
        slug
        theme {
          preset
          accent
          layout
          corners
          font
        }
      }
    }
  }
`

export const MY_RECENT_ORDERS: TypedDocumentNode<
  { myRecentOrders: TrackedOrder[] },
  { slug: string }
> = gql`
  query MyRecentOrders($slug: String!) {
    myRecentOrders(slug: $slug) {
      ${ORDER_FIELDS}
      preparingAt readyAt completedAt cancelledAt estimatedReadyAt
    }
  }
`

export const GUEST_TRENDING: TypedDocumentNode<
  { guestTrendingItemIds: string[] },
  { slug: string }
> = gql`
  query GuestTrending($slug: String!) {
    guestTrendingItemIds(slug: $slug)
  }
`

export const GUEST_SUGGESTIONS: TypedDocumentNode<
  { guestSuggestions: string[] },
  { slug: string; menuItemIds: string[] }
> = gql`
  query GuestSuggestions($slug: String!, $menuItemIds: [ID!]!) {
    guestSuggestions(slug: $slug, menuItemIds: $menuItemIds)
  }
`

/** Picked from the guest's past orders and diet, without what they are allergic to. */
export const GUEST_FOR_YOU: TypedDocumentNode<
  { guestForYou: string[] },
  { slug: string }
> = gql`
  query GuestForYou($slug: String!) {
    guestForYou(slug: $slug)
  }
`

export const MY_LAST_ROUND: TypedDocumentNode<
  { myLastRound: GuestRound | null },
  { slug: string; token: string }
> = gql`
  query MyLastRound($slug: String!, $token: String!) {
    myLastRound(slug: $slug, token: $token) {
      orderId
      orderedAt
      remindAt
      lines {
        menuItemId
        name
        quantity
        modifierOptionIds
        optionsRemoved
        notes
      }
    }
  }
`

export const GUEST_PRICE_CART: TypedDocumentNode<
  { guestPriceCart: GuestPricedCart },
  { slug: string; items: CartItemInput[] }
> = gql`
  query GuestPriceCart($slug: String!, $items: [GuestCartItemInput!]!) {
    guestPriceCart(slug: $slug, items: $items) {
      lines {
        menuItemId
        name
        quantity
        unitPrice
        lineTotal
        modifiers {
          name
          priceDelta
        }
      }
      subtotal
      taxAmount
      total
    }
  }
`

export const MY_TABLE_BILL: TypedDocumentNode<
  { myTableBill: GuestBill },
  { slug: string; token: string }
> = gql`
  query MyTableBill($slug: String!, $token: String!) {
    myTableBill(slug: $slug, token: $token) { ${BILL_FIELDS} }
  }
`

export const GUEST_ORDER_BILL: TypedDocumentNode<
  { guestOrderBill: GuestOrderBill },
  { code: string }
> = gql`
  query GuestOrderBill($code: String!) {
    guestOrderBill(code: $code) {
      restaurant { name slug currency logoUrl }
      ticketNumber tableLabel status payable problem tipPercents atMomoPaused
      bill { ${BILL_FIELDS} }
    }
  }
`

export const MY_SERVICE_REQUESTS: TypedDocumentNode<
  { myServiceRequests: GuestServiceRequest[] },
  { slug: string; token: string }
> = gql`
  query MyServiceRequests($slug: String!, $token: String!) {
    myServiceRequests(slug: $slug, token: $token) { ${REQUEST_FIELDS} }
  }
`

export const MY_GUEST_ORDERS: TypedDocumentNode<
  { myGuestOrders: GuestOrder[] },
  { limit?: number }
> = gql`
  query MyGuestOrders($limit: Int) {
    myGuestOrders(limit: $limit) { ${ORDER_FIELDS} }
  }
`

export const MY_GUEST_ORDER: TypedDocumentNode<
  { myGuestOrder: GuestOrder },
  { id: string }
> = gql`
  query MyGuestOrder($id: ID!) {
    myGuestOrder(id: $id) { ${ORDER_FIELDS} }
  }
`

export const REQUEST_GUEST_OTP: TypedDocumentNode<
  { requestGuestOtp: { sent: boolean; expiresInSeconds: number } },
  { phone: string; slug?: string }
> = gql`
  mutation RequestGuestOtp($phone: String!, $slug: String) {
    requestGuestOtp(phone: $phone, slug: $slug) {
      sent
      expiresInSeconds
    }
  }
`

export const VERIFY_GUEST_OTP: TypedDocumentNode<
  { verifyGuestOtp: GuestSession & { newAccount: boolean } },
  { phone: string; code: string; slug?: string }
> = gql`
  mutation VerifyGuestOtp($phone: String!, $code: String!, $slug: String) {
    verifyGuestOtp(phone: $phone, code: $code, slug: $slug) { ${GUEST_SESSION_FIELDS} }
  }
`

export const LOGOUT_GUEST: TypedDocumentNode<
  { logoutGuest: boolean },
  { refreshToken: string }
> = gql`
  mutation LogoutGuest($refreshToken: String!) {
    logoutGuest(refreshToken: $refreshToken)
  }
`

export const GUEST_PROFILE_OPTIONS: TypedDocumentNode<
  {
    guestProfileOptions: { allergies: string[]; dietaryPreferences: string[] }
  },
  Record<string, never>
> = gql`
  query GuestProfileOptions {
    guestProfileOptions {
      allergies
      dietaryPreferences
    }
  }
`

export const GUEST_AUTH_OPTIONS: TypedDocumentNode<
  { guestAuthOptions: { phoneSignIn: boolean } },
  Record<string, never>
> = gql`
  query GuestAuthOptions {
    guestAuthOptions {
      phoneSignIn
    }
  }
`

/** Starts a guest with just a name: no text message, the device keeps the session. */
export const START_GUEST_SESSION: TypedDocumentNode<
  { startGuestSession: GuestSession & { newAccount: boolean } },
  {
    input: { displayName: string; contactPhone?: string | null; slug?: string }
  }
> = gql`
  mutation StartGuestSession($input: StartGuestSessionInput!) {
    startGuestSession(input: $input) { ${GUEST_SESSION_FIELDS} }
  }
`

export const UPDATE_MY_PROFILE: TypedDocumentNode<
  { updateMyProfile: GuestAccount },
  {
    input: {
      displayName?: string | null
      contactPhone?: string | null
      allergies?: string[]
      dietaryPreferences?: string[]
      allergyNotes?: string | null
      birthday?: string | null
      acceptProfileTerms?: boolean
    }
  }
> = gql`
  mutation UpdateMyProfile($input: GuestProfileInput!) {
    updateMyProfile(input: $input) { ${GUEST_ACCOUNT_FIELDS} }
  }
`

export const DELETE_MY_ACCOUNT: TypedDocumentNode<
  { deleteMyAccount: boolean },
  Record<string, never>
> = gql`
  mutation DeleteMyAccount {
    deleteMyAccount
  }
`

export const START_TABLE_VISIT: TypedDocumentNode<
  {
    startTableVisit: { id: string; joinedExisting: boolean; openedAt: string }
  },
  { slug: string; token: string }
> = gql`
  mutation StartTableVisit($slug: String!, $token: String!) {
    startTableVisit(slug: $slug, token: $token) {
      id
      joinedExisting
      openedAt
    }
  }
`

export const PLACE_TABLE_ORDER: TypedDocumentNode<
  { placeTableOrder: GuestOrder },
  {
    input: {
      idempotencyKey: string
      slug: string
      token: string
      items: CartItemInput[]
      notes?: string | null
      shareContactWithRestaurant?: boolean
      rewardId?: string
      marketingConsent?: boolean
      payment?: { method: "CASH" | "PAYSTACK"; cashTendered?: number | null }
    }
  }
> = gql`
  mutation PlaceTableOrder($input: PlaceTableOrderInput!) {
    placeTableOrder(input: $input) { ${ORDER_FIELDS} }
  }
`

export const RAISE_SERVICE_REQUEST: TypedDocumentNode<
  { raiseServiceRequest: GuestServiceRequest },
  { slug: string; token: string; kind: GuestRequestKind; note?: string | null }
> = gql`
  mutation RaiseServiceRequest($slug: String!, $token: String!, $kind: GuestRequestKind!, $note: String) {
    raiseServiceRequest(slug: $slug, token: $token, kind: $kind, note: $note) { ${REQUEST_FIELDS} }
  }
`

export const DECLARE_CASH_PAYMENT: TypedDocumentNode<
  { declareCashPayment: GuestServiceRequest },
  { slug: string; token: string; cashTendered: number }
> = gql`
  mutation DeclareCashPayment($slug: String!, $token: String!, $cashTendered: Int!) {
    declareCashPayment(slug: $slug, token: $token, cashTendered: $cashTendered) { ${REQUEST_FIELDS} }
  }
`

export const CANCEL_SERVICE_REQUEST: TypedDocumentNode<
  { cancelServiceRequest: GuestServiceRequest },
  { id: string }
> = gql`
  mutation CancelServiceRequest($id: ID!) {
    cancelServiceRequest(id: $id) { ${REQUEST_FIELDS} }
  }
`

export const PAY_TABLE_BILL: TypedDocumentNode<
  { payTableBill: GuestPayment },
  {
    idempotencyKey: string
    slug: string
    token: string
    tip?: number | null
    share?: TableShare | null
    /** The share as shown, without the tip: refused if the bill has changed. */
    expectedAmount?: number
  }
> = gql`
  mutation PayTableBill($idempotencyKey: String!, $slug: String!, $token: String!, $tip: Int, $share: TableShareInput, $expectedAmount: Int) {
    payTableBill(idempotencyKey: $idempotencyKey, slug: $slug, token: $token, tip: $tip, share: $share, expectedAmount: $expectedAmount) { ${PAYMENT_FIELDS} }
  }
`

/** For someone paying a printed bill, who isn't asked for a name. */
export const START_PAYER_SESSION: TypedDocumentNode<
  { startPayerSession: GuestSession & { newAccount: boolean } },
  { code: string }
> = gql`
  mutation StartPayerSession($code: String!) {
    startPayerSession(code: $code) { ${GUEST_SESSION_FIELDS} }
  }
`

export const PAY_ORDER_BILL: TypedDocumentNode<
  { payOrderBill: GuestPayment },
  {
    idempotencyKey: string
    code: string
    tip?: number | null
    share?: TableShare | null
    /** The share as shown, without the tip: refused if the bill has changed. */
    expectedAmount?: number
  }
> = gql`
  mutation PayOrderBill($idempotencyKey: String!, $code: String!, $tip: Int, $share: TableShareInput, $expectedAmount: Int) {
    payOrderBill(idempotencyKey: $idempotencyKey, code: $code, tip: $tip, share: $share, expectedAmount: $expectedAmount) { ${PAYMENT_FIELDS} }
  }
`

export const START_WALK_IN_CHECKOUT: TypedDocumentNode<
  { startWalkInCheckout: GuestPayment },
  {
    input: {
      idempotencyKey: string
      slug: string
      token: string
      items: CartItemInput[]
      notes?: string | null
      diningType?: "TAKEAWAY" | "DINE_IN"
      shareContactWithRestaurant?: boolean
      rewardId?: string
      marketingConsent?: boolean
    }
  }
> = gql`
  mutation StartWalkInCheckout($input: StartWalkInCheckoutInput!) {
    startWalkInCheckout(input: $input) { ${PAYMENT_FIELDS} }
  }
`

/** An order the guest asked to put on their hotel room. Staff accept or refuse it. */
export interface GuestRoomCharge {
  id: string
  status: "PENDING_STAFF" | "REFUSED" | "EXPIRED"
  roomNumber: string
  total: number
  notes: string | null
  refusalReason: string | null
  createdAt: string
  items: {
    menuItemId: string
    name: string
    quantity: number
    modifierOptionIds: string[]
    notes: string | null
  }[]
}
const ROOM_CHARGE_FIELDS = `
  id status roomNumber total notes refusalReason createdAt
  items { menuItemId name quantity modifierOptionIds notes }
`

/** Apart from GUEST_VENUE so an older API still serves the menu. */
export const ROOM_CHARGE_ALLOWED: TypedDocumentNode<
  { roomChargeAllowed: boolean },
  { slug: string; token: string }
> = gql`
  query RoomChargeAllowed($slug: String!, $token: String!) {
    roomChargeAllowed(slug: $slug, token: $token)
  }
`

export const MY_ROOM_CHARGES: TypedDocumentNode<
  { myRoomCharges: GuestRoomCharge[] },
  { slug: string }
> = gql`
  query MyRoomCharges($slug: String!) {
    myRoomCharges(slug: $slug) { ${ROOM_CHARGE_FIELDS} }
  }
`

export const REQUEST_ROOM_CHARGE: TypedDocumentNode<
  { requestRoomCharge: GuestRoomCharge },
  {
    input: {
      idempotencyKey: string
      slug: string
      token: string
      items: CartItemInput[]
      notes?: string | null
      shareContactWithRestaurant?: boolean
      rewardId?: string
      guestName: string
      roomNumber: string
    }
  }
> = gql`
  mutation RequestRoomCharge($input: RequestRoomChargeInput!) {
    requestRoomCharge(input: $input) { ${ROOM_CHARGE_FIELDS} }
  }
`

export const CANCEL_ROOM_CHARGE: TypedDocumentNode<
  { cancelRoomCharge: boolean },
  { id: string }
> = gql`
  mutation CancelRoomCharge($id: ID!) {
    cancelRoomCharge(id: $id)
  }
`

export const MY_REFUND_DUE: TypedDocumentNode<
  { myRefundDue: GuestPayment | null },
  { slug: string }
> = gql`
  query MyRefundDue($slug: String!) {
    myRefundDue(slug: $slug) { ${PAYMENT_FIELDS} }
  }
`

export const CONFIRM_GUEST_PAYMENT: TypedDocumentNode<
  { confirmGuestPayment: GuestPayment },
  { reference: string }
> = gql`
  mutation ConfirmGuestPayment($reference: String!) {
    confirmGuestPayment(reference: $reference) { ${PAYMENT_FIELDS} canRate googleReviewUrl }
  }
`

export const GOOGLE_REVIEW_OPENED: TypedDocumentNode<
  { googleReviewOpened: boolean },
  { reference: string }
> = gql`
  mutation GoogleReviewOpened($reference: String!) {
    googleReviewOpened(reference: $reference)
  }
`

export const RATE_VISIT: TypedDocumentNode<
  { rateVisit: boolean },
  {
    reference: string
    stars: number
    tags: GuestRatingTag[]
    comment: string | null
  }
> = gql`
  mutation RateVisit(
    $reference: String!
    $stars: Int!
    $tags: [GuestRatingTag!]
    $comment: String
  ) {
    rateVisit(
      reference: $reference
      stars: $stars
      tags: $tags
      comment: $comment
    )
  }
`

/** Apart from GUEST_MENU, so an older API still serves the menu. */
export const GUEST_MENU_TRANSLATIONS: TypedDocumentNode<
  { guestMenuTranslations: { source: string; text: string }[] },
  { slug: string; language: string }
> = gql`
  query GuestMenuTranslations($slug: String!, $language: String!) {
    guestMenuTranslations(slug: $slug, language: $language) {
      source
      text
    }
  }
`
