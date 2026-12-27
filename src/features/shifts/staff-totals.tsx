import { useLanguage } from "@/components/language-provider"
import { formatMoney } from "@/features/menu/model"
import { cn } from "@/lib/utils"

export interface StaffTotal {
  staffId: string
  /** Empty for what guests paid by themselves by QR. */
  name: string | null
  label: string
  count: number
  amount: number
}

/** Who took a shift's payments, and how. */
export function StaffTotals({
  rows,
  labels,
  compact = false,
}: {
  rows: StaffTotal[]
  labels: Record<string, string>
  compact?: boolean
}) {
  const { t } = useLanguage()
  if (rows.length === 0) return null
  const people = [...new Set(rows.map((row) => row.staffId))]
  return (
    <section
      aria-label={t("By staff member")}
      className={cn(
        "text-sm",
        compact
          ? "mt-3 border-t pt-3"
          : "rounded-xl border border-border/70 p-4"
      )}
    >
      <p className="font-medium">{t("By staff member")}</p>
      {people.map((staffId) => {
        const taken = rows.filter((row) => row.staffId === staffId)
        return (
          <div key={staffId} className="mt-2">
            <p>{taken[0].name ?? t("Paid by guests themselves")}</p>
            <dl className="mt-1 space-y-1 text-muted-foreground">
              {taken.map((row) => (
                <div
                  key={row.label}
                  className="flex justify-between gap-4 tabular-nums"
                >
                  <dt>
                    {t(labels[row.label] ?? row.label)} ({row.count})
                  </dt>
                  <dd>{formatMoney(row.amount)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )
      })}
    </section>
  )
}
