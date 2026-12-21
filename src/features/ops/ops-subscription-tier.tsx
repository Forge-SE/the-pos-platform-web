import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import {
  CalendarCheckIcon,
  CreditCardIcon,
  StorefrontIcon,
  WalletIcon,
} from "@phosphor-icons/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import type { DataTableColumn } from "@/components/ui/data-table"
import { MetricCard } from "@/components/ui/metric-card"
import { StatusBadge } from "@/components/ui/status-badge"
import { ShareBars } from "@/features/ops/ops-charts"
import { OpsAssignPlan } from "@/features/ops/ops-assign-plan"
import {
  APPLY_PLAN_PRICE,
  OPS_PLAN_FIELDS,
  OPS_SUBSCRIPTION_FIELDS,
  useOpsAdmin,
} from "@/features/ops/ops-billing-model"
import type { OpsPlan, OpsSubscription } from "@/features/ops/ops-billing-model"
import { OpsModal } from "@/features/ops/ops-overlays"
import { OpsPlanForm } from "@/features/ops/ops-plan-form"
import { OpsHeader } from "@/features/ops/ops-shell"
import { useOpsAuthError } from "@/features/ops/use-ops-auth-error"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import {
  formatDay,
  INTERVAL_UNIT,
  STATUS_LABEL,
  STATUS_TONE,
} from "@/features/subscriptions/model"
import { opsAuthContext } from "@/lib/ops-token"
import { useTablePagination } from "@/lib/table-state"
import { useUrlState } from "@/lib/url-state"

export type TierTab = "analytics" | "renewals" | "restaurants" | "changes"

type Detail = {
  plan: OpsPlan
  currentRestaurants: OpsSubscription[]
  pendingRenewals: OpsSubscription[]
  olderPriceCount: number
  changes: Array<{
    id: string
    summary: string
    changedByName: string | null
    createdAt: string
  }>
  paymentCount: number
  revenue: number
  byMonth: Array<{ month: string; paymentCount: number; revenue: number }>
  recentPayments: Array<{
    id: string
    restaurantId: string
    restaurantName: string
    amount: number
    paidAt: string
  }>
}

const TIER_QUERY = gql`
  query PlatformSubscriptionTier($id: ID!) {
    platformSubscriptionTier(id: $id) {
      plan { ${OPS_PLAN_FIELDS} }
      currentRestaurants { ${OPS_SUBSCRIPTION_FIELDS} }
      pendingRenewals { ${OPS_SUBSCRIPTION_FIELDS} }
      olderPriceCount
      changes {
        id
        summary
        changedByName
        createdAt
      }
      paymentCount
      revenue
      byMonth {
        month
        paymentCount
        revenue
      }
      recentPayments {
        id
        restaurantId
        restaurantName
        amount
        paidAt
      }
    }
  }
`

