import { Input } from "@/components/ui/input"
import type {
  CountValues,
  ShiftStockItem,
} from "@/features/inventory/stock-take"

/**
 * One row per stock item: name, unit and a count. Kept as a plain list so a
 * cashier can tab straight down it at the end of a busy shift.
 */
export function StockCountFields({
  title,
  description,
  items,
  values,
  onChange,
  idPrefix,
  placeholder,
}: {
  title: string
  description: string
  items: ShiftStockItem[]
  values: CountValues
  onChange: (values: CountValues) => void
  idPrefix: string
  placeholder?: string
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">{title}</legend>
      <p className="text-xs leading-5 text-muted-foreground">{description}</p>
      <ul className="divide-y divide-border/70 rounded-lg border border-border/70">
        {items.map((item) => {
          const id = `${idPrefix}-${item.id}`
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <label htmlFor={id} className="min-w-0 text-sm">
                <span className="block truncate font-medium">{item.name}</span>
              </label>
              <span className="flex shrink-0 items-center gap-2">
                <Input
                  id={id}
                  inputMode="decimal"
                  className="w-28 text-right tabular-nums"
                  placeholder={placeholder}
                  value={values[item.id] ?? ""}
                  onChange={(event) =>
                    onChange({ ...values, [item.id]: event.target.value })
                  }
                  aria-label={`${item.name} (${item.unit})`}
                />
                <span className="w-8 text-xs text-muted-foreground">
                  {item.unit}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
