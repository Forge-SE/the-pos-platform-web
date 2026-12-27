import { gql } from "@apollo/client"
import { useQuery } from "@apollo/client/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import {
  RATING_FIELDS,
  RatingList,
  Stars,
  ratingTagLabels,
} from "@/features/ratings/ratings"
import type { GuestRating } from "@/features/ratings/ratings"
import { POLL_INTERVAL } from "@/lib/polling"
import { AnalyticsCard, Bar } from "./analytics-card"

interface Summary {
  count: number
  average: number | null
  stars: { stars: number; count: number }[]
  tags: { tag: string; count: number; average: number }[]
  recent: GuestRating[]
  reviewsOpened: number
}

const GUEST_RATINGS = gql`
  query GuestRatings($from: String!, $to: String!) {
    guestRatings(from: $from, to: $to) {
      count
      average
      stars { stars count }
      tags { tag count average }
      recent { ${RATING_FIELDS} }
      reviewsOpened
    }
  }
`

export function GuestRatingsCard({ from, to }: { from: string; to: string }) {
  const { data, error, refetch } = useQuery<{ guestRatings: Summary }>(
    GUEST_RATINGS,
    { variables: { from, to }, pollInterval: POLL_INTERVAL.STATUS }
  )
  const ratings = data?.guestRatings
  return (
    <AnalyticsCard
      title="Guest ratings"
      description="What guests said after paying by phone. Only managers and owners see these."
    >
      {error && !ratings ? (
        <ErrorState title="Could not load ratings" onRetry={refetch} />
      ) : !ratings ? (
        <LoadingState label="ratings" />
      ) : ratings.average === null ? (
        <EmptyState
          title="No ratings yet"
          description="Guests are asked for a rating after they pay by phone."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <div className="flex items-center gap-3">
              <p className="text-4xl font-semibold tracking-[-0.04em] tabular-nums">
                {ratings.average.toFixed(1)}
              </p>
              <div>
                <Stars value={Math.round(ratings.average)} />
                <p className="text-xs text-muted-foreground">
                  {ratings.count} {ratings.count === 1 ? "rating" : "ratings"}
                </p>
              </div>
            </div>
            {ratings.reviewsOpened > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                <strong className="font-semibold text-foreground tabular-nums">
                  {ratings.reviewsOpened}
                </strong>{" "}
                {ratings.reviewsOpened === 1 ? "guest" : "guests"} went on to
                your Google review page.
              </p>
            )}
            <ul className="mt-4 space-y-1.5" aria-label="Ratings by stars">
              {ratings.stars.map((row) => (
                <li key={row.stars} className="flex items-center gap-3 text-xs">
                  <span className="w-12 shrink-0 text-muted-foreground">
                    {row.stars} {row.stars === 1 ? "star" : "stars"}
                  </span>
                  <div className="flex-1 [&>div]:mt-0 [&>div>div]:bg-amber-500">
                    <Bar thick value={row.count} max={ratings.count} />
                  </div>
                  <span className="w-6 text-right font-semibold tabular-nums">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
            {ratings.tags.length > 0 && (
              <dl className="mt-5 divide-y divide-border/60">
                {ratings.tags.map((row) => (
                  <div
                    key={row.tag}
                    className="flex items-center justify-between gap-3 py-2 text-sm"
                  >
                    <dt className="font-medium">{ratingTagLabels[row.tag]}</dt>
                    <dd className="text-muted-foreground tabular-nums">
                      {row.average.toFixed(1)} average · mentioned {row.count}{" "}
                      {row.count === 1 ? "time" : "times"}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold">Latest</h3>
            <div className="mt-1 lg:max-h-96 lg:overflow-y-auto">
              <RatingList ratings={ratings.recent} />
            </div>
          </div>
        </div>
      )}
    </AnalyticsCard>
  )
}
