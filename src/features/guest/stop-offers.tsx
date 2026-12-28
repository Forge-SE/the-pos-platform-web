import { useMutation, useQuery } from "@apollo/client/react"

import {
  GuestButton,
  GuestError,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { OFFERS_TO_STOP, STOP_OFFERS } from "@/features/guest/offers"

/**
 * Where the link in an offer leads. It asks first, because phones and message
 * apps open links by themselves to preview them.
 */
export function StopOffersScreen({ token }: { token: string }) {
  const { data, loading, error } = useQuery(OFFERS_TO_STOP, {
    variables: { token },
    fetchPolicy: "network-only",
  })
  const [stop, stopping] = useMutation(STOP_OFFERS)
  const restaurant = data?.offersToStop
  const stopped = stopping.data?.stopOffers || data?.offersToStop === null

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 bg-white px-6 text-center text-neutral-900">
      {stopped ? (
        <div role="status" className="space-y-2">
          <h1 className="font-heading text-2xl font-bold">Offers stopped</h1>
          <p className="text-neutral-600">
            You won't get any more offers
            {restaurant ? ` from ${restaurant}` : " from this restaurant"}. If
            you asked for a text when an order is ready, you'll still get it.
          </p>
        </div>
      ) : restaurant ? (
        <>
          <h1 className="font-heading text-2xl font-bold">
            Stop offers from {restaurant}?
          </h1>
          <GuestError
            message={stopping.error ? errorMessage(stopping.error) : null}
          />
          <GuestButton
            className="w-full"
            disabled={stopping.loading}
            onClick={() => {
              stop({ variables: { token } }).catch(() => undefined)
            }}
          >
            {stopping.loading ? "Stopping…" : "Stop offers"}
          </GuestButton>
        </>
      ) : loading ? (
        <p role="status" className="text-neutral-600">
          Loading…
        </p>
      ) : (
        <GuestError message={errorMessage(error)} />
      )}
    </main>
  )
}
