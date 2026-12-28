import { cn } from "@/lib/utils"
import { NO_FILTER } from "@/features/guest/allergies"
import type { MenuFilter } from "@/features/guest/allergies"
import { codeLabel } from "@/features/guest/labels"

/** Chips that narrow the menu to a diet, or hide what the guest is allergic to. */
export function DietFilter({
  diets,
  hasAllergies,
  filter,
  onChange,
}: {
  diets: string[]
  hasAllergies: boolean
  filter: MenuFilter
  onChange: (filter: MenuFilter) => void
}) {
  if (diets.length === 0 && !hasAllergies) return null
  const chip = (label: string, on: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition",
        on
          ? "border-guest-accent bg-guest-accent text-guest-on-accent"
          : "border-neutral-200 text-neutral-700"
      )}
    >
      {label}
    </button>
  )
  return (
    <div className="mt-5">
      <div
        role="group"
        aria-label="Filter the menu"
        className="guest-scroll-row -mx-5 flex gap-2 overflow-x-auto px-5 pb-1"
      >
        {hasAllergies
          ? chip("Hide my allergens", filter.hideAllergens, () =>
              onChange({ ...filter, hideAllergens: !filter.hideAllergens })
            )
          : null}
        {diets.map((code) =>
          chip(codeLabel(code), filter.diets.includes(code), () =>
            onChange({
              ...filter,
              diets: filter.diets.includes(code)
                ? filter.diets.filter((other) => other !== code)
                : [...filter.diets, code],
            })
          )
        )}
      </div>
      {filter.diets.length > 0 || filter.hideAllergens ? (
        <p role="status" className="mt-2 text-sm text-neutral-600">
          {filter.diets.length > 0
            ? `Showing what the restaurant marks as ${filter.diets.map((code) => codeLabel(code).toLowerCase()).join(" and ")}. `
            : null}
          {filter.hideAllergens
            ? "Items nobody has checked still show, so ask staff about those. "
            : null}
          <button
            type="button"
            onClick={() => onChange(NO_FILTER)}
            className="font-semibold underline underline-offset-4"
          >
            Show everything
          </button>
        </p>
      ) : null}
    </div>
  )
}
