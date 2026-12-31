import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

type Status = "INVITED" | "ACTIVE"
export interface FoodHall {
  enabled: boolean
  paystackConnected: boolean
  vendors: { id: string; name: string; status: Status; canBePaid: boolean }[]
  refundsDue: Refund[]
}
export interface Refund {
  id: string
  vendor: string
  amount: number
  /** Finds the payment in Paystack. */
  reference: string
  reason: string | null
  paidAt: string | null
}
export interface Membership {
  id: string
  hallName: string
  status: Status
  account: { name: string | null; bank: string | null; last4: string } | null
}
export interface PayoutAccount {
  businessName: string
  bankCode: string
  accountNumber: string
}
export interface Totals {
  orders: number
  sales: number
  fees: number
  refunded: number
  refundDue: number
}
export type VendorTotals = Totals & { vendorId: string; name: string }

const HALL = `enabled paystackConnected vendors { id name status canBePaid } refundsDue { id vendor amount reference reason paidAt }`
const MEMBERSHIP = `id hallName status account { name bank last4 }`
const TOTALS = `orders sales fees refunded refundDue`

export const FOOD_HALL: TypedDocumentNode<{
  foodHall: FoodHall
  foodHallMemberships: Membership[]
}> = gql`
  query FoodHall {
    foodHall { ${HALL} }
    foodHallMemberships { ${MEMBERSHIP} }
  }
`

export const FOOD_HALL_REPORT: TypedDocumentNode<
  { foodHallReport: { vendors: VendorTotals[]; total: Totals } },
  { from: string; to: string }
> = gql`
  query FoodHallReport($from: String!, $to: String!) {
    foodHallReport(from: $from, to: $to) {
      vendors { vendorId name ${TOTALS} }
      total { ${TOTALS} }
    }
  }
`

export const FOOD_HALL_BANKS: TypedDocumentNode<
  { foodHallBanks: { name: string; code: string }[] },
  { membershipId: string }
> = gql`
  query FoodHallBanks($membershipId: ID!) {
    foodHallBanks(membershipId: $membershipId) {
      name
      code
    }
  }
`

export const SET_FOOD_HALL: TypedDocumentNode<
  { setFoodHallEnabled: FoodHall },
  { enabled: boolean }
> = gql`
  mutation SetFoodHallEnabled($enabled: Boolean!) {
    setFoodHallEnabled(enabled: $enabled) { ${HALL} }
  }
`

export const INVITE_VENDOR: TypedDocumentNode<
  { inviteFoodHallVendor: FoodHall },
  { code: string }
> = gql`
  mutation InviteFoodHallVendor($code: String!) {
    inviteFoodHallVendor(code: $code) { ${HALL} }
  }
`

export const REMOVE_VENDOR: TypedDocumentNode<
  { removeFoodHallVendor: FoodHall },
  { id: string }
> = gql`
  mutation RemoveFoodHallVendor($id: ID!) {
    removeFoodHallVendor(id: $id) { ${HALL} }
  }
`

export const MARK_REFUNDED: TypedDocumentNode<
  { markFoodHallRefunded: FoodHall },
  { id: string }
> = gql`
  mutation MarkFoodHallRefunded($id: ID!) {
    markFoodHallRefunded(id: $id) { ${HALL} }
  }
`

export const JOIN_HALL: TypedDocumentNode<
  { joinFoodHall: Membership[] },
  { membershipId: string; account: PayoutAccount }
> = gql`
  mutation JoinFoodHall(
    $membershipId: ID!
    $account: FoodHallPayoutAccountInput!
  ) {
    joinFoodHall(membershipId: $membershipId, account: $account) { ${MEMBERSHIP} }
  }
`

export const LEAVE_HALL: TypedDocumentNode<
  { leaveFoodHall: Membership[] },
  { membershipId: string }
> = gql`
  mutation LeaveFoodHall($membershipId: ID!) {
    leaveFoodHall(membershipId: $membershipId) { ${MEMBERSHIP} }
  }
`
