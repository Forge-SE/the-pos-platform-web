import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import {
  GuestButton,
  GuestError,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { MY_OFFERS } from "@/features/guest/offers"
import { DELETE_MY_RECORD, MY_RECORDS } from "@/features/guest/records"
import type { GuestRecord } from "@/features/guest/records"
import { formatPesewas } from "@/features/qr-ordering/labels"

function held(record: GuestRecord) {
  return [
    [record.name, record.phone].filter(Boolean).join(", "),
    `${record.visits} ${record.visits === 1 ? "visit" : "visits"}, ${formatPesewas(record.totalSpent)} spent`,
    record.lastVisitAt
      ? `Last visit ${new Date(record.lastVisitAt).toLocaleDateString("en-GH", { dateStyle: "medium" })}`
      : "",
    record.ratings
      ? `${record.ratings} ${record.ratings === 1 ? "rating" : "ratings"}`
      : "",
    record.orderTexts ? "May text you when an order is ready" : "",
    record.offers ? "May text you offers" : "",
  ].filter(Boolean)
}

/** What each restaurant holds about this guest, each with a way to delete it. */
export function MyRecords() {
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
      <h3 className="mb-1 text-sm font-semibold">What restaurants hold</h3>
      <p className="mb-2 text-xs text-neutral-500">
        Your orders there also carry the allergies and diet you had saved.
      </p>
      <ul className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 px-4">
        {records.map((record) => (
          <li key={record.slug} className="py-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="ph-mask min-w-0">
                <p className="font-medium">{record.restaurantName}</p>
                {held(record).map((line) => (
                  <p key={line} className="text-xs text-neutral-500">
                    {line}
                  </p>
                ))}
              </div>
              {asking === record.slug ? null : (
                <button
                  type="button"
                  aria-label={`Delete what ${record.restaurantName} holds`}
                  onClick={() => {
                    setError(null)
                    setAsking(record.slug)
                  }}
                  className="h-10 shrink-0 px-2 font-semibold underline underline-offset-2"
                >
                  Delete
                </button>
              )}
            </div>
            {asking === record.slug ? (
              <div className="mt-3 space-y-3 rounded-2xl bg-red-50 p-4 text-red-800">
                <p>
                  This removes your name, number, address, notes and allergies
                  from {record.restaurantName}, and these orders from your
                  history. It keeps the sales themselves for its accounts. This
                  can't be undone.
                </p>
                <GuestError message={error} />
                <div className="flex gap-2">
                  <GuestButton
                    variant="secondary"
                    className="flex-1"
                    onClick={() => setAsking(null)}
                  >
                    Keep it
                  </GuestButton>
                  <GuestButton
                    variant="danger"
                    className="flex-1 bg-red-600 text-white"
                    disabled={loading}
                    onClick={() => void deleteFrom(record.slug)}
                  >
                    {loading ? "Deleting…" : "Delete"}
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
