import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { playStationChime } from "@/features/orders/station-chime"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import { POLL_INTERVAL } from "@/lib/polling"
import { formatPesewas } from "./labels"
import {
  ACCEPT_ROOM_CHARGE,
  REFUSE_ROOM_CHARGE,
  ROOM_CHARGES,
} from "./operations"
import type { RoomCharge } from "./operations"
import { minutesSince } from "./table-cards"

/** The guest reads the one staff choose, so these stay in English for them. */
const REASONS = [
  "Name and room don’t match",
  "This room can’t take charges",
  "Sold out",
  "Please call reception",
]

/** Room charges to check. The kitchen starts on one only once it is accepted. */
export function RoomCharges({
  changes,
  now,
}: {
  changes: number
  now: number
}) {
  const { t } = useLanguage()
  const { data, refetch } = useQuery(ROOM_CHARGES, {
    pollInterval: POLL_INTERVAL.WATCHED,
    skip: !hasPermission(getAccessTokenProfile(), "PAYMENTS_RECORD"),
  })
  useEffect(() => {
    if (changes > 0) refetch().catch(() => undefined)
  }, [changes, refetch])
  const charges = data?.roomCharges
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!charges) return
    const known = seen.current
    if (known && charges.some((charge) => !known.has(charge.id)))
      playStationChime()
    seen.current = new Set(charges.map((charge) => charge.id))
  }, [charges])
  if (!charges?.length) return null
  return (
    <section
      aria-labelledby="room-charges-heading"
      className="content-region mt-4 rounded-md p-4"
    >
      <h2 id="room-charges-heading" className="text-base font-semibold">
        {t("Room charges to check")}
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {t(
          "Check the name and room with the hotel. The kitchen starts once you accept."
        )}
      </p>
      <ul className="mt-3 grid gap-2 lg:grid-cols-2">
        {charges.map((charge) => (
          <RoomChargeCard
            key={charge.id}
            charge={charge}
            now={now}
            onDone={refetch}
          />
        ))}
      </ul>
    </section>
  )
}

function RoomChargeCard({
  charge,
  now,
  onDone,
}: {
  charge: RoomCharge
  now: number
  onDone: () => Promise<unknown>
}) {
  const { t } = useLanguage()
  const [refusing, setRefusing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [accept] = useMutation(ACCEPT_ROOM_CHARGE)
  const [refuse] = useMutation(REFUSE_ROOM_CHARGE)

  async function answer(action: () => Promise<unknown>) {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      toast({
        title: mutationMessage(error, t("Could not answer this room charge.")),
        status: "error",
      })
    }
    // Also after a failure: someone else may have answered it already.
    await onDone().catch(() => undefined)
    setBusy(false)
  }

  return (
    <li className="rounded-md border border-border/70 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 text-sm">
          <dt className="text-muted-foreground">{t("Guest")}</dt>
          <dd className="ph-mask font-semibold">{charge.guestName}</dd>
          <dt className="text-muted-foreground">{t("Room")}</dt>
          <dd className="font-semibold">{charge.roomNumber}</dd>
          <dt className="text-muted-foreground">{t("Scanned at")}</dt>
          <dd>{charge.pointLabel}</dd>
        </dl>
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums">
            {formatPesewas(charge.total)}
          </p>
          <p className="text-xs text-muted-foreground">
            {minutesSince(charge.createdAt, now)}
          </p>
        </div>
      </div>
      <ul className="mt-2 space-y-1 text-sm">
        {charge.items.map((item, index) => (
          <li key={index}>
            <span className="font-semibold tabular-nums">{item.quantity}×</span>{" "}
            {item.name}
            {item.options.length > 0 && (
              <span className="block pl-6 text-xs text-muted-foreground">
                {item.options.join(", ")}
              </span>
            )}
            {item.notes && (
              <span className="block pl-6 text-xs font-medium text-destructive">
                {t("Note")}: {item.notes}
              </span>
            )}
          </li>
        ))}
      </ul>
      {charge.notes && (
        <p className="ph-mask mt-2 rounded-lg bg-warning px-3 py-2 text-xs text-warning-foreground">
          {charge.notes}
        </p>
      )}
      {refusing ? (
        <div className="mt-3">
          <p className="text-xs font-medium">
            {t("Why refuse it? The guest sees this and can pay another way.")}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {REASONS.map((reason) => (
              <Button
                key={reason}
                variant="outline"
                className="h-11"
                disabled={busy}
                onClick={() =>
                  void answer(() =>
                    refuse({ variables: { id: charge.id, reason } })
                  )
                }
              >
                {t(reason)}
              </Button>
            ))}
            <Button
              variant="ghost"
              className="h-11"
              onClick={() => setRefusing(false)}
            >
              {t("Back")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <Button
            variant="outline"
            className="h-11 flex-1"
            disabled={busy}
            onClick={() => setRefusing(true)}
          >
            {t("Refuse")}
          </Button>
          <Button
            className="h-11 flex-1"
            disabled={busy}
            onClick={() =>
              void answer(() => accept({ variables: { id: charge.id } }))
            }
          >
            {t("Accept")}
          </Button>
        </div>
      )}
    </li>
  )
}
