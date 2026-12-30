import { useState } from "react"
import { useQuery } from "@apollo/client/react"

import { ErrorState } from "@/components/content-state"
import { DateRangePicker, defaultPresets } from "@/components/date-range-picker"
import type { DateRange } from "@/components/date-range-picker"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { formatMoney } from "@/features/menu/model"
import { salesRangeVariables } from "@/features/performance/date-range"
import { FOOD_HALL_REPORT } from "./operations"
import type { Totals } from "./operations"

const MONEY = [
  ["sales", "Sales"],
  ["fees", "Paystack fees"],
  ["refunded", "Refunded"],
  ["refundDue", "To refund"],
] as const

/** The API answers for at most 92 days. */
const presets = () => defaultPresets().filter(({ id }) => id !== "ytd")

function Cells({ row }: { row: Totals }) {
  return (
    <>
      <td className="px-3 py-2.5 text-right tabular-nums">{row.orders}</td>
      {MONEY.map(([key]) => (
        <td
          key={key}
          className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums"
        >
          {formatMoney(row[key])}
        </td>
      ))}
    </>
  )
}

/** What each vendor sold through the food hall's QR code, and the whole site. */
export function FoodHallReport() {
  const { t } = useLanguage()
  const [range, setRange] = useState<DateRange>(
    () => defaultPresets().find(({ id }) => id === "7d")!.dateRange
  )
  const { data, previousData, error, refetch } = useQuery(FOOD_HALL_REPORT, {
    variables: salesRangeVariables(range),
    fetchPolicy: "cache-and-network",
  })
  const report = data?.foodHallReport ?? previousData?.foodHallReport
  return (
    <section aria-labelledby="hall-report" className="py-6">
      <h3 id="hall-report" className="text-sm font-medium">
        {t("Food hall sales")}
      </h3>
      <p className="mt-1 mb-4 text-xs leading-5 text-muted-foreground">
        {t(
          "Orders guests paid for through your QR codes. What vendors sell at their own till isn't here."
        )}
      </p>
      <DateRangePicker
        value={range}
        presets={presets()}
        onChange={(next) => next?.from && setRange(next)}
      />
      {error ? (
        <ErrorState
          className="mt-4"
          title={error.message || "Could not load the sales."}
          onRetry={() => void refetch()}
        />
      ) : !report ? (
        <LoadingState label="Food hall sales" />
      ) : report.vendors.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("No sales in these dates")}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/70 text-muted-foreground">
                <th scope="col" className="py-2 pr-3 text-left font-medium">
                  {t("Vendor")}
                </th>
                {["Orders", ...MONEY.map(([, label]) => label)].map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="px-3 py-2 text-right font-medium whitespace-nowrap"
                  >
                    {t(label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.vendors.map((vendor) => (
                <tr key={vendor.vendorId} className="border-b border-border/70">
                  <th scope="row" className="py-2.5 pr-3 text-left font-medium">
                    {vendor.name}
                  </th>
                  <Cells row={vendor} />
                </tr>
              ))}
            </tbody>
            <tfoot className="font-medium">
              <tr>
                <th scope="row" className="py-2.5 pr-3 text-left">
                  {t("Whole food hall")}
                </th>
                <Cells row={report.total} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {report && report.total.refundDue > 0 ? (
        <p role="status" className="mt-3 text-sm font-medium">
          {t(
            "Some paid orders couldn't be placed. Refund those guests in Paystack: each alert has the payment's reference."
          )}
        </p>
      ) : null}
    </section>
  )
}
