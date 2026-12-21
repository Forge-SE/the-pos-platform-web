import { useState } from "react"
import { useQuery } from "@apollo/client/react"
import { PencilSimpleIcon, PlusIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"

import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import type { DataTableColumn } from "@/components/ui/data-table"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatMoney } from "@/features/menu/model"
import { OpsAssignPlan } from "@/features/ops/ops-assign-plan"
import {
  OPS_PLANS,
  OPS_SUBSCRIPTIONS,
  useOpsAdmin,
} from "@/features/ops/ops-billing-model"
import type { OpsPlan, OpsSubscription } from "@/features/ops/ops-billing-model"
import { OpsFeatureGrid } from "@/features/ops/ops-feature-grid"
import { OpsPlanForm } from "@/features/ops/ops-plan-form"
import { OpsHeader } from "@/features/ops/ops-shell"
import { useOpsAuthError } from "@/features/ops/use-ops-auth-error"
import {
  formatDay,
  INTERVAL_UNIT,
  priceLabel,
  STATUS_LABEL,
  STATUS_TONE,
} from "@/features/subscriptions/model"
import { opsAuthContext } from "@/lib/ops-token"
import { useTablePagination } from "@/lib/table-state"
import { useUrlState } from "@/lib/url-state"

const VIEWS = [
  { value: "plans", label: "Plans" },
  { value: "features", label: "Features" },
  { value: "restaurants", label: "Restaurants" },
] as const

const DUE_SOON_MS = 7 * 86_400_000

export const SUBSCRIPTION_FILTERS: Array<{
  value: string
  label: string
  matches: (row: OpsSubscription, now: number) => boolean
}> = [
  { value: "all", label: "All", matches: () => true },
  {
    value: "due",
    label: "Due in 7 days",
    matches: (row, now) =>
      (row.status === "ACTIVE" || row.status === "TRIAL") &&
      !row.cancelAtPeriodEnd &&
      row.nextPaymentAt != null &&
      Date.parse(row.nextPaymentAt) - now <= DUE_SOON_MS,
  },
  {
    value: "unpaid",
    label: "Unpaid",
    matches: ({ status }) => status === "PAST_DUE" || status === "PENDING",
  },
  {
    value: "custom",
    label: "Agreed price",
    matches: (row) => row.customPrice != null,
  },
]

export function OpsSubscriptions() {
  const admin = useOpsAdmin()
  const [viewParam, setView] = useUrlState("view")
  const view = VIEWS.find(({ value }) => value === viewParam)?.value ?? "plans"
  const [editing, setEditing] = useState<OpsPlan | "new" | null>(null)
  const [assigning, setAssigning] = useState(false)
  const plansQuery = useQuery(OPS_PLANS, { context: opsAuthContext() })
  const restaurantsQuery = useQuery(OPS_SUBSCRIPTIONS, {
    context: opsAuthContext(),
    fetchPolicy: "cache-and-network",
  })
  useOpsAuthError(plansQuery.error)
  const plans = plansQuery.data?.platformSubscriptionPlans ?? []
  const subscriptions =
    restaurantsQuery.data?.platformRestaurantSubscriptions ?? []
  const restaurantsOn = (planId: string) =>
    subscriptions.filter(
      (row) => row.plan.id === planId && row.status !== "CANCELLED"
    ).length

  return (
    <>
      <OpsHeader
        title="Subscriptions"
        description="Plans, what each one includes, and who is on them."
      >
        {admin && (
          <>
            <Button variant="outline" onClick={() => setAssigning(true)}>
              Assign a plan
            </Button>
            <Button onClick={() => setEditing("new")}>
              <PlusIcon data-icon="inline-start" />
              Add plan
            </Button>
          </>
        )}
      </OpsHeader>
      <section className="content-region mx-5 mb-8 flex min-h-[calc(100svh-11rem)] min-w-0 flex-1 flex-col overflow-hidden bg-card lg:mx-8">
        <div
          role="group"
          aria-label="Subscriptions view"
          className="flex shrink-0 gap-6 overflow-x-auto border-b border-border/70 px-4"
        >
          {VIEWS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={view === item.value}
              onClick={() =>
                setView(item.value === "plans" ? null : item.value)
              }
              className="shrink-0 border-b-2 border-transparent px-1 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-secondary aria-pressed:text-foreground"
            >
              {item.label}
            </button>
          ))}
        </div>
        {view === "restaurants" ? (
          <RestaurantsTable
            rows={subscriptions}
            loading={restaurantsQuery.loading && !restaurantsQuery.data}
            failed={Boolean(restaurantsQuery.error) && !restaurantsQuery.data}
            onRefresh={() => restaurantsQuery.refetch()}
          />
        ) : plansQuery.loading && !plansQuery.data ? (
          <LoadingState label="plans" />
        ) : plansQuery.error && !plansQuery.data ? (
          <ErrorState
            title="Couldn’t load subscriptions."
            onRetry={() => plansQuery.refetch()}
          />
        ) : plans.length === 0 ? (
          <EmptyState
            title="No plans yet."
            description="Add a plan before you put restaurants on one."
            action={
              admin ? (
                <Button size="lg" onClick={() => setEditing("new")}>
                  Add plan
                </Button>
              ) : null
            }
          />
        ) : view === "features" ? (
          <OpsFeatureGrid
            plans={plans}
            restaurantsOn={restaurantsOn}
            canEdit={admin}
          />
        ) : (
          <PlansTable
            plans={plans}
            restaurantsOn={restaurantsOn}
            onEdit={admin ? setEditing : undefined}
            onRefresh={() => plansQuery.refetch()}
          />
        )}
      </section>
      {editing && (
        <OpsPlanForm
          plan={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await plansQuery.refetch()
          }}
        />
      )}
      {assigning && (
        <OpsAssignPlan
          onClose={() => setAssigning(false)}
          onSaved={async () => {
            setAssigning(false)
            await restaurantsQuery.refetch()
          }}
        />
      )}
    </>
  )
}

