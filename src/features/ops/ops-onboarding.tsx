import { useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { CheckCircleIcon, CircleIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"

import { ErrorState } from "@/components/content-state"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import type { DataTableColumn } from "@/components/ui/data-table"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { StatusBadge } from "@/components/ui/status-badge"
import { Textarea } from "@/components/ui/textarea"
import { mutationMessage } from "@/features/menu/model"
import { formatWhen } from "@/features/ops/ops-model"
import { OpsDrawer } from "@/features/ops/ops-overlays"
import { OpsHeader } from "@/features/ops/ops-shell"
import { useOpsAuthError } from "@/features/ops/use-ops-auth-error"
import { formatDay } from "@/features/subscriptions/model"
import { opsAuthContext } from "@/lib/ops-token"
import { useTablePagination } from "@/lib/table-state"
import { useUrlState } from "@/lib/url-state"

/** Keep these in step with ONBOARDING_STEPS on the server, which decides them. */
const STEPS = {
  SIGNED: { label: "Signed", meaning: "Their Ovaal account was created." },
  PAID: {
    label: "Paid",
    meaning: "Their first subscription payment. Free trials don’t count.",
  },
  MENU_LOADED: {
    label: "Menu loaded",
    meaning: "They have at least one item on their menu.",
  },
  STAFF_ADDED: {
    label: "Staff added",
    meaning: "Someone besides the owner was added.",
  },
  PAYSTACK_CONNECTED: {
    label: "Paystack connected",
    meaning: "Their own live Paystack key is connected. Test keys don’t count.",
  },
  HARDWARE_READY: {
    label: "Hardware ready",
    meaning: "Ticked here by the ops team.",
  },
  FIRST_LIVE_ORDER: {
    label: "First live order",
    meaning:
      "Their first order that wasn’t cancelled. Practice orders count unless they are cancelled.",
  },
  SEVEN_DAYS_ACTIVE: {
    label: "7 days active",
    meaning:
      "Orders on 7 different business days. They don’t have to be in a row.",
  },
} as const
type StepKey = keyof typeof STEPS
const STEP_LIST = Object.entries(STEPS) as Array<
  [StepKey, (typeof STEPS)[StepKey]]
>

export interface RestaurantOnboarding {
  restaurantId: string
  name: string
  steps: Array<{ key: StepKey; doneAt: string | null }>
  waitingOn: StepKey | null
  waitingSince: string | null
  waitingDays: number | null
  activeDays: number
  hardwareReadyBy: string | null
  notes: Array<{
    id: string
    body: string
    authorName: string | null
    createdAt: string
  }>
}

const ONBOARDING_QUERY: TypedDocumentNode<{
  platformOnboarding: {
    goal: number
    onboardedCount: number
    restaurants: RestaurantOnboarding[]
  }
}> = gql`
  query PlatformOnboarding {
    platformOnboarding {
      goal
      onboardedCount
      restaurants {
        restaurantId
        name
        steps {
          key
          doneAt
        }
        waitingOn
        waitingSince
        waitingDays
        activeDays
        hardwareReadyBy
        notes {
          id
          body
          authorName
          createdAt
        }
      }
    }
  }
`

const SET_HARDWARE_READY = gql`
  mutation PlatformSetHardwareReady($restaurantId: ID!, $ready: Boolean!) {
    platformSetHardwareReady(restaurantId: $restaurantId, ready: $ready)
  }
`

const ADD_NOTE = gql`
  mutation PlatformAddOnboardingNote($restaurantId: ID!, $body: String!) {
    platformAddOnboardingNote(restaurantId: $restaurantId, body: $body) {
      id
    }
  }
`

const FILTERS: Record<string, string> = {
  all: "All restaurants",
  waiting: "Not finished",
  done: "Fully onboarded",
  ...Object.fromEntries(
    STEP_LIST.slice(1).map(([key, { label }]) => [key, `Stuck on: ${label}`])
  ),
}

function matches(row: RestaurantOnboarding, filter: string) {
  if (filter === "all") return true
  if (filter === "waiting") return row.waitingOn !== null
  if (filter === "done") return row.waitingOn === null
  return row.waitingOn === filter
}

function daysLabel(days: number) {
  if (days === 0) return "Less than a day"
  return days === 1 ? "1 day" : `${days} days`
}

export function OpsOnboarding() {
  const [show, setShow] = useUrlState("show")
  const [search, setSearch] = useUrlState("onboardingSearch")
  const [openId, setOpenId] = useState<string | null>(null)
  const paging = useTablePagination("onboarding", 20, [10, 20, 50])
  const { data, loading, error, refetch } = useQuery(ONBOARDING_QUERY, {
    context: opsAuthContext(),
    fetchPolicy: "cache-and-network",
  })
  useOpsAuthError(error)
  const overview = data?.platformOnboarding
  const all = overview?.restaurants ?? []
  const filter = show && show in FILTERS ? show : "all"
  const term = (search ?? "").trim().toLowerCase()
  const rows = all.filter(
    (row) => matches(row, filter) && row.name.toLowerCase().includes(term)
  )
  const pageIndex = Math.min(
    paging.pageIndex,
    Math.max(0, Math.ceil(rows.length / paging.pageSize) - 1)
  )
  const open = all.find((row) => row.restaurantId === openId)

  const columns: DataTableColumn<RestaurantOnboarding>[] = [
    {
      id: "restaurant",
      header: "Restaurant",
      mobileRole: "identity",
      cell: (row) => (
        <button
          type="button"
          aria-haspopup="dialog"
          className="text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => setOpenId(row.restaurantId)}
        >
          {row.name}
        </button>
      ),
    },
    {
      id: "waitingOn",
      header: "Status",
      mobileRole: "status",
      cell: (row) =>
        row.waitingOn ? (
          <StatusBadge tone="warning">
            Stuck on: {STEPS[row.waitingOn].label}
          </StatusBadge>
        ) : (
          <StatusBadge tone="success">Fully onboarded</StatusBadge>
        ),
    },
    {
      id: "waitingDays",
      header: "For",
      mobileRole: "meta",
      cell: (row) =>
        row.waitingDays === null ? "—" : daysLabel(row.waitingDays),
    },
    {
      id: "steps",
      header: "Steps done",
      mobileRole: "detail",
      cell: (row) => (
        <span className="flex items-center gap-3">
          <span className="tabular-nums">
            {row.steps.filter(({ doneAt }) => doneAt).length} of{" "}
            {row.steps.length}
          </span>
          <span aria-hidden className="flex gap-1">
            {row.steps.map(({ key, doneAt }) => (
              <span
                key={key}
                title={STEPS[key].label}
                className={`h-2 w-4 rounded-full ${doneAt ? "bg-chart-4" : "bg-muted-foreground/25"}`}
              />
            ))}
          </span>
        </span>
      ),
    },
    {
      id: "note",
      header: "Latest note",
      mobileRole: "detail",
      cell: (row) => (
        <span className="block max-w-64 truncate text-muted-foreground">
          {row.notes.length > 0 ? row.notes[0].body : "—"}
        </span>
      ),
    },
  ]

  return (
    <>
      <OpsHeader
        title="Onboarding"
        description="Where each restaurant is between signing and going live, and who is stuck."
      />
      <section className="content-region mx-4 mb-8 flex min-w-0 flex-1 flex-col overflow-hidden rounded-md bg-card lg:mx-8">
        {overview && (
          <Goal count={overview.onboardedCount} goal={overview.goal} />
        )}
        <DataTable
          mobileFeedMode="window"
          mobileFeedKey={`${filter}:${term}`}
          ariaLabel="Onboarding"
          rows={rows.slice(
            paging.windowStart(pageIndex),
            (pageIndex + 1) * paging.pageSize
          )}
          columns={columns}
          getRowId={(row) => row.restaurantId}
          onRefresh={() => void refetch()}
          isLoading={loading && !data}
          errorState={
            error && !data ? (
              <ErrorState
                title="Couldn’t load onboarding."
                onRetry={() => refetch()}
              />
            ) : undefined
          }
          search={{
            value: search ?? "",
            onChange: (value) => {
              setSearch(value || null)
              paging.resetPage()
            },
            placeholder: "Search restaurants",
          }}
          filters={
            <Select
              value={filter}
              onValueChange={(value) => {
                setShow(value === "all" ? null : value)
                paging.resetPage()
              }}
            >
              <SelectTrigger className="w-60" aria-label="Show">
                <SelectValue>{(value: string) => FILTERS[value]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {Object.entries(FILTERS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
          pagination={{ ...paging, pageIndex, totalCount: rows.length }}
          emptyState={
            all.length === 0 ? "No restaurants yet." : "No restaurants match."
          }
        />
      </section>
      {open && (
        <OnboardingDrawer
          key={open.restaurantId}
          row={open}
          onClose={() => setOpenId(null)}
          onChanged={() => refetch()}
        />
      )}
    </>
  )
}

function Goal({ count, goal }: { count: number; goal: number }) {
  const percent = Math.min(100, Math.floor((count / goal) * 100))
  return (
    <div className="px-4 pt-4">
      <p className="text-sm font-medium">
        <span className="text-2xl font-semibold tracking-[-0.03em]">
          {count}
        </span>{" "}
        of {goal} restaurants fully onboarded
      </p>
      <div
        role="progressbar"
        aria-label="Restaurants fully onboarded"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${count} of ${goal}`}
        className="mt-3 h-2 max-w-xl overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-chart-4"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        Fully onboarded means all eight steps are done. Stuck is the first step
        not done, counted from when the steps before it were finished. Suspended
        restaurants are left out.
      </p>
      <details className="mt-1 text-sm leading-6 text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">
          What each step means
        </summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {STEP_LIST.map(([key, { label, meaning }]) => (
            <li key={key}>
              <span className="font-medium text-foreground">{label}.</span>{" "}
              {meaning}
            </li>
          ))}
        </ol>
      </details>
    </div>
  )
}

function OnboardingDrawer({
  row,
  onClose,
  onChanged,
}: {
  row: RestaurantOnboarding
  onClose: () => void
  onChanged: () => Promise<unknown>
}) {
  const context = opsAuthContext()
  const [note, setNote] = useState("")
  const [failure, setFailure] = useState<string | null>(null)
  const [setReady, settingReady] = useMutation(SET_HARDWARE_READY, { context })
  const [addNote, addingNote] = useMutation(ADD_NOTE, { context })
  const { restaurantId } = row

  async function save(action: () => Promise<unknown>) {
    setFailure(null)
    try {
      await action()
      await onChanged()
    } catch (error) {
      setFailure(mutationMessage(error, "That didn’t save. Try again."))
    }
  }

  return (
    <OpsDrawer
      open
      onOpenChange={(next) => !next && onClose()}
      title={row.name}
      description={
        row.waitingOn && row.waitingDays !== null
          ? `Stuck on: ${STEPS[row.waitingOn].label}. ${daysLabel(row.waitingDays)}, since ${formatDay(row.waitingSince)}.`
          : "Fully onboarded."
      }
    >
      {failure && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {failure}
        </p>
      )}
      <ol aria-label="Steps" className="divide-y divide-border/70">
        {row.steps.map(({ key, doneAt }) => (
          <li key={key} className="flex min-h-14 items-center gap-3 py-2">
            {doneAt ? (
              <CheckCircleIcon
                aria-hidden
                weight="fill"
                className="size-5 shrink-0 text-chart-4"
              />
            ) : (
              <CircleIcon
                aria-hidden
                className="size-5 shrink-0 text-muted-foreground"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{STEPS[key].label}</p>
              <p className="text-xs text-muted-foreground">
                {doneAt ? formatDay(doneAt) : "Not done"}
                {key === "HARDWARE_READY" &&
                  doneAt &&
                  row.hardwareReadyBy &&
                  `, by ${row.hardwareReadyBy}`}
                {key === "SEVEN_DAYS_ACTIVE" &&
                  !doneAt &&
                  `, ${row.activeDays} of 7 days`}
              </p>
            </div>
            {key === "HARDWARE_READY" && (
              <Button
                size="sm"
                variant="outline"
                aria-label={doneAt ? "Undo hardware ready" : undefined}
                disabled={settingReady.loading}
                onClick={() =>
                  void save(() =>
                    setReady({ variables: { restaurantId, ready: !doneAt } })
                  )
                }
              >
                {doneAt ? "Undo" : "Mark ready"}
              </Button>
            )}
          </li>
        ))}
      </ol>
      <Link
        to="/ops/restaurants/$restaurantId"
        params={{ restaurantId }}
        search={{ tab: "general" }}
        className="mt-3 inline-block text-sm font-medium underline"
      >
        Open restaurant
      </Link>

      <h3 className="mt-6 text-sm font-semibold">Notes</h3>
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void save(async () => {
            await addNote({ variables: { restaurantId, body: note } })
            setNote("")
          })
        }}
      >
        <Field>
          <FieldLabel htmlFor="onboarding-note">New note</FieldLabel>
          <Textarea
            id="onboarding-note"
            value={note}
            maxLength={1000}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <Button type="submit" disabled={addingNote.loading || !note.trim()}>
          Add note
        </Button>
      </form>
      {row.notes.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No notes yet.</p>
      ) : (
        <ul aria-label="Notes" className="mt-4 space-y-4">
          {row.notes.map((item) => (
            <li key={item.id} className="text-sm">
              <p className="break-words whitespace-pre-wrap">{item.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {item.authorName ?? "Ops"}, {formatWhen(item.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </OpsDrawer>
  )
}
