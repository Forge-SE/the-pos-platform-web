import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useGuestLanguage } from "@/features/guest/guest-language"
import {
  GuestButton,
  GuestError,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { formatMoney } from "@/features/guest/money"
import {
  CANCEL_ROOM_CHARGE,
  MY_ROOM_CHARGES,
  START_WALK_IN_CHECKOUT,
} from "@/features/guest/operations"
import type { GuestRoomCharge } from "@/features/guest/operations"
import { useTableLive } from "@/features/guest/use-table-live"
import { createRetryKey } from "@/lib/retry-key"

const POLL_MS = 10_000

/** Room charges still waiting for staff, or that need paying another way. */
export function useRoomCharges({
  slug,
  token,
  active,
  onAnswered,
}: {
  slug: string
  token: string | undefined
  active: boolean
  /** One is no longer waiting: if staff accepted it, it is an order now. */
  onAnswered: () => void
}) {
  const { data, refetch, startPolling, stopPolling } = useQuery(
    MY_ROOM_CHARGES,
    { variables: { slug }, skip: !active, fetchPolicy: "network-only" }
  )
  const charges = data?.myRoomCharges ?? []
  const waiting = charges.filter(
    (charge) => charge.status === "PENDING_STAFF"
  ).length
  useEffect(() => {
    if (waiting === 0) return
    startPolling(POLL_MS)
    return stopPolling
  }, [waiting, startPolling, stopPolling])
  useTableLive({
    slug,
    token,
    active: active && waiting > 0,
    onChange: () => void refetch().catch(() => undefined),
  })
  const before = useRef(0)
  useEffect(() => {
    if (waiting < before.current) onAnswered()
    before.current = waiting
  }, [waiting, onAnswered])
  return { charges, refetch }
}

/** On the menu: what is happening with an order the guest put on their room. */
export function RoomCharges({
  charges,
  slug,
  token,
  currency,
  onChanged,
}: {
  charges: GuestRoomCharge[]
  slug: string
  token: string
  currency: string
  onChanged: () => Promise<unknown>
}) {
  return charges.map((charge) => (
    <RoomChargeCard
      key={charge.id}
      charge={charge}
      slug={slug}
      token={token}
      currency={currency}
      onChanged={onChanged}
    />
  ))
}

function RoomChargeCard({
  charge,
  slug,
  token,
  currency,
  onChanged,
}: {
  charge: GuestRoomCharge
  slug: string
  token: string
  currency: string
  onChanged: () => Promise<unknown>
}) {
  const { t, menuText } = useGuestLanguage()
  const [cancel, cancelling] = useMutation(CANCEL_ROOM_CHARGE)
  const [checkout, starting] = useMutation(START_WALK_IN_CHECKOUT)
  const [error, setError] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const retryKey = useRef(createRetryKey())
  const waiting = charge.status === "PENDING_STAFF"
  const busy = cancelling.loading || starting.loading || leaving

  const remove = async () => {
    setError(null)
    try {
      await cancel({ variables: { id: charge.id } })
    } catch (failure) {
      setError(errorMessage(failure))
    }
    // Also after a refusal: staff may have just accepted it.
    await onChanged().catch(() => undefined)
  }

  const payNow = async () => {
    setError(null)
    const input = {
      slug,
      token,
      items: charge.items.map(
        ({ menuItemId, quantity, modifierOptionIds, notes }) => ({
          menuItemId,
          quantity,
          modifierOptionIds,
          notes,
        })
      ),
      notes: charge.notes,
    }
    try {
      const { data } = await checkout({
        variables: {
          input: { ...input, idempotencyKey: retryKey.current.keyFor(input) },
        },
      })
      const url = data?.startWalkInCheckout.authorizationUrl
      if (!url) throw new Error("Payment could not be started. Try again.")
      retryKey.current.reset()
      setLeaving(true)
      window.location.assign(url)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <section
      aria-label={t("Room charge")}
      className="mt-4 rounded-2xl border border-neutral-200 p-4 shadow-sm"
    >
      <div role="status">
        <h2 className="font-heading text-xl leading-tight font-bold">
          {waiting
            ? t("Checking your room charge")
            : charge.status === "REFUSED"
              ? t("Room charge not accepted")
              : t("Nobody answered in time")}
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          {waiting
            ? t(
                "Staff are checking your name and room {room}. The kitchen starts once they accept.",
                { room: charge.roomNumber }
              )
            : t(
                "Your order hasn't been sent to the kitchen, and nothing was charged. You can still pay by card or mobile money."
              )}
        </p>
        {charge.refusalReason ? (
          <p className="mt-1 text-sm text-neutral-600">
            {t("Staff said: “{reason}”", { reason: charge.refusalReason })}
          </p>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-neutral-500">
        {charge.items
          .map((item) => `${item.quantity}× ${menuText(item.name)}`)
          .join(", ")}{" "}
        · {formatMoney(charge.total, currency)}
      </p>
      <GuestError message={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        {waiting ? null : (
          <GuestButton
            className="flex-1"
            disabled={busy}
            onClick={() => void payNow()}
          >
            {starting.loading || leaving
              ? t("Opening payment…")
              : t("Pay {amount}", {
                  amount: formatMoney(charge.total, currency),
                })}
          </GuestButton>
        )}
        <GuestButton
          variant="secondary"
          disabled={busy}
          onClick={() => void remove()}
        >
          {waiting ? t("Cancel this order") : t("Remove")}
        </GuestButton>
      </div>
    </section>
  )
}
