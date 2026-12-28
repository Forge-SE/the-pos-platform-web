import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

export interface Profile {
  customerId: string
  phoneConfirmed: boolean
  visits: number
  lastVisitAt: string | null
  totalSpent: number
  averageSpent: number
  favourites: Array<{ name: string; times: number }>
  allergies: string[]
  dietaryPreferences: string[]
  allergyNotes: string | null
  /** MM-DD. */
  birthday: string | null
  /** The guest gave it themselves, so staff can't change it. */
  birthdayFromGuest: boolean
  unconfirmedOrders: number
}

const FIELDS = `
  customerId
  phoneConfirmed
  visits
  lastVisitAt
  totalSpent
  averageSpent
  favourites {
    name
    times
  }
  allergies
  dietaryPreferences
  allergyNotes
  birthday
  birthdayFromGuest
  unconfirmedOrders
`

export const CUSTOMER_PROFILE: TypedDocumentNode<
  { customerProfile: Profile },
  { customerId: string }
> = gql`
  query CustomerProfile($customerId: ID!) {
    customerProfile(customerId: $customerId) {
      ${FIELDS}
    }
  }
`

export const SET_CUSTOMER_BIRTHDAY: TypedDocumentNode<
  { setCustomerBirthday: Profile },
  { customerId: string; birthday: string | null }
> = gql`
  mutation SetCustomerBirthday($customerId: ID!, $birthday: String) {
    setCustomerBirthday(customerId: $customerId, birthday: $birthday) {
      ${FIELDS}
    }
  }
`
