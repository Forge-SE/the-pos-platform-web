import { useId, useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"
import { TrendDownIcon, TrendUpIcon } from "@phosphor-icons/react"

import { ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { DataTable } from "@/components/ui/data-table"
import type { DataTableColumn } from "@/components/ui/data-table"
import { MetricCard } from "@/components/ui/metric-card"
import { formatMoney } from "@/features/menu/model"
import { dayLabel, ShareBars } from "@/features/ops/ops-charts"
import { useOpsAuthError } from "@/features/ops/use-ops-auth-error"
import { opsAuthContext } from "@/lib/ops-token"

export interface GrowthWeek {
  weekStart: string
  current: boolean
  mrr: number
  newMrr: number
  returningMrr: number
  upgradeMrr: number
  downgradeMrr: number
  churnedMrr: number
  onboardedCount: number
  activeCount: number
  payingCount: number
}

export interface GrowthMetrics {
  mrr: number
  mrrGoal: number
  pastDueMrr: number
  cancellingMrr: number
  onboardedCount: number
  activeCount: number
  payingCount: number
  restaurantGoal: number
  byPlan: Array<{
    planId: string
    planName: string
    mrr: number
    restaurantCount: number
  }>
  weeks: GrowthWeek[]
}

const GROWTH_QUERY: TypedDocumentNode<{
  platformGrowthMetrics: GrowthMetrics
}> = gql`
  query PlatformGrowthMetrics {
    platformGrowthMetrics {
      mrr
      mrrGoal
      pastDueMrr
      cancellingMrr
      onboardedCount
      activeCount
      payingCount
      restaurantGoal
      byPlan {
        planId
        planName
        mrr
        restaurantCount
      }
      weeks {
        weekStart
        current
        mrr
        newMrr
        returningMrr
        upgradeMrr
        downgradeMrr
        churnedMrr
        onboardedCount
        activeCount
        payingCount
      }
    }
  }
`

const countLabel = (value: number) => String(Math.round(value))
const cedisAxis = (pesewas: number) =>
  `GHS ${new Intl.NumberFormat("en", { notation: "compact" }).format(pesewas / 100)}`

/** Both company goals, from subscription, payment and order records. */
export function OpsGrowth() {
  const { data, loading, error, refetch } = useQuery(GROWTH_QUERY, {
    context: opsAuthContext(),
  })
  useOpsAuthError(error)
  const growth = data?.platformGrowthMetrics
  if (!growth) {
    if (loading) return <LoadingState label="goals" />
    return (
      <ErrorState
        title="Couldn’t load progress towards the goals."
        onRetry={() => refetch()}
      />
    )
  }
  const { weeks } = growth
  const thisWeek = weeks[weeks.length - 1]
  const money = (value: number) => (value === 0 ? "—" : formatMoney(value))
  const columns: DataTableColumn<GrowthWeek>[] = [
    {
      id: "week",
      header: "Week of",
      cell: (week) => (
        <span className="font-medium whitespace-nowrap">
          {dayLabel(week.weekStart)}
          {week.current && (
            <span className="block text-xs font-normal text-muted-foreground">
              So far
            </span>
          )}
        </span>
      ),
    },
    { id: "mrr", header: "MRR", cell: (week) => formatMoney(week.mrr) },
    { id: "new", header: "New", cell: (week) => money(week.newMrr) },
    {
      id: "returning",
      header: "Returned",
      cell: (week) => money(week.returningMrr),
    },
    {
      id: "upgrades",
      header: "Price up",
      cell: (week) => money(week.upgradeMrr),
    },
    {
      id: "downgrades",
      header: "Price down",
      cell: (week) => money(week.downgradeMrr),
    },
    {
      id: "churned",
      header: "Churned",
      cell: (week) => money(week.churnedMrr),
    },
    {
      id: "onboarded",
      header: "Onboarded",
      cell: (week) => week.onboardedCount,
    },
    { id: "active", header: "Active", cell: (week) => week.activeCount },
    { id: "paying", header: "Paying", cell: (week) => week.payingCount },
  ]
  const restaurantCharts = [
    {
      title: "Onboarded restaurants",
      note: "The owner has finished setup. Suspended restaurants are left out.",
      key: "onboardedCount",
    },
    {
      title: "Active restaurants",
      note: "Took an order in the last 7 days that wasn’t cancelled.",
      key: "activeCount",
    },
    {
      title: "Paying restaurants",
      note: "Counted in MRR.",
      key: "payingCount",
    },
  ] as const
  const restaurantMax = Math.max(
    ...restaurantCharts.flatMap(({ key }) => weeks.map((week) => week[key]))
  )

  return (
    <section aria-label="Company goals" className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <GoalCard
          label="Monthly recurring revenue"
          value={growth.mrr}
          goal={growth.mrrGoal}
          format={formatMoney}
        />
        <GoalCard
          label="Paying restaurants"
          value={growth.payingCount}
          goal={growth.restaurantGoal}
          format={countLabel}
        />
        <MetricCard
          icon={TrendUpIcon}
          label="New MRR this week"
          value={formatMoney(thisWeek.newMrr)}
        />
        <MetricCard
          icon={TrendDownIcon}
          label="Churned MRR this week"
          value={formatMoney(thisWeek.churnedMrr)}
        />
      </div>

      <MrrDefinition growth={growth} />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <GoalChart
            title="MRR by week"
            weeks={weeks}
            values={weeks.map((week) => week.mrr)}
            goal={growth.mrrGoal}
            format={formatMoney}
            axisFormat={cedisAxis}
          />
        </div>
        <ShareBars
          title="MRR by plan"
          valueLabel="MRR"
          countLabel="paying"
          emptyTitle="No MRR yet."
          emptyDescription="Plans appear here once a restaurant pays for one."
          rows={growth.byPlan.map((row) => ({
            label: row.planName,
            orderCount: row.restaurantCount,
            revenue: row.mrr,
          }))}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {restaurantCharts.map(({ title, note, key }) => (
          <GoalChart
            key={key}
            title={title}
            note={note}
            weeks={weeks}
            values={weeks.map((week) => week[key])}
            goal={growth.restaurantGoal}
            highest={restaurantMax}
            format={countLabel}
            axisFormat={countLabel}
          />
        ))}
      </div>

      <section className="overflow-hidden rounded-md bg-card">
        <div className="border-b border-border/70 px-4 py-3">
          <h2 className="text-sm font-semibold">Week by week</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Weeks start on Monday. Totals are at the end of each week.
          </p>
        </div>
        <DataTable
          mobileFeedMode="window"
          ariaLabel="Goals week by week"
          rows={[...weeks].reverse()}
          columns={columns}
          getRowId={(week) => week.weekStart}
          onRefresh={() => void refetch()}
        />
      </section>
    </section>
  )
}

function MrrDefinition({ growth }: { growth: GrowthMetrics }) {
  return (
    <div className="rounded-lg border border-border/70 bg-card px-4 py-3 text-sm leading-6 text-muted-foreground">
      <p>
        MRR is what paying restaurants’ current paid periods are worth per
        month. {formatMoney(growth.pastDueMrr)} of it is past due, and{" "}
        {formatMoney(growth.cancellingMrr)} ends when the paid period does.
      </p>
      <details className="mt-1">
        <summary className="cursor-pointer font-medium text-foreground">
          How MRR is counted
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Quarterly prices are divided by 3 and annual prices by 12. Agreed
            prices count as agreed, before any credit.
          </li>
          <li>Trials, unpaid sign-ups and free plans don’t count.</li>
          <li>
            Past due restaurants count for the 7-day grace period, then they
            have churned.
          </li>
          <li>
            Cancelled restaurants count until their paid period ends, or until
            the cancellation if it was immediate.
          </li>
          <li>A new price counts from the first payment that uses it.</li>
          <li>
            New MRR is from restaurants paying for the first time. Ones that
            stopped and came back are under Returned.
          </li>
          <li>
            Past weeks are worked out from the same payment records, so a late
            or corrected payment can change them.
          </li>
        </ul>
      </details>
    </div>
  )
}

function GoalCard({
  label,
  value,
  goal,
  format,
}: {
  label: string
  value: number
  goal: number
  format: (value: number) => string
}) {
  // Rounded down, so it only says 100% once the goal is met.
  const percent = Math.floor((value / goal) * 100)
  return (
    <article className="flex min-h-32 min-w-0 flex-col justify-between rounded-lg border border-border/70 bg-card p-5">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <div className="mt-4">
        <p className="truncate text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
          {format(value)}
        </p>
        <div
          role="progressbar"
          aria-label={`${label}, progress to goal`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, percent)}
          aria-valuetext={`${percent}% of ${format(goal)}`}
          className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-chart-4"
            style={{ width: `${Math.min(100, percent)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {percent}% of the {format(goal)} goal
        </p>
      </div>
    </article>
  )
}

/** Round axis steps, with room above the highest value for its label. */
export function axisTicks(highest: number) {
  const top = highest * 1.1
  const rough = Math.max(1, top / 4)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5].find((size) => size * power >= rough) ?? 10
  const count = Math.ceil(top / (step * power))
  return Array.from({ length: count + 1 }, (_, index) => index * step * power)
}

/** One measure a week, against a dashed line at its goal. */
export function GoalChart({
  title,
  note,
  weeks,
  values,
  goal,
  highest = 0,
  format,
  axisFormat,
}: {
  title: string
  note?: string
  weeks: Array<Pick<GrowthWeek, "weekStart" | "current">>
  values: number[]
  goal: number
  /** Lets charts side by side share a scale. */
  highest?: number
  format: (value: number) => string
  axisFormat: (value: number) => string
}) {
  const [hovered, setHovered] = useState<number | null>(null)
  const captionId = useId()
  const ticks = axisTicks(Math.max(goal, highest, ...values))
  const top = ticks[ticks.length - 1]
  const last = values.length - 1
  const x = (index: number) => (last > 0 ? (index / last) * 100 : 50)
  const y = (value: number) => 100 - (value / top) * 100
  const line = values
    .map((value, index) => `${index ? "L" : "M"} ${x(index)} ${y(value)}`)
    .join(" ")
  const shown = hovered ?? last
  const weekName = (index: number) =>
    `Week of ${dayLabel(weeks[index].weekStart)}${weeks[index].current ? ", so far" : ""}`

  return (
    <figure
      aria-labelledby={captionId}
      className="flex h-full min-w-0 flex-col rounded-xl border border-border/70 bg-card p-4 sm:p-5"
    >
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span id={captionId} className="text-sm font-semibold">
          {title}
        </span>
        <span className="text-xs text-muted-foreground">
          <strong className="text-sm font-semibold text-foreground">
            {format(values[shown])}
          </strong>{" "}
          {weekName(shown)}
        </span>
        {note && (
          <span className="w-full text-xs text-muted-foreground">{note}</span>
        )}
      </figcaption>
      <div className="mt-auto pt-6 pr-2 pb-6 pl-14">
        <div
          role="img"
          aria-label={`${title}: ${format(values[last])} now, against a goal of ${format(goal)}. The table below has every week.`}
          className="relative h-44 touch-pan-y"
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            const ratio = (event.clientX - box.left) / (box.width || 1)
            setHovered(Math.min(last, Math.max(0, Math.round(ratio * last))))
          }}
          onPointerLeave={() => setHovered(null)}
        >
          {ticks.map((tick) => (
            <div
              key={tick}
              className="absolute inset-x-0 border-t border-border/60"
              style={{ top: `${y(tick)}%` }}
            >
              <span className="absolute right-full mr-2 -translate-y-1/2 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                {axisFormat(tick)}
              </span>
            </div>
          ))}
          <div
            data-goal-line=""
            className="absolute inset-x-0 border-t-[1.5px] border-dashed border-muted-foreground"
            style={{ top: `${y(goal)}%` }}
          >
            <span className="absolute bottom-0.5 left-1 rounded-sm bg-card px-1 text-[11px] font-medium text-foreground">
              Goal {axisFormat(goal)}
            </span>
          </div>
          {hovered != null && (
            <div
              className="absolute inset-y-0 border-l border-muted-foreground/50"
              style={{ left: `${x(hovered)}%` }}
            />
          )}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            <path
              d={line}
              fill="none"
              stroke="var(--chart-4)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="absolute size-2.5 -translate-1/2 rounded-full bg-chart-4 ring-2 ring-card"
            style={{ left: `${x(shown)}%`, top: `${y(values[shown])}%` }}
          />
          {weeks.map((week, index) =>
            // Every fourth week, counting back from this one.
            (last - index) % 4 === 0 ? (
              <span
                key={week.weekStart}
                className={`absolute top-full mt-2 text-[11px] whitespace-nowrap text-muted-foreground ${index === last ? "-translate-x-full" : "-translate-x-1/2"}`}
                style={{ left: `${x(index)}%` }}
              >
                {dayLabel(week.weekStart)}
              </span>
            ) : null
          )}
        </div>
      </div>
    </figure>
  )
}
