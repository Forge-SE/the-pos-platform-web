import { useState } from "react"
import { useQuery } from "@apollo/client/react"
import { XIcon } from "@phosphor-icons/react"

import { MotionValue } from "@/components/motion/motion-value"
import { useGuestLanguage } from "@/features/guest/guest-language"
import { GuestButton } from "@/features/guest/guest-sheet"
import { formatMoney } from "@/features/guest/money"
import { MY_TABLE_BILL } from "@/features/guest/operations"
import type { GuestBill } from "@/features/guest/operations"
import { equalShare, payable } from "@/features/guest/share-picker"
import { useTableLive } from "@/features/guest/use-table-live"
import { cn } from "@/lib/utils"

/**
 * How many ways the table is splitting, when someone else started it and this
 * guest has not paid anything yet. Null when there is nothing to join.
 */
export function splitToJoin(bill: GuestBill | undefined) {
  return bill &&
    payable(bill) > 0 &&
    bill.splitPeople !== null &&
    bill.splitPaid > 0 &&
    !bill.payers.some((payer) => payer.mine)
    ? bill.splitPeople
    : null
}

/** Asks a guest to pay their share of a split someone else started. */
export function SplitInvite({
  bill,
  people,
  currency,
  onJoin,
  onDismiss,
  className,
}: {
  bill: GuestBill
  people: number
  currency: string
  onJoin: () => void
  onDismiss?: () => void
  className?: string
}) {
  const { t } = useGuestLanguage()
  // With one payer so far, the split is certainly theirs.
  const starter = bill.payers.length === 1 ? bill.payers[0].name : null
  return (
    <section
      aria-label={t("Split the bill")}
      className={cn(
        "motion-enter flex flex-wrap items-start gap-3 rounded-3xl p-4",
        className
      )}
    >
      <span role="status" className="min-w-0 flex-1">
        <span className="block font-semibold">
          {starter
            ? t("{name} is splitting the bill {people} ways", {
                name: starter,
                people,
              })
            : t("Your table is splitting the bill {people} ways", { people })}
        </span>
        <span className="block text-sm text-neutral-600">
          {t("Your share is")}{" "}
          <MotionValue
            value={formatMoney(equalShare(bill, people), currency)}
          />
        </span>
      </span>
      {onDismiss ? (
        <button
          type="button"
          aria-label={t("Not now")}
          onClick={onDismiss}
          className="-mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-full text-neutral-600"
        >
          <XIcon weight="bold" className="size-4" />
        </button>
      ) : null}
      <GuestButton className="h-11 w-full" onClick={onJoin}>
        {t("Pay my share")}
      </GuestButton>
    </section>
  )
}

/** The same invite over the menu, for guests who don't have the bill open. */
export function MenuSplitInvite({
  slug,
  token,
  currency,
  onJoin,
}: {
  slug: string
  token: string
  currency: string
  onJoin: () => void
}) {
  const [dismissed, setDismissed] = useState(false)
  const { data, refetch } = useQuery(MY_TABLE_BILL, {
    variables: { slug, token },
    fetchPolicy: "cache-and-network",
  })
  useTableLive({
    slug,
    token,
    active: true,
    onChange: () => void refetch().catch(() => undefined),
  })
  const bill = data?.myTableBill
  const people = splitToJoin(bill)
  if (!bill || people === null || dismissed) return null
  return (
    <SplitInvite
      bill={bill}
      people={people}
      currency={currency}
      onJoin={onJoin}
      onDismiss={() => setDismissed(true)}
      className="pointer-events-auto mb-3 bg-white shadow-xl ring-1 ring-black/5"
    />
  )
}
