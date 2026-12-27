import { useChangeCount } from "@/components/motion/motion-value"
import { useState } from "react"
import type { CSSProperties } from "react"
import {
  BellRingingIcon,
  CallBellIcon,
  CheckCircleIcon,
  CookingPotIcon,
  DeviceMobileSlashIcon,
  HandCoinsIcon,
  ReceiptIcon,
  UsersIcon,
} from "@phosphor-icons/react"
import type { Icon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { useUrlState } from "@/lib/url-state"
import {
  MIN_SQUARE,
  NO_AREA,
  areasOf,
  requestsFor,
  sortTables,
  tableState,
  usedBounds,
} from "./floor-model"
import type { TableState } from "./floor-model"
import { formatPesewas } from "./labels"
import type { FloorTable, ServiceRequest } from "./operations"
import { AreaOrdering, takesOrders } from "./ordering-switch"
import { TableDetails } from "./table-details"

const REQUEST_TONE = "border-primary bg-primary/15 text-foreground"

const STATE: Record<
  TableState,
  { label: string; icon: Icon | null; tone: string }
> = {
  WAITER: { label: "Waiter", icon: BellRingingIcon, tone: REQUEST_TONE },
  BILL: { label: "Bill", icon: ReceiptIcon, tone: REQUEST_TONE },
  CASH: { label: "Cash", icon: HandCoinsIcon, tone: REQUEST_TONE },
  READY: {
    label: "Ready",
    icon: CallBellIcon,
    tone: "border-sky-500/60 bg-sky-500/15 text-sky-800 dark:text-sky-200",
  },
  COOKING: {
    label: "Cooking",
    icon: CookingPotIcon,
    tone: "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
  OPEN: {
    label: "Open",
    icon: UsersIcon,
    tone: "border-foreground/30 bg-muted text-foreground",
  },
  PAID: {
    label: "Paid",
    icon: CheckCircleIcon,
    tone: "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  FREE: {
    label: "Free",
    icon: null,
    tone: "border-dashed border-border text-muted-foreground",
  },
}

/** A request nobody has picked up is the loudest thing on the floor. */
const UNANSWERED = "border-primary bg-primary text-primary-foreground"

const MAX_SQUARE = 56

/** "12m" or "1h 5m": how long guests have been seated, short enough for a table. */
export function seatedFor(openedAt: string, now: number) {
  const minutes = Math.max(
    0,
    Math.floor((now - new Date(openedAt).getTime()) / 60_000)
  )
  return minutes < 60
    ? `${minutes}m`
    : `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

export function FloorView({
  tables,
  requests,
  now,
  changes,
  canPause = false,
}: {
  tables: FloorTable[]
  requests: ServiceRequest[]
  now: number
  /** Goes up whenever a table changes, so open details reload. */
  changes: number
  /** Whether this person may stop phone ordering at tables. */
  canPause?: boolean
}) {
  const { t } = useLanguage()
  const [chosenArea, setArea] = useState<string | null>(null)
  // In the address, so an alert can open one table.
  const [selectedId, setSelectedId] = useUrlState("table")
  const selected = tables.find((table) => table.id === selectedId)
  const areas = areasOf(tables)
  const area =
    chosenArea !== null && areas.includes(chosenArea)
      ? chosenArea
      : selected
        ? (selected.area ?? NO_AREA)
        : areas[0]
  const here = sortTables(
    tables.filter((table) => (table.area ?? NO_AREA) === area)
  )
  const placed = here.flatMap((table) =>
    table.placement ? [{ table, place: table.placement }] : []
  )
  const unplaced = here.filter((table) => !table.placement)
  const bounds = usedBounds(placed.map(({ place }) => place))
  const unansweredIn = (name: string) =>
    tables.filter(
      (table) =>
        (table.area ?? NO_AREA) === name &&
        requestsFor(table.id, requests).some(({ status }) => status === "OPEN")
    ).length

  return (
    <div className="mt-4">
      {areas.length > 1 && (
        <MobileTabs
          label={t("Areas")}
          value={area}
          onChange={setArea}
          items={areas.map((name) => ({
            id: name,
            label: name === NO_AREA ? t("Main floor") : name,
            count: unansweredIn(name) || undefined,
          }))}
        />
      )}
      {canPause && (
        <div className="mt-3">
          <AreaOrdering area={area} tables={here} />
        </div>
      )}
      {placed.length > 0 && (
        <div className="content-region mt-3 overflow-x-auto rounded-md p-3">
          <div
            role="group"
            aria-label={t("Floor plan")}
            className="relative mx-auto"
            style={{
              minWidth: bounds.columns * MIN_SQUARE,
              maxWidth: bounds.columns * MAX_SQUARE,
              aspectRatio: `${bounds.columns} / ${bounds.rows}`,
            }}
          >
            {placed.map(({ table, place }) => (
              <TableButton
                key={table.id}
                table={table}
                requests={requests}
                now={now}
                onSelect={() => setSelectedId(table.id)}
                className={`absolute ${place.shape === "ROUND" ? "rounded-full" : "rounded-xl"}`}
                style={{
                  left: `calc(${((place.x - bounds.x) / bounds.columns) * 100}% + 2px)`,
                  top: `calc(${((place.y - bounds.y) / bounds.rows) * 100}% + 2px)`,
                  width: `calc(${(place.width / bounds.columns) * 100}% - 4px)`,
                  height: `calc(${(place.height / bounds.rows) * 100}% - 4px)`,
                }}
              />
            ))}
          </div>
        </div>
      )}
      {unplaced.length > 0 && (
        <section className="mt-4" aria-label={t("Not on the floor plan yet")}>
          {placed.length > 0 && (
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">
              {t("Not on the floor plan yet")}
            </h2>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
            {unplaced.map((table) => (
              <TableButton
                key={table.id}
                table={table}
                requests={requests}
                now={now}
                onSelect={() => setSelectedId(table.id)}
                className="min-h-24 rounded-xl"
              />
            ))}
          </div>
        </section>
      )}
      <TableDetails
        table={selected}
        requests={selected ? requestsFor(selected.id, requests) : []}
        now={now}
        changes={changes}
        canPause={canPause}
        onClose={() => {
          // Stay in the area a linked table was in.
          setArea(area)
          setSelectedId(null)
        }}
      />
    </div>
  )
}

function TableButton({
  table,
  requests,
  now,
  onSelect,
  className,
  style,
}: {
  table: FloorTable
  requests: ServiceRequest[]
  now: number
  onSelect: () => void
  className: string
  style?: CSSProperties
}) {
  const { t } = useLanguage()
  const { state, unanswered } = tableState(table, requests)
  const { label, icon: StateIcon, tone } = STATE[state]
  const visit = table.visit
  const owed =
    visit && visit.remaining > 0 ? formatPesewas(visit.remaining) : null
  const time = visit ? seatedFor(visit.openedAt, now) : null
  const changes = useChangeCount(state)
  // A two-square table only has room for its name and state.
  const compact = table.placement !== null && table.placement.height < 3
  return (
    <button
      type="button"
      onClick={onSelect}
      data-state={state}
      // The visible text is cut down to fit; this says it in full.
      aria-label={[
        table.label,
        t(label),
        time,
        owed && `${owed} ${t("to pay")}`,
        !takesOrders(table) && t("QR ordering is off"),
      ]
        .filter(Boolean)
        .join(", ")}
      style={style}
      className={`relative flex flex-col items-center justify-center overflow-hidden border-2 px-0.5 text-center leading-tight transition-[background-color,border-color,color] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none ${unanswered ? UNANSWERED : tone} ${className}`}
    >
      {!takesOrders(table) && (
        <DeviceMobileSlashIcon
          aria-hidden="true"
          className="absolute top-1 right-1 size-3 opacity-80"
        />
      )}
      {unanswered && (
        <span
          aria-hidden="true"
          className="motion-attention absolute inset-0.5 rounded-[inherit] border-2 border-current"
        />
      )}
      <span className="max-w-full truncate text-xs font-semibold sm:text-sm">
        {table.label}
      </span>
      <span
        key={changes}
        className="flex max-w-full items-center gap-0.5 text-[0.6875rem] font-medium sm:gap-1"
      >
        {StateIcon && (
          <StateIcon
            aria-hidden="true"
            className={`size-3 shrink-0 sm:size-3.5 ${changes > 0 ? "motion-bump" : ""}`}
          />
        )}
        <span className="truncate">{t(label)}</span>
      </span>
      {time && !compact && (
        <span className="max-w-full truncate text-[0.6875rem] tabular-nums opacity-80">
          {time}
        </span>
      )}
      {owed && !compact && (
        <span className="max-w-full truncate text-[0.6875rem] font-medium tabular-nums">
          {owed}
        </span>
      )}
    </button>
  )
}
