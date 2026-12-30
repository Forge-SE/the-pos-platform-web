import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import type { CartLine } from "@/features/guest/cart"
import type {
  CartItemInput,
  GuestMenuItem,
  GuestPricedCart,
} from "@/features/guest/operations"

export interface GuestReward {
  id: string
  name: string
  points: number
  amountOff: number | null
  menuItemId: string | null
  itemName: string | null
  available: boolean
}
export interface GuestLoyalty {
  spendPerPoint: number
  phoneConfirmed: boolean
  joined: boolean
  points: number
  rewards: GuestReward[]
}

const LOYALTY_FIELDS = `
  spendPerPoint
  phoneConfirmed
  joined
  points
  rewards { id name points amountOff menuItemId itemName available }
`

export const GUEST_LOYALTY: TypedDocumentNode<
  { guestLoyalty: GuestLoyalty | null },
  { slug: string }
> = gql`
  query GuestLoyalty($slug: String!) {
    guestLoyalty(slug: $slug) { ${LOYALTY_FIELDS} }
  }
`

export const JOIN_LOYALTY: TypedDocumentNode<
  { joinLoyalty: GuestLoyalty },
  { slug: string }
> = gql`
  mutation JoinLoyalty($slug: String!) {
    joinLoyalty(slug: $slug) { ${LOYALTY_FIELDS} }
  }
`

/** Apart from the plain price, which has to work on a restaurant without points. */
export const GUEST_PRICE_REWARD: TypedDocumentNode<
  { guestPriceCart: GuestPricedCart & { rewardDiscount: number } },
  { slug: string; items: CartItemInput[]; rewardId: string }
> = gql`
  query GuestPriceReward(
    $slug: String!
    $items: [GuestCartItemInput!]!
    $rewardId: ID
  ) {
    guestPriceCart(slug: $slug, items: $items, rewardId: $rewardId) {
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
      rewardDiscount
      taxAmount
      total
    }
  }
`

export interface OrderPoints {
  id: string
  rewardName: string | null
  rewardDiscount: number
  pointsEarned: number
}
export const MY_ORDER_POINTS: TypedDocumentNode<
  { myRecentOrders: OrderPoints[] },
  { slug: string }
> = gql`
  query MyOrderPoints($slug: String!) {
    myRecentOrders(slug: $slug) {
      id
      rewardName
      rewardDiscount
      pointsEarned
    }
  }
`

/** What a bill earns. Tips don't count. */
export const pointsFor = (total: number, spendPerPoint: number) =>
  Math.max(0, Math.floor(total / spendPerPoint))

/** Sold out covers a free item that is off, or on a paused station, just now. */
export function isOnOffer(reward: GuestReward, menuItems: GuestMenuItem[]) {
  if (!reward.available) return false
  if (!reward.menuItemId) return true
  const item = menuItems.find(({ id }) => id === reward.menuItemId)
  return Boolean(item?.available && !item.categoryOff)
}

/**
 * The chosen reward, while it can still be used. Taking the free item out of
 * the cart, or finding too few points, quietly drops it.
 */
export function rewardInUse(
  loyalty: GuestLoyalty | null,
  rewardId: string | null,
  lines: Pick<CartLine, "menuItemId">[]
): GuestReward | null {
  if (!loyalty?.joined || !rewardId) return null
  const reward = loyalty.rewards.find(({ id }) => id === rewardId)
  if (!reward || reward.points > loyalty.points) return null
  const inCart =
    !reward.menuItemId ||
    lines.some(({ menuItemId }) => menuItemId === reward.menuItemId)
  return inCart ? reward : null
}
