import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { POLL_INTERVAL } from "@/lib/polling"
import { AnalyticsCard, Bar } from "./analytics-card"
import { formatMoney } from "./model"

interface StaffUpsells {
  staffId: string
  name: string
  orderCount: number
  upsellOrderCount: number
  revenue: number
}

export const STAFF_UPSELLS: TypedDocumentNode<
  { staffUpsells: StaffUpsells[] },
  { from: string; to: string }
> = gql`
  query StaffUpsells($from: String!, $to: String!) {
    staffUpsells(from: $from, to: $to) {
      staffId
      name
      orderCount
      upsellOrderCount
      revenue
    }
  }
`

export function StaffUpsellsCard({ from, to }: { from: string; to: string }) {
  const { data, previousData, error, refetch } = useQuery(STAFF_UPSELLS, {
    variables: { from, to },
    pollInterval: POLL_INTERVAL.STATUS,
  })
  const staff = (data ?? previousData)?.staffUpsells
  const most = Math.max(0, ...(staff ?? []).map((person) => person.revenue))
  return (
    <AnalyticsCard
      title="Upsells by staff"
      description="What each person added from the till's suggestions, on paid orders."
    >
      {error && !staff ? (
        <ErrorState title="Could not load upsells" onRetry={refetch} />
      ) : !staff ? (
        <LoadingState label="upsells" />
      ) : most === 0 ? (
        <EmptyState
          title="No upsells yet"
          description="Set what goes together in Settings, under Restaurant, and the till suggests it to staff."
        />
      ) : (
        <ul className="space-y-4">
          {staff.map((person) => (
            <li key={person.staffId}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">
                  {person.name}
                </span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(person.revenue)}
                </span>
              </div>
              <Bar value={person.revenue} max={most} />
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                {person.upsellOrderCount} of {person.orderCount}{" "}
                {person.orderCount === 1 ? "order" : "orders"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </AnalyticsCard>
  )
}
