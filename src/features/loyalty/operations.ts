import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

export interface LoyaltyReward {
  id: string
  name: string
  points: number
  amountOff: number | null
  menuItemId: string | null
  itemName: string | null
  available: boolean
}
export interface LoyaltyProgram {
  enabled: boolean
  spendPerPoint: number
  rewards: LoyaltyReward[]
}
export interface LoyaltyRewardInput {
  id?: string
  name: string
  points: number
  amountOff?: number
  menuItemId?: string
}
export interface CustomerPoints {
  joinedAt: string
  points: number
  entries: Array<{
    id: string
    kind: "EARN" | "REFUND" | "REDEEM" | "RETURN"
    points: number
    rewardName: string | null
    ticketNumber: string | null
    createdAt: string
  }>
}

const PROGRAM_FIELDS = `
  enabled
  spendPerPoint
  rewards { id name points amountOff menuItemId itemName available }
`

export const LOYALTY_PROGRAM: TypedDocumentNode<{
  loyaltyProgram?: LoyaltyProgram
}> = gql`
  query LoyaltyProgram {
    loyaltyProgram { ${PROGRAM_FIELDS} }
  }
`

export const UPDATE_LOYALTY_PROGRAM: TypedDocumentNode<
  { updateLoyaltyProgram: LoyaltyProgram },
  { enabled: boolean; spendPerPoint: number }
> = gql`
  mutation UpdateLoyaltyProgram($enabled: Boolean!, $spendPerPoint: Int!) {
    updateLoyaltyProgram(enabled: $enabled, spendPerPoint: $spendPerPoint) {
      ${PROGRAM_FIELDS}
    }
  }
`

export const SAVE_LOYALTY_REWARD: TypedDocumentNode<
  { saveLoyaltyReward: LoyaltyProgram },
  { input: LoyaltyRewardInput }
> = gql`
  mutation SaveLoyaltyReward($input: LoyaltyRewardInput!) {
    saveLoyaltyReward(input: $input) { ${PROGRAM_FIELDS} }
  }
`

export const REMOVE_LOYALTY_REWARD: TypedDocumentNode<
  { removeLoyaltyReward: LoyaltyProgram },
  { id: string }
> = gql`
  mutation RemoveLoyaltyReward($id: ID!) {
    removeLoyaltyReward(id: $id) { ${PROGRAM_FIELDS} }
  }
`

/** Apart from the name lookup, so that one works without points. */
export const TILL_MEMBER: TypedDocumentNode<
  {
    customerLookup?: Array<{ id: string; phone: string; points: number | null }>
  },
  { search: string }
> = gql`
  query TillMember($search: String!) {
    customerLookup(search: $search) {
      id
      phone
      points
    }
  }
`

export const CUSTOMER_POINTS: TypedDocumentNode<
  { customerPoints: CustomerPoints | null },
  { customerId: string }
> = gql`
  query CustomerPoints($customerId: ID!) {
    customerPoints(customerId: $customerId) {
      joinedAt
      points
      entries {
        id
        kind
        points
        rewardName
        ticketNumber
        createdAt
      }
    }
  }
`