export function OpsSubscriptionTier({
  tierId,
  tab,
}: {
  tierId: string
  tab: TierTab
}) {
  const admin = useOpsAdmin()
  const [dialog, setDialog] = useState<"assign" | "edit" | "prices" | null>(
    null
  )
  const [priceError, setPriceError] = useState<string | null>(null)
  const [applyPrice, { loading: applying }] = useMutation(APPLY_PLAN_PRICE, {
    context: opsAuthContext(),
  })
  const { data, loading, error, refetch } = useQuery<{
    platformSubscriptionTier: Detail
  }>(TIER_QUERY, {
    variables: { id: tierId },
    context: opsAuthContext(),
    fetchPolicy: "network-only",
  })
  useOpsAuthError(error)
  const detail = data?.platformSubscriptionTier
  const plan = detail?.plan

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col">
      <div className="px-5 pt-5 lg:px-8">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link to="/ops/subscriptions" />}
        >
          ← Subscriptions
        </Button>
      </div>
      <OpsHeader
        title={plan?.name ?? "Plan"}
        description={
          plan
            ? plan.prices
                .map(
                  (row) =>
                    `${formatMoney(row.amount)} / ${INTERVAL_UNIT[row.interval]}`
                )
                .join(" · ")
            : "Who is on it and what it earns"
        }
      >
        {plan && admin && (
          <>
            <Button variant="outline" onClick={() => setDialog("edit")}>
              Edit plan
            </Button>
            <Button onClick={() => setDialog("assign")}>
              Assign restaurant
            </Button>
          </>
        )}
      </OpsHeader>
      <div className="mx-5 mb-8 flex min-w-0 flex-1 flex-col lg:mx-8">
        <nav
          aria-label="Plan sections"
          className="mb-6 flex shrink-0 gap-6 overflow-x-auto border-b border-border/70"
        >
          {(
            [
              { value: "analytics", label: "Analytics" },
              { value: "renewals", label: "Pending renewals" },
              { value: "restaurants", label: "On this plan" },
              { value: "changes", label: "Changes" },
            ] as const
          ).map((item) => (
            <Link
              key={item.value}
              to="/ops/subscriptions/$tierId"
              params={{ tierId }}
              search={{ tab: item.value }}
              aria-current={tab === item.value ? "page" : undefined}
              className={`shrink-0 border-b-2 px-1 py-3 text-sm font-medium transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring ${tab === item.value ? "border-secondary text-foreground" : "border-transparent text-muted-foreground"}`}
            >
              {item.label}
              {item.value === "renewals" && detail
                ? ` (${detail.pendingRenewals.length})`
                : ""}
            </Link>
          ))}
        </nav>
        {error && (
          <ErrorState
            title="Could not load this plan."
            onRetry={() => void refetch()}
          />
        )}
        {loading && !data && (
          <p role="status" className="py-10 text-sm text-muted-foreground">
            Loading plan…
          </p>
        )}
        {detail && !error && (
          <>
            {detail.olderPriceCount > 0 && (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-card p-4 text-sm">
                <p>
                  {detail.olderPriceCount}{" "}
                  {detail.olderPriceCount === 1
                    ? "restaurant still pays"
                    : "restaurants still pay"}{" "}
                  an older standard price.
                </p>
                {admin && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPriceError(null)
                      setDialog("prices")
                    }}
                  >
                    Move to current price
                  </Button>
                )}
              </div>
            )}
            {tab === "changes" && <PlanChanges rows={detail.changes} />}
            {tab === "analytics" && <TierAnalytics detail={detail} />}
            {tab === "renewals" && (
              <section className="flex min-h-[26rem] min-w-0 flex-1 flex-col">
                <p className="mb-4 text-sm text-muted-foreground">
                  Paid subscriptions due within 30 days, including overdue
                  renewals.
                </p>
                <TierRestaurantsTable
                  rows={detail.pendingRenewals}
                  id="tierRenewals"
                  empty="No renewals are pending for this plan."
                />
              </section>
            )}
            {tab === "restaurants" && (
              <section className="flex min-h-[26rem] min-w-0 flex-1 flex-col">
                <TierRestaurantsTable
                  rows={detail.currentRestaurants}
                  id="tierRestaurants"
                  empty="No restaurants are currently on this plan."
                />
              </section>
            )}
          </>
        )}
      </div>
      {dialog === "assign" && plan && (
        <OpsAssignPlan
          planId={plan.id}
          onClose={() => setDialog(null)}
          onSaved={async () => {
            setDialog(null)
            await refetch()
          }}
        />
      )}
      {dialog === "edit" && plan && (
        <OpsPlanForm
          plan={plan}
          onClose={() => setDialog(null)}
          onSaved={async () => {
            setDialog(null)
            await refetch()
          }}
        />
      )}
      {dialog === "prices" && detail && (
        <OpsModal
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null)
          }}
          title={`Move ${detail.olderPriceCount} ${detail.olderPriceCount === 1 ? "restaurant" : "restaurants"} to the current price?`}
          description="They pay the new price from their next payment, and their owners are told by email. Restaurants with an agreed price keep it."
          footer={
            <>
              <Button variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button
                disabled={applying}
                onClick={() => {
                  applyPrice({ variables: { planId: tierId } })
                    .then(() => {
                      setDialog(null)
                      return refetch()
                    })
                    .catch((failure: unknown) =>
                      setPriceError(
                        mutationMessage(failure, "Could not move them.")
                      )
                    )
                }}
              >
                {applying ? "Moving…" : "Move to current price"}
              </Button>
            </>
          }
        >
          {priceError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {priceError}
            </p>
          )}
        </OpsModal>
      )}
    </div>
  )
}

function PlanChanges({ rows }: { rows: Detail["changes"] }) {
  if (rows.length === 0)
    return (
      <EmptyState
        title="No changes yet."
        description="Changes to this plan's prices and features appear here."
        action={null}
      />
    )
  return (
    <ul className="divide-y divide-border/70 rounded-lg border border-border/70 bg-card px-4">
      {rows.map((row) => (
        <li key={row.id} className="py-3 text-sm">
          {row.summary}
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {row.changedByName ?? "Ovaal"} · {formatDay(row.createdAt)}
          </span>
        </li>
      ))}
    </ul>
  )
}

