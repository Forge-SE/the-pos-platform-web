import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

/** What one restaurant holds about this guest. */
export interface GuestRecord {
  slug: string
  restaurantName: string
  name: string | null
  phone: string | null
  visits: number
  lastVisitAt: string | null
  totalSpent: number
  ratings: number
  /** Null when they don't collect points there. */
  points?: number | null
  /** MM-DD, when staff wrote one down. */
  birthday: string | null
  orderTexts: boolean
  offers: boolean
}

const FIELDS = `
  slug
  restaurantName
  name
  phone
  visits
  lastVisitAt
  totalSpent
  ratings
  points
  birthday
  orderTexts
  offers
`

export const MY_RECORDS: TypedDocumentNode<{
  myRestaurantRecords: GuestRecord[]
}> = gql`
  query MyRestaurantRecords {
    myRestaurantRecords { ${FIELDS} }
  }
`

export const DELETE_MY_RECORD: TypedDocumentNode<
  { deleteMyRestaurantRecord: GuestRecord[] },
  { slug: string }
> = gql`
  mutation DeleteMyRestaurantRecord($slug: String!) {
    deleteMyRestaurantRecord(slug: $slug) { ${FIELDS} }
  }
`
