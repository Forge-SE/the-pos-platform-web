import { cn } from "@/lib/utils"
import { useGuestLanguage } from "@/features/guest/guest-language"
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
  const { t } = useGuestLanguage()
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
        aria-label={t("Filter the menu")}
        className="guest-scroll-row -mx-5 flex gap-2 overflow-x-auto px-5 pb-1"
      >
        {hasAllergies
          ? chip(t("Hide my allergens"), filter.hideAllergens, () =>
              onChange({ ...filter, hideAllergens: !filter.hideAllergens })
            )
          : null}
        {diets.map((code) =>
          chip(t(codeLabel(code)), filter.diets.includes(code), () =>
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
            ? `${t("Showing what the restaurant marks as {diets}.", {
                diets: filter.diets
                  .map((code) => t(codeLabel(code)).toLowerCase())
                  .join(` ${t("and")} `),
              })} `
            : null}
          {filter.hideAllergens
            ? `${t("Items nobody has checked still show, so ask staff about those.")} `
            : null}
          <button
            type="button"
            onClick={() => onChange(NO_FILTER)}
            className="font-semibold underline underline-offset-4"
          >
            {t("Show everything")}
          </button>
        </p>
      ) : null}
    </div>
  )
}
