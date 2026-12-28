import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useGuestLanguage } from "@/features/guest/guest-language"
import { GuestError, errorMessage } from "@/features/guest/guest-sheet"
import { MY_OFFERS, STOP_MY_OFFERS } from "@/features/guest/offers"

/** Restaurants that may text this guest offers, each with a way to stop them. */
export function MyOffers() {
  const { t } = useGuestLanguage()
  const { data } = useQuery(MY_OFFERS, { fetchPolicy: "network-only" })
  const [stop, { loading }] = useMutation(STOP_MY_OFFERS)
  const [error, setError] = useState<string | null>(null)
  const offers = data?.myOffers ?? []
  if (offers.length === 0) return null

  const stopFrom = async (slug: string) => {
    setError(null)
    try {
      await stop({
        variables: { slug },
        update: (cache, { data: left }) => {
          if (left)
            cache.writeQuery({
              query: MY_OFFERS,
              data: { myOffers: left.stopMyOffers },
            })
        },
      })
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{t("Offers by text")}</h3>
      <ul className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 px-4">
        {offers.map(({ slug, restaurantName }) => (
          <li
            key={slug}
            className="flex items-center justify-between gap-3 py-2 text-sm"
          >
            <span className="min-w-0 truncate">{restaurantName}</span>
            <button
              type="button"
              disabled={loading}
              aria-label={t("Stop offers from {restaurant}", {
                restaurant: restaurantName,
              })}
              onClick={() => void stopFrom(slug)}
              className="h-10 shrink-0 px-2 font-semibold underline underline-offset-2 disabled:opacity-50"
            >
              {t("Stop")}
            </button>
          </li>
        ))}
      </ul>
      <GuestError message={error} />
    </section>
  )
}
