import { ClockIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { useGuestLanguage } from "@/features/guest/guest-language"
import type { GuestWait } from "@/features/guest/operations"

/** "Drinks about 5 min · Food about 25 min", before the guest orders. */
export function WaitLine({
  waits,
  className,
}: {
  waits: GuestWait[]
  className?: string
}) {
  const { t, menuText } = useGuestLanguage()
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
              ? t("{name} about {minutes} min", {
                  name: menuText(name),
                  minutes,
                })
              : t("Orders take about {minutes} min", { minutes })
          )
          .join(" · ")}
      </span>
    </p>
  )
}
