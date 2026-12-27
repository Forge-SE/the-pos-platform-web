import { gql } from "@apollo/client"
import { useQuery } from "@apollo/client/react"
import { StarIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { cn } from "@/lib/utils"

export interface GuestRating {
  id: string
  place: string
  stars: number
  tags: string[]
  comment: string | null
  createdAt: string
}

export const RATING_FIELDS = "id place stars tags comment createdAt"

export const ratingTagLabels: Record<string, string> = {
  FOOD: "Food",
  DRINKS: "Drinks",
  SERVICE: "Service",
  WAIT_TIME: "Wait time",
}

export function Stars({ value }: { value: number }) {
  return (
    <span
      role="img"
      aria-label={`${value} out of 5 stars`}
      className="inline-flex gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon
          key={star}
          aria-hidden
          weight={star <= value ? "fill" : "regular"}
          className={cn(
            "size-4",
            star <= value ? "text-amber-500" : "text-muted-foreground/50"
          )}
        />
      ))}
    </span>
  )
}

export function RatingList({ ratings }: { ratings: GuestRating[] }) {
  const { t, locale } = useLanguage()
  return (
    <ul className="divide-y divide-border/60">
      {ratings.map((rating) => (
        <li key={rating.id} className="py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <Stars value={rating.stars} />
              <span className="font-medium">{rating.place}</span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {new Date(rating.createdAt).toLocaleString(locale, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          </div>
          {rating.tags.length > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              {rating.tags.map((tag) => t(ratingTagLabels[tag])).join(" · ")}
            </p>
          )}
          {rating.comment && (
            <p className="ph-mask mt-1 wrap-anywhere">{rating.comment}</p>
          )}
        </li>
      ))}
    </ul>
  )
}

const ORDER_RATINGS = gql`
  query OrderRatings($orderId: ID!) {
    orderRatings(orderId: $orderId) { ${RATING_FIELDS} }
  }
`

/** What the guests who paid for this order thought. Managers only. */
export function OrderRatings({ orderId }: { orderId: string }) {
  const { t } = useLanguage()
  const { data } = useQuery<{ orderRatings: GuestRating[] }>(ORDER_RATINGS, {
    variables: { orderId },
    fetchPolicy: "network-only",
  })
  if (!data?.orderRatings.length) return null
  return (
    <section className="mt-4 border-t border-border/70 pt-4">
      <h3 className="text-sm font-semibold">{t("Guest rating")}</h3>
      <RatingList ratings={data.orderRatings} />
    </section>
  )
}
