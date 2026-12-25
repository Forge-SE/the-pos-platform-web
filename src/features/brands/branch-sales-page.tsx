import { useState } from "react"
import { useQuery } from "@apollo/client/react"
import { Navigate } from "@tanstack/react-router"

import { EmptyState, ErrorState } from "@/components/content-state"
import { DateRangePicker, defaultPresets } from "@/components/date-range-picker"
import type { DateRange } from "@/components/date-range-picker"
import { useLanguage } from "@/components/language-provider"
import { SectionPage } from "@/components/layout/section-page"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import { formatMoney } from "@/features/menu/model"
import { salesRangeVariables } from "@/features/performance/date-range"
import { MY_BRANCHES } from "./model"
import { BRANCH_ITEM_SALES } from "./shared-menu-model"

/** What each branch sold of every item, side by side. */
export function BranchSalesPage() {
  const { t } = useLanguage()
  const mine = useQuery(MY_BRANCHES)
  const isAdmin = mine.data?.myBrand?.isAdmin ?? false
  const [range, setRange] = useState<DateRange>(
    () => defaultPresets().find(({ id }) => id === "30d")!.dateRange
  )
  const [measure, setMeasure] = useState<"quantity" | "revenue">("quantity")
  const { data, error, refetch } = useQuery(BRANCH_ITEM_SALES, {
    skip: !isAdmin,
    variables: salesRangeVariables(range),
  })

  if (mine.data && !isAdmin) return <Navigate to="/overview" replace />
  const failed = (error && !data) || (mine.error && !mine.data)
  const report = data?.brandItemSales
  const show = (row: { quantity: number; revenue: number }) =>
    measure === "quantity" ? row.quantity : formatMoney(row.revenue)
  const items = [...(report?.items ?? [])].sort(
    (a, b) => b[measure] - a[measure]
  )

  return (
    <SectionPage
      title="Item sales by branch"
      description="What each branch sold, side by side. Before discounts, taxes and refunds."
    >
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <DateRangePicker
          value={range}
          onChange={(next) => next?.from && setRange(next)}
        />
        <div className="flex gap-1" role="group" aria-label={t("Show")}>
          {(["quantity", "revenue"] as const).map((option) => (
            <Button
              key={option}
              size="sm"
              variant={measure === option ? "default" : "outline"}
              aria-pressed={measure === option}
              onClick={() => setMeasure(option)}
            >
              {t(option === "quantity" ? "Number sold" : "Sales value")}
            </Button>
          ))}
        </div>
      </div>
      {failed ? (
        <ErrorState
          className="mt-8"
          title="Could not load item sales."
          onRetry={() => Promise.all([mine.refetch(), isAdmin && refetch()])}
        />
      ) : !report ? (
        <LoadingState label="item sales" />
      ) : items.length === 0 ? (
        <EmptyState
          className="mt-8"
          title={t("No sales in these dates")}
          description={t("Try a longer range.")}
        />
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/70 text-left text-muted-foreground">
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t("Item")}
                </th>
                {report.branches.map((branch) => (
                  <th
                    key={branch.id}
                    scope="col"
                    className="px-4 py-2 text-right font-medium whitespace-nowrap"
                  >
                    {branch.name}
                  </th>
                ))}
                <th scope="col" className="py-2 pl-4 text-right font-medium">
                  {t("Total")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.key} className="border-b border-border/70">
                  <th
                    scope="row"
                    className="min-w-36 py-2.5 pr-4 text-left font-medium"
                  >
                    {item.name}
                  </th>
                  {report.branches.map(({ id }) => {
                    const sold = item.branches.find(
                      ({ branchId }) => branchId === id
                    )
                    return (
                      <td
                        key={id}
                        className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums"
                      >
                        {show(sold ?? { quantity: 0, revenue: 0 })}
                      </td>
                    )
                  })}
                  <td className="py-2.5 pl-4 text-right font-medium whitespace-nowrap tabular-nums">
                    {show(item)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionPage>
  )
}
