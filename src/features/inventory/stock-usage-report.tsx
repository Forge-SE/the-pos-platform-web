import { useMemo, useState } from "react"
import { useQuery } from "@apollo/client/react"

import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { Badge } from "@/components/ui/badge"
import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { displayQuantity } from "./model"
import { STOCK_USAGE_REPORT, reportRange } from "./stock-take"
import type {
  InventoryModel,
  StockUsageLine,
  StockUsageReport as Report,
} from "./stock-take"

function formatDate(key: string) {
  const [year, month, day] = key.split("-").map(Number)
  return new Date(year, month - 1, day).toLocaleDateString("en-GH", {
    weekday: "short",
    day: "numeric",
    month: "short",
  })
}

function formatTime(value: string | null) {
  return value
    ? new Date(value).toLocaleTimeString("en-GH", {
        hour: "numeric",
        minute: "2-digit",
      })
    : "—"
}

export function UsageTable({ lines }: { lines: StockUsageLine[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">Item</th>
            <th className="px-4 py-2 text-right font-medium">Opening</th>
            <th className="px-4 py-2 text-right font-medium">Received</th>
            <th className="px-4 py-2 text-right font-medium">Wasted</th>
            <th className="px-4 py-2 text-right font-medium">Closing</th>
            <th className="px-4 py-2 text-right font-medium">Used</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70 tabular-nums">
          {lines.map((line) => (
            <tr key={line.stockItemId}>
              <td className="px-4 py-2 font-medium">{line.name}</td>
              <td className="px-4 py-2 text-right">
                {displayQuantity(line.opening, line.unit)}
              </td>
              <td className="px-4 py-2 text-right">
                {displayQuantity(line.received, line.unit)}
              </td>
              <td className="px-4 py-2 text-right">
                {displayQuantity(line.wasted, line.unit)}
              </td>
              <td className="px-4 py-2 text-right">
                {displayQuantity(line.closing, line.unit)}
              </td>
              <td className="px-4 py-2 text-right font-semibold">
                {line.usage < 0 ? (
                  <span className="inline-flex items-center gap-2">
                    <Badge variant="destructive">Check count</Badge>
                    {displayQuantity(line.usage, line.unit)}
                  </span>
                ) : (
                  displayQuantity(line.usage, line.unit)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Usage worked out from shift stock-takes: what each shift and each business
 * day used. Negative usage means more was counted than could be there.
 */
export function StockUsageReport({
  inventoryModel,
}: {
  inventoryModel: InventoryModel | null
}) {
  const [days, setDays] = useState("7")
  const [view, setView] = useState("days")
  const range = useMemo(() => reportRange(Number(days)), [days])
  const { data, loading, error, refetch } = useQuery<{
    stockUsageReport: Report
  }>(STOCK_USAGE_REPORT, {
    variables: range,
    fetchPolicy: "cache-and-network",
  })
  const report = data?.stockUsageReport

  return (
    <section aria-label="Shift usage" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MobileTabs
          label="Report view"
          items={[
            { id: "days", label: "By day" },
            { id: "shifts", label: "By shift" },
          ]}
          value={view}
          onChange={setView}
        />
        <MobileTabs
          label="Report range"
          items={[
            { id: "7", label: "7 days" },
            { id: "30", label: "30 days" },
          ]}
          value={days}
          onChange={setDays}
        />
      </div>
      {inventoryModel && inventoryModel !== "SHIFT_COUNT" && (
        <p className="text-sm text-muted-foreground">
          This restaurant isn’t counting stock every shift right now. Earlier
          stock-takes still show here. Switch in Settings → Inventory.
        </p>
      )}
      {loading && !report ? (
        <LoadingState label="shift usage" />
      ) : error ? (
        <ErrorState
          title="Couldn’t load shift usage"
          onRetry={() => void refetch()}
        />
      ) : !report || report.shifts.length === 0 ? (
        <EmptyState
          title="No stock-takes in this range"
          description="Usage appears here once a shift is closed with a stock count."
        />
      ) : view === "days" ? (
        report.days.map((day) => (
          <article
            key={day.businessDate}
            className="overflow-hidden rounded-md border border-border/70 bg-card"
          >
            <header className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
              <h3 className="text-sm font-semibold">
                {formatDate(day.businessDate)}
              </h3>
              <span className="text-xs text-muted-foreground">
                {day.shiftCount === 1 ? "1 shift" : `${day.shiftCount} shifts`}
              </span>
            </header>
            <UsageTable lines={day.lines} />
          </article>
        ))
      ) : (
        report.shifts.map((shift) => (
          <article
            key={shift.shiftId}
            className="overflow-hidden rounded-md border border-border/70 bg-card"
          >
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
              <h3 className="text-sm font-semibold">
                {formatDate(shift.businessDate)} · {formatTime(shift.openedAt)}–
                {formatTime(shift.closedAt)}
              </h3>
              {shift.countedByName && (
                <span className="text-xs text-muted-foreground">
                  Counted by {shift.countedByName}
                </span>
              )}
            </header>
            <UsageTable lines={shift.lines} />
          </article>
        ))
      )}
    </section>
  )
}