function PlansTable({
  plans,
  restaurantsOn,
  onEdit,
  onRefresh,
}: {
  plans: OpsPlan[]
  restaurantsOn: (planId: string) => number
  onEdit?: (plan: OpsPlan) => void
  onRefresh: () => Promise<unknown>
}) {
  const columns: DataTableColumn<OpsPlan>[] = [
    {
      id: "plan",
      header: "Plan",
      cell: (plan) => (
        <>
          <Link
            to="/ops/subscriptions/$tierId"
            params={{ tierId: plan.id }}
            search={{ tab: "analytics" }}
            className="font-medium hover:underline"
          >
            {plan.name}
          </Link>
          {plan.description && (
            <span className="block text-xs text-muted-foreground">
              {plan.description}
            </span>
          )}
        </>
      ),
    },
    {
      id: "price",
      header: "Standard price",
      cell: (plan) =>
        plan.prices.map((row) => (
          <span key={row.interval} className="block whitespace-nowrap">
            {formatMoney(row.amount)} / {INTERVAL_UNIT[row.interval]}
          </span>
        )),
    },
    {
      id: "restaurants",
      header: "Restaurants",
      cell: (plan) => restaurantsOn(plan.id),
    },
    {
      id: "status",
      header: "Status",
      cell: (plan) => (
        <span className="flex flex-wrap gap-1.5">
          <Badge variant={plan.active ? "secondary" : "outline"}>
            {plan.active ? "On sale" : "Hidden"}
          </Badge>
          {plan.isTrialPlan && <Badge variant="outline">Trial plan</Badge>}
        </span>
      ),
    },
  ]
  if (onEdit)
    columns.push({
      id: "actions",
      header: "",
      className: "text-right",
      cell: (plan) => (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Edit ${plan.name}`}
          onClick={() => onEdit(plan)}
        >
          <PencilSimpleIcon />
        </Button>
      ),
    })
  return (
    <DataTable
      mobileFeedMode="window"
      ariaLabel="Plans"
      rows={plans}
      columns={columns}
      getRowId={(plan) => plan.id}
      onRefresh={() => void onRefresh()}
    />
  )
}

function RestaurantsTable({
  rows,
  loading,
  failed,
  onRefresh,
}: {
  rows: OpsSubscription[]
  loading: boolean
  failed: boolean
  onRefresh: () => Promise<unknown>
}) {
  const [show, setShow] = useUrlState("show")
  const [search, setSearch] = useUrlState("subscriberSearch")
  const paging = useTablePagination("subscribers", 20, [10, 20, 50])
  const filter =
    SUBSCRIPTION_FILTERS.find(({ value }) => value === show) ??
    SUBSCRIPTION_FILTERS[0]
  const now = Date.now()
  const filtered = rows
    .filter((row) => filter.matches(row, now))
    .filter((row) =>
      `${row.restaurantName} ${row.billingEmail ?? ""}`
        .toLowerCase()
        .includes((search ?? "").trim().toLowerCase())
    )
  const pageIndex = Math.min(
    paging.pageIndex,
    Math.max(0, Math.ceil(filtered.length / paging.pageSize) - 1)
  )
  if (loading) return <LoadingState label="restaurants" />
  if (failed)
    return <ErrorState title="Couldn’t load restaurants." onRetry={onRefresh} />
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
    { id: "plan", header: "Plan", cell: (row) => row.plan.name },
    {
      id: "price",
      header: "Price",
      cell: (row) => (
        <>
          {priceLabel(row.price)} / {INTERVAL_UNIT[row.interval]}
          {row.customPrice && (
            <span className="block text-xs text-muted-foreground">
              Agreed: {row.customPrice.reason}
            </span>
          )}
        </>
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
      id: "next",
      header: "Next payment",
      cell: (row) =>
        row.cancelAtPeriodEnd
          ? `Ends ${formatDay(row.nextPaymentAt)}`
          : formatDay(row.nextPaymentAt),
    },
    {
      id: "pays",
      header: "Pays by",
      cell: (row) =>
        !row.billedByOvaal ? "Old Paystack plan" : row.card ? "Card" : "Link",
    },
  ]
  return (
    <>
      <div
        role="group"
        aria-label="Show"
        className="flex flex-wrap gap-2 px-4 pt-4"
      >
        {SUBSCRIPTION_FILTERS.map((item) => (
          <Button
            key={item.value}
            size="sm"
            variant={item === filter ? "secondary" : "outline"}
            aria-pressed={item === filter}
            onClick={() => {
              setShow(item.value === "all" ? null : item.value)
              paging.resetPage()
            }}
          >
            {item.label} ({rows.filter((row) => item.matches(row, now)).length})
          </Button>
        ))}
      </div>
      <DataTable
        mobileFeedMode="window"
        ariaLabel="Restaurants on plans"
        rows={filtered.slice(
          paging.windowStart(pageIndex),
          (pageIndex + 1) * paging.pageSize
        )}
        columns={columns}
        getRowId={(row) => row.id}
        onRefresh={() => void onRefresh()}
        search={{
          value: search ?? "",
          onChange: (value) => {
            setSearch(value || null)
            paging.resetPage()
          },
          placeholder: "Search restaurants",
        }}
        pagination={{ ...paging, pageIndex, totalCount: filtered.length }}
        emptyState={
          rows.length === 0
            ? "No restaurants are on a plan yet."
            : "No restaurants match."
        }
      />
    </>
  )
}
