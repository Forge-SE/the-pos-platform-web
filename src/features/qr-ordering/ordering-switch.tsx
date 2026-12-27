import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { NO_AREA, areasOf } from "./floor-model"
import { SET_TABLE_ORDERING } from "./operations"

export interface OrderingTable {
  id: string
  area: string | null
  active: boolean
  orderingPaused?: boolean
}

export const takesOrders = (table: OrderingTable) =>
  table.active && !table.orderingPaused

/** Stops or restarts phone ordering at these tables, together. */
export function OrderingSwitch({
  label,
  tables,
  className,
}: {
  label: string
  tables: OrderingTable[]
  className?: string
}) {
  const [save, { loading }] = useMutation(SET_TABLE_ORDERING, {
    // The floor plan holds the same tables under another type.
    update: (cache, { data }) => {
      for (const point of data?.setTableOrdering ?? []) {
        cache.modify({
          id: cache.identify({ __typename: "FloorTable", id: point.id }),
          fields: {
            active: () => point.active,
            orderingPaused: () => point.orderingPaused ?? false,
          },
        })
      }
    },
  })
  async function set(enabled: boolean) {
    try {
      await save({
        variables: { ids: tables.map((table) => table.id), enabled },
      })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not change phone ordering."),
        status: "error",
      })
    }
  }
  return (
    <Switch
      aria-label={label}
      checked={tables.every(takesOrders)}
      disabled={loading}
      onCheckedChange={(enabled) => void set(enabled)}
      className={className}
    />
  )
}

/** One switch for a whole area. */
export function AreaOrdering({
  area,
  tables,
}: {
  area: string
  tables: OrderingTable[]
}) {
  const { t } = useLanguage()
  const name = area === NO_AREA ? t("Main floor") : area
  const on = tables.filter(takesOrders).length
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border/70 px-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {t("Phone ordering")} · {name}
        </p>
        <p className="text-xs text-muted-foreground">
          {on === tables.length
            ? t("On at every table")
            : on === 0
              ? t("Off. Guests can still see the menu and pay.")
              : `${t("On at")} ${on} / ${tables.length} ${t("tables")}`}
        </p>
      </div>
      <OrderingSwitch
        label={`${t("Phone ordering")}, ${name}`}
        tables={tables}
      />
    </div>
  )
}

export function AreasOrdering({ tables }: { tables: OrderingTable[] }) {
  const areas = areasOf(tables)
  if (!areas.some((area) => area !== NO_AREA)) return null
  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-2">
      {areas.map((area) => (
        <AreaOrdering
          key={area}
          area={area}
          tables={tables.filter((table) => (table.area ?? NO_AREA) === area)}
        />
      ))}
    </div>
  )
}
