import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { POLL_INTERVAL } from "@/lib/polling"
import { useUrlState } from "@/lib/url-state"
import { AnalyticsCard, Bar } from "./analytics-card"
import { formatMoney } from "./model"

interface Sales {
  orderCount: number
  netRevenue: number
}
export interface QrReport {
  tables: { id: string; label: string; area: string | null }[]
  qr: Sales
  till: Sales
  other: Sales
  share: number | null
  guestCount: number
  spendPerGuest: number | null
  tableVisits: number
  ordersPerVisit: number | null
  reorders: { orderCount: number; revenue: number }
  upsells: { orderCount: number; revenue: number }
  payments: {
    count: number
    tippedCount: number
    tipRate: number | null
    averageTip: number | null
  }
  ratings: { count: number; average: number | null }
  readyMinutes: number | null
  stations: {
    id: string
    name: string
    orderCount: number
    readyMinutes: number
  }[]
}

const QR_REPORT: TypedDocumentNode<
  { qrReport: QrReport },
  {
    from: string
    to: string
    area: string | null
    orderPointId: string | null
  }
> = gql`
  query QrReport(
    $from: String!
    $to: String!
    $area: String
    $orderPointId: ID
  ) {
    qrReport(from: $from, to: $to, area: $area, orderPointId: $orderPointId) {
      tables {
        id
        label
        area
      }
      qr {
        orderCount
        netRevenue
      }
      till {
        orderCount
        netRevenue
      }
      other {
        orderCount
        netRevenue
      }
      share
      guestCount
      spendPerGuest
      tableVisits
      ordersPerVisit
      reorders {
        orderCount
        revenue
      }
      upsells {
        orderCount
        revenue
      }
      payments {
        count
        tippedCount
        tipRate
        averageTip
      }
      ratings {
        count
        average
      }
      readyMinutes
      stations {
        id
        name
        orderCount
        readyMinutes
      }
    }
  }
`

const ALL = "all"
const NONE = "—"
const percent = (value: number) => `${Math.round(value * 100)}%`
const count = (value: number, one: string, many = `${one}s`) =>
  `${value} ${value === 1 ? one : many}`
const minutes = (value: number) =>
  value < 1 ? "Under 1 min" : `${Math.round(value)} min`

/** How QR ordering is doing, for managers: use, spend, tips, repeats and waits. */
export function QrReportSection({ from, to }: { from: string; to: string }) {
  const [area, setArea] = useUrlState("qrArea")
  const [table, setTable] = useUrlState("qrTable")
  const { data, previousData, error, refetch } = useQuery(QR_REPORT, {
    variables: { from, to, area, orderPointId: table },
    pollInterval: POLL_INTERVAL.STATUS,
  })
  // The last figures stay up while a filter loads, instead of flashing.
  const report = (data ?? previousData)?.qrReport

  if (error && !data)
    return (
      <ErrorState
        title="Could not load the QR ordering report"
        onRetry={() => {
          // A saved link may point at a table that has since been removed.
          setArea(null)
          setTable(null)
          void refetch({ area: null, orderPointId: null }).catch(
            () => undefined
          )
        }}
      />
    )
  if (!report) return <LoadingState label="QR ordering" shape="cards" />
  return (
    <>
      <Filters
        tables={report.tables}
        area={area}
        table={table}
        onArea={(next) => {
          setArea(next)
          setTable(null)
        }}
        onTable={setTable}
      />
      <div aria-busy={!data} className={data ? undefined : "opacity-60"}>
        <Figures report={report} />
      </div>
    </>
  )
}

function Filters({
  tables,
  area,
  table,
  onArea,
  onTable,
}: {
  tables: QrReport["tables"]
  area: string | null
  table: string | null
  onArea: (area: string | null) => void
  onTable: (table: string | null) => void
}) {
  const areas = [...new Set(tables.flatMap((row) => row.area ?? []))].sort()
  const shown = tables
    .filter((row) => !area || row.area === area)
    // Table 2 before Table 10.
    .sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true })
    )
  if (!tables.length) return null
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {areas.length > 0 && (
        <Choice
          label="Area"
          all="All areas"
          value={area}
          options={areas.map((name) => ({ id: name, label: name }))}
          onChange={onArea}
        />
      )}
      <Choice
        label="Table or counter"
        all="All tables"
        value={table}
        options={shown}
        onChange={onTable}
      />
    </div>
  )
}

