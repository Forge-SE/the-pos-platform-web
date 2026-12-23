import { useLanguage } from "@/components/language-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/**
 * Stands in for content that is on its way, in roughly its shape, so the page
 * doesn't jump when it arrives. The label is read out, not shown.
 */
export function LoadingState({
  label,
  className,
  shape = "rows",
}: {
  label: string
  className?: string
  /** `rows` for lists, tables and settings; `cards` for tickets and tiles. */
  shape?: "rows" | "cards"
}) {
  const { language } = useLanguage()
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("min-h-40 w-full py-4", className)}
    >
      <span className="sr-only">
        {language === "fr" ? "Chargement…" : `Loading ${label}…`}
      </span>
      {shape === "cards" ? (
        <div aria-hidden="true" className="space-y-3">
          {[0, 1, 2].map((card) => (
            <Skeleton key={card} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      ) : (
        <div aria-hidden="true" className="divide-y divide-border/50 px-4">
          {["w-2/5", "w-1/2", "w-1/3", "w-2/5"].map((width, row) => (
            <div key={row} className="flex items-center gap-4 py-3.5">
              <div className="flex-1 space-y-2">
                <Skeleton className={cn("h-3.5", width)} />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
