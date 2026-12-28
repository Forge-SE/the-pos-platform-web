import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

/** A restaurant allowed to text this guest offers. */
export interface GuestOffers {
  slug: string
  restaurantName: string
  since: string
}

export const MY_OFFERS: TypedDocumentNode<{ myOffers: GuestOffers[] }> = gql`
  query MyOffers {
    myOffers {
      slug
      restaurantName
      since
    }
  }
`

export const STOP_MY_OFFERS: TypedDocumentNode<
  { stopMyOffers: GuestOffers[] },
  { slug: string }
> = gql`
  mutation StopMyOffers($slug: String!) {
    stopMyOffers(slug: $slug) {
      slug
      restaurantName
      since
    }
  }
`

export const OFFERS_TO_STOP: TypedDocumentNode<
  { offersToStop: string | null },
  { token: string }
> = gql`
  query OffersToStop($token: String!) {
    offersToStop(token: $token)
  }
`

export const STOP_OFFERS: TypedDocumentNode<
  { stopOffers: boolean },
  { token: string }
> = gql`
  mutation StopOffers($token: String!) {
    stopOffers(token: $token)
  }
`
