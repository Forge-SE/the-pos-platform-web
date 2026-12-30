import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

/** The longest message the API takes, before the name and stop link are added. */
export const MAX_OFFER_TEXT = 300

/** Which guests a group holds. Null means the rule isn't used. */
export interface GroupRules {
  minVisits?: number | null
  maxVisits?: number | null
  /** In pesewas. */
  minSpent?: number | null
  visitedWithinDays?: number | null
  notVisitedForDays?: number | null
  menuItemIds?: string[] | null
  diets?: string[] | null
  birthdayThisMonth?: boolean | null
}

export interface GuestGroup {
  id: string
  name: string
  readyMade: boolean
  rules: GroupRules
  guests: number
}

export interface OfferTexts {
  blocked: "NO_PRICE" | "NOT_SET_UP" | null
  pricePerText: number | null
  textsThisMonth: number
  costThisMonth: number
  from: number
  to: number
}

export interface TextResults {
  sent: number
  waiting: number
  notSent: number
  parts: number
  cost: number
  visited: number
}

export interface Campaign {
  id: string
  segmentName: string
  rules: GroupRules
  message: string
  voucherId: string | null
  voucherCode: string | null
  status: "DRAFT" | "SENT" | "CANCELLED"
  createdAt: string
  sentAt: string | null
  results: TextResults
}

export interface CampaignInput {
  segmentName: string
  rules: GroupRules
  message: string
  voucherId: string | null
}

export interface Estimate {
  guests: number
  parts: number
  pricePerText: number | null
  cost: number | null
  example: string
  partsEach: number
}

const RULES = `
  minVisits
  maxVisits
  minSpent
  visitedWithinDays
  notVisitedForDays
  menuItemIds
  diets
  birthdayThisMonth
`
const RESULTS = `sent waiting notSent parts cost visited`
const CAMPAIGN = `
  id
  segmentName
  rules { ${RULES} }
  message
  voucherId
  voucherCode
  status
  createdAt
  sentAt
`

export const OFFERS: TypedDocumentNode<
  {
    offerTexts: OfferTexts
    guestSegments: GuestGroup[]
    smsCampaigns: Campaign[]
  },
  { visitDays: number }
> = gql`
  query Offers($visitDays: Int!) {
    offerTexts {
      blocked
      pricePerText
      textsThisMonth
      costThisMonth
      from
      to
    }
    guestSegments {
      id
      name
      readyMade
      rules { ${RULES} }
      guests
    }
    smsCampaigns(visitDays: $visitDays) {
      ${CAMPAIGN}
      results { ${RESULTS} }
    }
  }
`

export const ESTIMATE: TypedDocumentNode<
  { smsCampaignEstimate: Estimate },
  { input: CampaignInput }
> = gql`
  query OfferEstimate($input: SmsCampaignInput!) {
    smsCampaignEstimate(input: $input) {
      guests
      parts
      pricePerText
      cost
      example
      partsEach
    }
  }
`

export const SAVE_CAMPAIGN: TypedDocumentNode<
  { saveSmsCampaign: { id: string } },
  { id: string | null; input: CampaignInput }
> = gql`
  mutation SaveSmsCampaign($id: ID, $input: SmsCampaignInput!) {
    saveSmsCampaign(id: $id, input: $input) {
      id
    }
  }
`

export const SEND_CAMPAIGN: TypedDocumentNode<
  { sendSmsCampaign: { id: string } },
  { id: string; maxCost: number }
> = gql`
  mutation SendSmsCampaign($id: ID!, $maxCost: Int!) {
    sendSmsCampaign(id: $id, maxCost: $maxCost) {
      id
    }
  }
`

export const CANCEL_CAMPAIGN: TypedDocumentNode<
  { cancelSmsCampaign: { id: string } },
  { id: string }
> = gql`
  mutation CancelSmsCampaign($id: ID!) {
    cancelSmsCampaign(id: $id) {
      id
    }
  }
`

export const SAVE_GROUP: TypedDocumentNode<
  { saveGuestSegment: { id: string } },
  { id: string | null; name: string; rules: GroupRules }
> = gql`
  mutation SaveGuestSegment(
    $id: ID
    $name: String!
    $rules: GuestSegmentRulesInput!
  ) {
    saveGuestSegment(id: $id, name: $name, rules: $rules) {
      id
    }
  }
`

export const DELETE_GROUP: TypedDocumentNode<
  { deleteGuestSegment: boolean },
  { id: string }
> = gql`
  mutation DeleteGuestSegment($id: ID!) {
    deleteGuestSegment(id: $id)
  }
`

export const GROUP_CHOICES: TypedDocumentNode<{
  menuItems: Array<{ id: string; name: string }>
  menuTagOptions: { dietaryTags: string[] }
}> = gql`
  query GroupChoices {
    menuItems(includeInactive: true) {
      id
      name
    }
    menuTagOptions {
      dietaryTags
    }
  }
`

/** Rules as the API takes them: without what Apollo adds, or rules not in use. */
export function sendableRules(rules: GroupRules): GroupRules {
  return Object.fromEntries(
    Object.entries(rules).filter(
      ([rule, value]) => rule !== "__typename" && value !== null
    )
  )
}
