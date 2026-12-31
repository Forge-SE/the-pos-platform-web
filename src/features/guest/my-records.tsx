import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useGuestLanguage } from "@/features/guest/guest-language"
import type { GuestLanguage, Translate } from "@/features/guest/guest-language"
import {
  GuestButton,
  GuestError,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { MY_OFFERS } from "@/features/guest/offers"
import { DELETE_MY_RECORD, MY_RECORDS } from "@/features/guest/records"
import type { GuestRecord } from "@/features/guest/records"
import { formatPesewas } from "@/features/qr-ordering/labels"
import { birthdayLabel } from "@/lib/birthday"

function held(record: GuestRecord, t: Translate, language: GuestLanguage) {
  const amount = formatPesewas(record.totalSpent)
  return [
    [record.name, record.phone].filter(Boolean).join(", "),
    record.visits === 1
      ? t("1 visit, {amount} spent", { amount })
      : t("{count} visits, {amount} spent", { count: record.visits, amount }),
    record.lastVisitAt
      ? t("Last visit {date}", {
          date: new Date(record.lastVisitAt).toLocaleDateString(
            language === "en" ? "en-GH" : language,
            { dateStyle: "medium" }
          ),
        })
      : "",
    record.ratings
      ? record.ratings === 1
        ? t("1 rating")
        : t("{count} ratings", { count: record.ratings })
      : "",
    record.points == null ? "" : t("{count} points", { count: record.points }),
    record.birthday
      ? t("Birthday {date}", {
          date: birthdayLabel(
            record.birthday,
            language === "en" ? "en-GH" : language
          ),
        })
      : "",
    record.orderTexts ? t("May text you when an order is ready") : "",
    record.offers ? t("May text you offers") : "",
  ].filter(Boolean)
}

/** What each restaurant holds about this guest, each with a way to delete it. */
export function MyRecords() {
  const { language, t } = useGuestLanguage()
  const { data } = useQuery(MY_RECORDS, { fetchPolicy: "network-only" })
  const [remove, { loading }] = useMutation(DELETE_MY_RECORD)
  const [asking, setAsking] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const records = data?.myRestaurantRecords ?? []
  if (records.length === 0) return null

  const deleteFrom = async (slug: string) => {
    setError(null)
    try {
      await remove({
        variables: { slug },
        update: (cache, { data: left }) => {
          if (left)
            cache.writeQuery({
              query: MY_RECORDS,
              data: { myRestaurantRecords: left.deleteMyRestaurantRecord },
            })
          cache.updateQuery({ query: MY_OFFERS }, (offers) =>
            offers
              ? { myOffers: offers.myOffers.filter((o) => o.slug !== slug) }
              : offers
          )
        },
      })
      setAsking(null)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">
        {t("What restaurants hold")}
      </h3>
      <p className="mb-2 text-xs text-neutral-500">
        {t(
          "Your orders there also carry the allergies and diet you had saved."
        )}
      </p>
      <ul className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 px-4">
        {records.map((record) => (
          <li key={record.slug} className="py-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="ph-mask min-w-0">
                <p className="font-medium">{record.restaurantName}</p>
                {held(record, t, language).map((line) => (
                  <p key={line} className="text-xs text-neutral-500">
                    {line}
                  </p>
                ))}
              </div>
              {asking === record.slug ? null : (
                <button
                  type="button"
                  aria-label={t("Delete what {restaurant} holds", {
                    restaurant: record.restaurantName,
                  })}
                  onClick={() => {
                    setError(null)
                    setAsking(record.slug)
                  }}
                  className="h-10 shrink-0 px-2 font-semibold underline underline-offset-2"
                >
                  {t("Delete")}
                </button>
              )}
            </div>
            {asking === record.slug ? (
              <div className="mt-3 space-y-3 rounded-2xl bg-red-50 p-4 text-red-800">
                <p>
                  {t(
                    "This removes your name, number, address, notes and allergies from {restaurant}, and these orders from your history. It keeps the sales themselves for its accounts. This can't be undone.",
                    { restaurant: record.restaurantName }
                  )}
                </p>
                <GuestError message={error} />
                <div className="flex gap-2">
                  <GuestButton
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAsking(null)}
                  >
                    {t("Keep it")}
                  </GuestButton>
                  <GuestButton
                    variant="danger"
                    className="flex-1 bg-red-600 text-white"
                    disabled={loading}
                    onClick={() => void deleteFrom(record.slug)}
                  >
                    {loading ? t("Deleting…") : t("Delete")}
                  </GuestButton>
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
