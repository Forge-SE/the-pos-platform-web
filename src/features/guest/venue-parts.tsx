import { MotionValue } from "@/components/motion/motion-value"
import { useGuestLanguage } from "@/features/guest/guest-language"
import { formatMoney } from "@/features/guest/money"
import { cn } from "@/lib/utils"

/** The cover photo with the logo on it. Shared with the preview in Settings. */
export function VenueCover({
  cover,
  logoUrl,
  name,
  compact,
}: {
  cover: string | null
  logoUrl: string | null
  name: string
  /** A shorter cover, so the menu starts higher up the screen. */
  compact: boolean
}) {
  return (
    <header
      className={cn(
        "relative overflow-hidden bg-zinc-900",
        compact ? "h-44" : "h-56"
      )}
    >
      {cover ? (
        <img
          src={cover}
          alt=""
          className="absolute inset-0 size-full scale-105 object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,#3f3f46,transparent_60%),radial-gradient(circle_at_80%_40%,#52525b,transparent_55%)]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/20" />
      <div
        className={cn(
          "absolute left-4 grid size-16 place-items-center overflow-hidden rounded-2xl bg-white shadow-lg",
          compact ? "bottom-10" : "top-[max(1rem,env(safe-area-inset-top))]"
        )}
      >
        {logoUrl ? (
          <img src={logoUrl} alt="" className="size-full object-cover" />
        ) : (
          <span className="font-brand text-2xl font-semibold">
            {name.charAt(0)}
          </span>
        )}
      </div>
    </header>
  )
}

/** Opens the guest's order: a full-width bar, or a small pill. */
export function OrderButton({
  count,
  total,
  currency,
  pill,
  onClick,
}: {
  count: number
  total: number
  currency: string
  pill: boolean
  onClick?: () => void
}) {
  const { t } = useGuestLanguage()
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "motion-enter pointer-events-auto flex items-center bg-guest-accent text-guest-on-accent shadow-xl transition active:scale-[0.98]",
        pill
          ? "mx-auto h-12 gap-2 rounded-full px-5"
          : "h-14 w-full gap-3 rounded-full px-5"
      )}
    >
      <span
        className={cn(
          "grid place-items-center bg-guest-on-accent text-sm font-bold text-guest-accent",
          pill ? "h-6 min-w-6 rounded-md px-1.5" : "size-7 rounded-full"
        )}
      >
        <MotionValue value={count} />
      </span>
      <span className={cn("font-semibold", !pill && "flex-1 text-left")}>
        {t("View order")}
      </span>
      {pill ? <span aria-hidden>·</span> : null}
      <span className="font-semibold">{formatMoney(total, currency)}</span>
    </button>
  )
}
