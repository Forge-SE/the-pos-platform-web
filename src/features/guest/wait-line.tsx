import { ClockIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import type { GuestWait } from "@/features/guest/operations"

/** "Drinks about 5 min · Food about 25 min", before the guest orders. */
export function WaitLine({
  waits,
  className,
}: {
  waits: GuestWait[]
  className?: string
}) {
  if (waits.length === 0) return null
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-sm text-neutral-600",
        className
      )}
    >
      <ClockIcon aria-hidden weight="bold" className="mt-0.5 size-4 shrink-0" />
      <span>
        {waits
          .map(({ name, minutes }) =>
            name
              ? `${name} about ${minutes} min`
              : `Orders take about ${minutes} min`
          )
          .join(" · ")}
      </span>
    </p>
  )
}
