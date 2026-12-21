import { useLanguage } from "@/components/language-provider"
import { useUrlState } from "@/lib/url-state"

/** Whether to list stale orders; falls back to live once none are left. */
export function useShowStale(staleCount: number) {
  const [param, setParam] = useUrlState("orderAge")
  return {
    showStale: param === "stale" && staleCount > 0,
    setShowStale: (stale: boolean) => setParam(stale ? "stale" : null),
  }
}

/** Live / Stale switch. Hidden when there is nothing stale to look at. */
export function OrderAgeFilter({
  liveCount,
  staleCount,
  showStale,
  onChange,
  className = "",
}: {
  liveCount: number
  staleCount: number
  showStale: boolean
  onChange: (stale: boolean) => void
  className?: string
}) {
  const { t } = useLanguage()
  if (staleCount === 0) return null
  return (
    <div className={className}>
      <div
        role="group"
        aria-label={t("Order age")}
        className="inline-grid grid-cols-2 rounded-lg border border-border/70 bg-muted/50 p-1"
      >
        {[
          { stale: false, label: t("Live"), count: liveCount },
          { stale: true, label: t("Stale"), count: staleCount },
        ].map(({ stale, label, count }) => (
          <button
            key={label}
            type="button"
            aria-pressed={showStale === stale}
            onClick={() => onChange(stale)}
            className="flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold text-muted-foreground transition-[background-color,color,box-shadow] focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
          >
            {label}
            <span className="min-w-5 rounded-full bg-foreground/10 px-1.5 text-center text-xs leading-5 tabular-nums">
              {count}
            </span>
          </button>
        ))}
      </div>
      {showStale && (
        <p className="mt-2 text-sm text-muted-foreground">
          {t(
            "Not updated for over 24 hours. Complete or void these orders; a shift can't close while its orders are still active."
          )}
        </p>
      )}
    </div>
  )
}
