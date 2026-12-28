import { useEffect, useRef, useState } from "react"
import {
  ArrowCounterClockwiseIcon,
  CaretRightIcon,
  XIcon,
} from "@phosphor-icons/react"

import { useGuestLanguage } from "@/features/guest/guest-language"
import type { NewCartLine } from "@/features/guest/cart"
import { GuestButton } from "@/features/guest/guest-sheet"
import { roundSummary } from "@/features/guest/round"
import {
  dismissRound,
  isRoundDismissed,
} from "@/features/guest/use-guest-session"

/** Puts the last round in the cart, which is where the guest reviews and orders it. */
export function AnotherRound({
  lines,
  missing,
  onReview,
}: {
  lines: NewCartLine[]
  missing: string[]
  onReview: () => Promise<void>
}) {
  const { t, menuText } = useGuestLanguage()
  const [checking, setChecking] = useState(false)
  // Set at once, so a quick double tap can't add the round twice.
  const busy = useRef(false)
  if (lines.length === 0) return null
  return (
    <section
      aria-label={t("Another round")}
      className="mt-4 rounded-2xl border border-neutral-200"
    >
      <button
        type="button"
        disabled={checking}
        onClick={() => {
          if (busy.current) return
          busy.current = true
          setChecking(true)
          void onReview().finally(() => {
            busy.current = false
            setChecking(false)
          })
        }}
        className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition active:scale-[0.99] disabled:opacity-60"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-guest-accent text-guest-on-accent">
          <ArrowCounterClockwiseIcon weight="bold" className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t("Another round?")}</span>
          <span className="line-clamp-2 block text-sm text-neutral-500">
            {roundSummary(lines, menuText)}
          </span>
        </span>
        <CaretRightIcon
          weight="bold"
          className="size-4 shrink-0 text-neutral-400"
        />
      </button>
      {missing.length > 0 ? (
        <p className="border-t border-neutral-100 px-4 py-2.5 text-sm text-neutral-700">
          {t("Not available now: {items}", {
            items: missing.map(menuText).join(", "),
          })}
        </p>
      ) : null}
    </section>
  )
}

/**
 * Asks over the menu, a while after the last order. `onCheck` reads the round
 * again first, so a closed visit or a newer order isn't brought up.
 */
export function RoundReminder({
  orderId,
  due,
  now,
  lines,
  missing,
  onCheck,
  onReview,
}: {
  orderId: string
  due: boolean
  now: number
  lines: NewCartLine[]
  missing: string[]
  /** The order the guest would repeat now; null when there is none. */
  onCheck: () => Promise<string | null>
  onReview: () => Promise<void>
}) {
  const { t, menuText } = useGuestLanguage()
  const [checked, setChecked] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const checking = useRef(false)
  const wanted =
    due &&
    lines.length > 0 &&
    dismissed !== orderId &&
    !isRoundDismissed(orderId)

  // `now` moves on every few seconds, which retries a check that failed.
  useEffect(() => {
    if (!wanted || checked === orderId || checking.current) return
    checking.current = true
    onCheck()
      .then(setChecked)
      .catch(() => undefined)
      .finally(() => {
        checking.current = false
      })
  }, [wanted, checked, orderId, now, onCheck])

  if (!wanted || checked !== orderId) return null
  return (
    <section
      aria-label={t("Another round reminder")}
      className="motion-enter pointer-events-auto mb-3 flex flex-wrap items-start gap-3 rounded-3xl bg-white p-4 shadow-xl ring-1 ring-black/5"
    >
      <span role="status" className="min-w-0 flex-1">
        <span className="block font-semibold">
          {t("Ready for another round?")}
        </span>
        <span className="line-clamp-2 text-sm text-neutral-600">
          {roundSummary(lines, menuText)}
        </span>
        {missing.length > 0 ? (
          <span className="block text-sm text-neutral-600">
            {t("Not available now: {items}", {
              items: missing.map(menuText).join(", "),
            })}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        aria-label={t("Not now")}
        onClick={() => {
          dismissRound(orderId)
          setDismissed(orderId)
        }}
        className="-mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-full text-neutral-600"
      >
        <XIcon weight="bold" className="size-4" />
      </button>
      <GuestButton
        className="h-11 w-full"
        disabled={opening}
        onClick={() => {
          setOpening(true)
          void onReview().finally(() => setOpening(false))
        }}
      >
        {t("Review and order")}
      </GuestButton>
    </section>
  )
}
