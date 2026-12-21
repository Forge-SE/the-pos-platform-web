import { useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { sortTables } from "@/features/qr-ordering/floor-model"
import { FLOOR_TABLES } from "@/features/qr-ordering/operations"

const NO_TABLE = "none"

/** Optional: puts a dine-in order on a table. Hidden until tables exist. */
export function TablePicker({
  value,
  onChange,
  online,
}: {
  value: string | null
  onChange: (tableId: string | null) => void
  online: boolean
}) {
  const { t } = useLanguage()
  const { data } = useQuery(FLOOR_TABLES, { fetchPolicy: "cache-and-network" })
  const tables = sortTables(data?.floorTables ?? [])
  if (!tables.length) return null
  const nameOf = (table: { label: string; area: string | null }) =>
    table.area ? `${table.label} · ${table.area}` : table.label
  const chosen = tables.find(({ id }) => id === value)

  return (
    <div className="mt-3">
      <Select
        value={value ?? NO_TABLE}
        onValueChange={(next) => onChange(next === NO_TABLE ? null : next)}
      >
        <SelectTrigger
          className="h-11 w-full"
          aria-label={t("Table (optional)")}
        >
          <SelectValue>
            {chosen
              ? nameOf(chosen)
              : t(value ? "Choose the table again" : "Table (optional)")}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TABLE} className="min-h-11">
            {t("No table")}
          </SelectItem>
          {tables.map((table) => (
            <SelectItem key={table.id} value={table.id} className="min-h-11">
              {nameOf(table)}
              {table.visit && ` (${t("in use")})`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!online && value && (
        <p className="mt-2 text-xs text-muted-foreground">
          {t(
            "Offline: the order keeps the table's name, but the table won't show as in use."
          )}
        </p>
      )}
    </div>
  )
}