function Choice({
  label,
  all,
  value,
  options,
  onChange,
}: {
  label: string
  all: string
  value: string | null
  options: { id: string; label: string }[]
  onChange: (value: string | null) => void
}) {
  const { t } = useLanguage()
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(next) => onChange(next === ALL ? null : next)}
    >
      <SelectTrigger aria-label={t(label)} className="min-w-36">
        <SelectValue>
          {options.find((option) => option.id === value)?.label ?? t(all)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t(all)}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Figures({ report }: { report: QrReport }) {
  const { qr, till, other, payments, ratings, reorders, upsells } = report
  const sources = [
    { label: "QR", ...qr },
    { label: "Till", ...till },
    { label: "Phone and delivery", ...other },
  ]
  const most = Math.max(...sources.map((row) => row.netRevenue))
  const slowest = Math.max(...report.stations.map((row) => row.readyMinutes))
  const tiles = [
    {
      label: "Spend per guest",
      value:
        report.spendPerGuest === null
          ? NONE
          : formatMoney(report.spendPerGuest),
      note: `${count(report.guestCount, "guest")} ordered by QR`,
    },
    {
      label: "Orders per table visit",
      value: report.ordersPerVisit?.toFixed(1) ?? NONE,
      note: count(report.tableVisits, "table visit"),
    },
    {
      label: "Ordered again",
      value: formatMoney(reorders.revenue),
      note: `${count(reorders.orderCount, "order")} repeated something from earlier in the visit`,
    },
    {
      label: "Added from suggestions",
      value: formatMoney(upsells.revenue),
      note: `${count(upsells.orderCount, "order")} took something offered in the cart`,
    },
    {
      label: "Tip rate",
      value: payments.tipRate === null ? NONE : percent(payments.tipRate),
      note:
        `${payments.tippedCount} of ${count(payments.count, "phone payment")} had a tip` +
        (payments.averageTip === null
          ? ""
          : `, ${formatMoney(payments.averageTip)} on average`),
    },
    {
      label: "Average rating",
      value: ratings.average?.toFixed(1) ?? NONE,
      note: `${count(ratings.count, "rating")}, out of 5 stars`,
    },
  ]
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <AnalyticsCard
        title="Share of sales"
        description="Net revenue after refunds, excluding tax and tips."
      >
        {report.share === null ? (
          <EmptyState
            title="No completed sales"
            description="Completed, paid orders appear here for the selected dates."
          />
        ) : (
          <>
            <p>
              <span className="text-4xl font-semibold tracking-[-0.04em] tabular-nums">
                {percent(report.share)}
              </span>{" "}
              <span className="ml-1 text-sm text-muted-foreground">
                of sales came from QR orders
              </span>
            </p>
            <ul className="mt-5 space-y-4">
              {sources.map((row) => (
                <li key={row.label}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{row.label}</span>
                    <span className="tabular-nums">
                      <span className="text-xs text-muted-foreground">
                        {count(row.orderCount, "order")} ·{" "}
                      </span>
                      <strong className="font-semibold">
                        {formatMoney(row.netRevenue)}
                      </strong>
                    </span>
                  </div>
                  <div className="[&>div>div]:bg-chart-3">
                    <Bar thick value={row.netRevenue} max={most} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </AnalyticsCard>

      <AnalyticsCard
        title="Order to ready"
        description="The typical (median) wait for QR orders, by the station that made them."
      >
        {report.readyMinutes === null ? (
          <EmptyState
            title="No times yet"
            description="Times appear once the kitchen marks QR orders as ready."
          />
        ) : (
          <>
            <p>
              <span className="text-4xl font-semibold tracking-[-0.04em] tabular-nums">
                {minutes(report.readyMinutes)}
              </span>{" "}
              <span className="ml-1 text-sm text-muted-foreground">
                for a whole order
              </span>
            </p>
            {report.stations.length > 0 && (
              <ul className="mt-5 space-y-4">
                {report.stations.map((station) => (
                  <li key={station.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium">{station.name}</span>
                      <span className="tabular-nums">
                        <span className="text-xs text-muted-foreground">
                          {count(station.orderCount, "order")} ·{" "}
                        </span>
                        <strong className="font-semibold">
                          {minutes(station.readyMinutes)}
                        </strong>
                      </span>
                    </div>
                    <div className="[&>div>div]:bg-chart-3">
                      <Bar thick value={station.readyMinutes} max={slowest} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </AnalyticsCard>

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:col-span-2">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="min-w-0 rounded-lg border border-border/70 bg-card p-4 sm:p-5"
          >
            <dt className="text-sm font-medium text-muted-foreground">
              {tile.label}
            </dt>
            <dd className="mt-3 text-2xl font-semibold tracking-[-0.03em] tabular-nums">
              {tile.value}
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground">{tile.note}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