function TierAnalytics({ detail }: { detail: Detail }) {
  const paymentColumns: DataTableColumn<Detail["recentPayments"][number]>[] = [
    {
      id: "restaurant",
      header: "Restaurant",
      cell: (row) => (
        <Link
          to="/ops/restaurants/$restaurantId"
          params={{ restaurantId: row.restaurantId }}
          search={{ tab: "billing" }}
          className="font-medium hover:underline"
        >
          {row.restaurantName}
        </Link>
      ),
    },
    { id: "paidAt", header: "Paid", cell: (row) => formatDay(row.paidAt) },
    {
      id: "amount",
      header: "Amount",
      cell: (row) => formatMoney(row.amount),
      className: "text-right",
    },
  ]
  return (
    <div className="space-y-6">
      <div className="mobile-metric-collection grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={StorefrontIcon}
          label="On this plan"
          value={String(detail.currentRestaurants.length)}
        />
        <MetricCard
          icon={CalendarCheckIcon}
          label="Pending renewals"
          value={String(detail.pendingRenewals.length)}
        />
        <MetricCard
          icon={CreditCardIcon}
          label="Recorded payments"
          value={String(detail.paymentCount)}
        />
        <MetricCard
          icon={WalletIcon}
          label="Recorded revenue"
          value={formatMoney(detail.revenue)}
        />
      </div>
      {detail.byMonth.length ? (
        <ShareBars
          title="Payments by month"
          valueLabel="revenue"
          countLabel="payments"
          rows={detail.byMonth.slice(-12).map((row) => ({
            label: row.month,
            orderCount: row.paymentCount,
            revenue: row.revenue,
          }))}
        />
      ) : (
        <section className="rounded-lg border border-border/70 bg-card p-5">
          <h2 className="text-sm font-semibold">Payments by month</h2>
          <EmptyState
            title="No payments recorded for this plan."
            description="Payment trends will appear once a payment goes through."
          />
        </section>
      )}
      <section className="min-w-0">
        <h2 className="px-4 py-3 text-sm font-semibold">Recent payments</h2>
        <DataTable
          mobileFeedMode="window"
          ariaLabel="Recent payments"
          rows={detail.recentPayments}
          columns={paymentColumns}
          getRowId={(row) => row.id}
          emptyState={
            <EmptyState
              title="No payments recorded for this plan."
              description="Payments will appear once a payment goes through."
            />
          }
        />
      </section>
    </div>
  )
}

function TierRestaurantsTable({
  rows,
  id,
  empty,
}: {
  rows: OpsSubscription[]
  id: string
  empty: string
}) {
  const [search, setSearch] = useUrlState(`${id}Search`)
  const paging = useTablePagination(id, 20, [10, 20, 50])
  const filtered = rows.filter((row) =>
    `${row.restaurantName} ${row.status} ${row.billingEmail ?? ""}`
      .toLowerCase()
      .includes((search ?? "").trim().toLowerCase())
  )
  const pageIndex = Math.min(
    paging.pageIndex,
    Math.max(0, Math.ceil(filtered.length / paging.pageSize) - 1)
  )
  const columns: DataTableColumn<OpsSubscription>[] = [
    {
      id: "restaurant",
      header: "Restaurant",
      cell: (row) => (
        <Link
          to="/ops/restaurants/$restaurantId"
          params={{ restaurantId: row.restaurantId }}
          search={{ tab: "billing" }}
          className="font-medium hover:underline"
        >
          {row.restaurantName}
        </Link>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge tone={STATUS_TONE[row.status]}>
          {STATUS_LABEL[row.status]}
        </StatusBadge>
      ),
    },
    {
      id: "lastPaid",
      header: "Last paid",
      cell: (row) => formatDay(row.lastPaidAt),
    },
    {
      id: "nextDue",
      header: "Next due",
      cell: (row) => formatDay(row.nextPaymentAt),
    },
  ]
  return (
    <DataTable
      mobileFeedMode="window"
      ariaLabel={
        id === "tierRenewals" ? "Pending renewals" : "Restaurants on this plan"
      }
      rows={filtered.slice(
        paging.windowStart(pageIndex),
        (pageIndex + 1) * paging.pageSize
      )}
      columns={columns}
      getRowId={(row) => row.id}
      search={{
        value: search ?? "",
        onChange: (value) => {
          setSearch(value || null)
          paging.resetPage()
        },
        placeholder: "Search restaurants",
      }}
      pagination={{ ...paging, pageIndex, totalCount: filtered.length }}
      emptyState={search ? "No restaurants match your search." : empty}
    />
  )
}
