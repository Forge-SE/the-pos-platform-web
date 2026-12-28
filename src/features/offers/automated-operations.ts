import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import type { TextResults } from "@/features/offers/operations"

export type Journey = "WELCOME" | "BIRTHDAY" | "MISS_YOU"

export interface AutomatedMessage {
  journey: Journey
  enabled: boolean
  message: string
  voucherId: string | null
  voucherWorks: boolean
  /** Only for "we miss you". */
  days: number | null
  priceWentUp: boolean
  results: TextResults
}

export interface AutomatedInput {
  journey: Journey
  enabled: boolean
  message: string
  voucherId: string | null
  days: number | null
  pricePerText?: number | null
}

export interface AutomatedEstimate {
  example: string
  partsEach: number
  costEach: number | null
  monthlyGuests: number
}

export const AUTOMATED_MESSAGES: TypedDocumentNode<
  { automatedMessages: AutomatedMessage[] },
  { visitDays: number }
> = gql`
  query AutomatedMessages($visitDays: Int!) {
    automatedMessages(visitDays: $visitDays) {
      journey
      enabled
      message
      voucherId
      voucherWorks
      days
      priceWentUp
      results {
        sent
        waiting
        notSent
        parts
        cost
        visited
      }
    }
  }
`

export const AUTOMATED_ESTIMATE: TypedDocumentNode<
  { automatedMessageEstimate: AutomatedEstimate },
  { input: AutomatedInput }
> = gql`
  query AutomatedMessageEstimate($input: AutomatedMessageInput!) {
    automatedMessageEstimate(input: $input) {
      example
      partsEach
      costEach
      monthlyGuests
    }
  }
`

export const SAVE_AUTOMATED_MESSAGE: TypedDocumentNode<
  { saveAutomatedMessage: { journey: Journey } },
  { input: AutomatedInput }
> = gql`
  mutation SaveAutomatedMessage($input: AutomatedMessageInput!) {
    saveAutomatedMessage(input: $input) {
      journey
    }
  }
`
