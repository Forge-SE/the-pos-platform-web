import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import { ORDER_FIELDS } from "@/features/guest/operations"
import type {
  CartItemInput,
  GuestOrder,
  GuestVenue,
  GuestWait,
} from "@/features/guest/operations"

export interface HallVendor {
  restaurant: Pick<
    GuestVenue["restaurant"],
    "name" | "slug" | "description" | "logoUrl" | "coverUrl"
  >
  acceptingOrders: boolean
  waits: GuestWait[]
}
export interface FoodHall {
  vendors: HallVendor[]
  atMomoPaused: boolean
}
export interface HallCartInput {
  vendorSlug: string
  items: CartItemInput[]
  notes: string | null
}
export interface HallPart {
  id: string
  vendor: string
  /** REFUND_DUE: paid, but this vendor couldn't take the order. */
  status: "PENDING" | "PLACED" | "REFUND_DUE" | "REFUNDED"
  amount: number
  order: GuestOrder | null
}
export interface HallPayment {
  id: string
  status: "PENDING" | "PAID" | "FAILED"
  amount: number
  currency: string
  reference: string
  createdAt: string
  parts: HallPart[]
}

/** Apart from GUEST_VENUE so an older API still serves the menu. */
export const GUEST_IS_HALL: TypedDocumentNode<
  { guestVenue: { foodHall: boolean } },
  { slug: string; token?: string | null }
> = gql`
  query GuestIsHall($slug: String!, $token: String) {
    guestVenue(slug: $slug, token: $token) {
      foodHall
    }
  }
`

export const GUEST_FOOD_HALL: TypedDocumentNode<
  { guestFoodHall: FoodHall },
  { slug: string; token: string }
> = gql`
  query GuestFoodHall($slug: String!, $token: String!) {
    guestFoodHall(slug: $slug, token: $token) {
      vendors {
        restaurant {
          name
          slug
          description
          logoUrl
          coverUrl
        }
        acceptingOrders
        waits {
          name
          minutes
        }
      }
      atMomoPaused
    }
  }
`

export const GUEST_PRICE_HALL_CART: TypedDocumentNode<
  {
    guestPriceHallCart: {
      parts: { restaurant: { slug: string }; cart: { total: number } }[]
      total: number
    }
  },
  { slug: string; token: string; carts: HallCartInput[] }
> = gql`
  query GuestPriceHallCart(
    $slug: String!
    $token: String!
    $carts: [GuestHallCartInput!]!
  ) {
    guestPriceHallCart(slug: $slug, token: $token, carts: $carts) {
      parts {
        restaurant {
          slug
        }
        cart {
          total
        }
      }
      total
    }
  }
`

export const START_HALL_CHECKOUT: TypedDocumentNode<
  { startHallCheckout: { id: string; authorizationUrl: string | null } },
  { input: Record<string, unknown> }
> = gql`
  mutation StartHallCheckout($input: StartHallCheckoutInput!) {
    startHallCheckout(input: $input) {
      id
      authorizationUrl
    }
  }
`

const HALL_PAYMENT_FIELDS = `
  id status amount currency reference createdAt
  parts { id vendor status amount order { ${ORDER_FIELDS} } }
`

export const CONFIRM_HALL_PAYMENT: TypedDocumentNode<
  { confirmHallPayment: HallPayment },
  { reference: string }
> = gql`
  mutation ConfirmHallPayment($reference: String!) {
    confirmHallPayment(reference: $reference) { ${HALL_PAYMENT_FIELDS} }
  }
`

export const MY_HALL_PAYMENTS: TypedDocumentNode<
  { myHallPayments: HallPayment[] },
  { slug: string }
> = gql`
  query MyHallPayments($slug: String!) {
    myHallPayments(slug: $slug) { ${HALL_PAYMENT_FIELDS} }
  }
`
