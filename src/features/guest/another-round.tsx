import { useRef, useState } from "react"
import {
  ArrowCounterClockwiseIcon,
  CaretRightIcon,
} from "@phosphor-icons/react"

import type { NewCartLine } from "@/features/guest/cart"
import { roundSummary } from "@/features/guest/round"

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
  const [checking, setChecking] = useState(false)
  // Set at once, so a quick double tap can't add the round twice.
  const busy = useRef(false)
  if (lines.length === 0) return null
  return (
    <section
      aria-label="Another round"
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
          <span className="block font-semibold">Another round?</span>
          <span className="line-clamp-2 block text-sm text-neutral-500">
            {roundSummary(lines)}
          </span>
        </span>
        <CaretRightIcon
          weight="bold"
          className="size-4 shrink-0 text-neutral-400"
        />
      </button>
      {missing.length > 0 ? (
        <p className="border-t border-neutral-100 px-4 py-2.5 text-sm text-neutral-700">
          Not available now: {missing.join(", ")}
        </p>
      ) : null}
    </section>
  )
}
