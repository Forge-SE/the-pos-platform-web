import { useState } from "react"
import { PlusIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { formatMoney } from "@/features/menu/model"
import { uiAction } from "@/lib/analytics/ui-actions"

interface Option {
  id: string
  name: string
  priceDelta: number
  active: boolean
}

interface Group {
  id: string
  name: string
  minSelections: number
  maxSelections: number
  options: Option[]
}

/** The chosen option ids in each group. */
export type Selection = Record<string, string[]>

/** More than this and the buttons are harder to scan than the dialog. */
const MAX_QUICK_OPTIONS = 10

export function hasQuickOptions(groups: Group[]) {
  const count = groups.reduce((sum, group) => sum + group.options.length, 0)
  return count > 0 && count <= MAX_QUICK_OPTIONS
}

/** A choice of exactly one starts on its first option; the rest start empty. */
export function startingSelection(groups: Group[]): Selection {
  return Object.fromEntries(
    groups.map((group) => [
      group.id,
      group.minSelections >= 1 && group.maxSelections <= 1 && group.options[0]
        ? [group.options[0].id]
        : [],
    ])
  )
}

export function toggleOption(
  group: Group,
  chosen: string[],
  optionId: string
): string[] {
  if (chosen.includes(optionId))
    // A required choice of one is changed, never left empty.
    return group.maxSelections <= 1 && group.minSelections >= 1
      ? chosen
      : chosen.filter((id) => id !== optionId)
  if (group.maxSelections <= 1) return [optionId]
  return chosen.length >= group.maxSelections ? chosen : [...chosen, optionId]
}

/** What is still offered, in case the menu changed after it was chosen. */
function stillOffered(groups: Group[], selection: Selection): Selection {
  return Object.fromEntries(
    groups.map((group) => [
      group.id,
      (selection[group.id] ?? [])
        .filter((id) =>
          group.options.some((option) => option.id === id && option.active)
        )
        .slice(0, group.maxSelections),
    ])
  )
}

function priceChange(amount: number) {
  if (amount === 0) return ""
  return ` ${amount > 0 ? "+" : "−"}${formatMoney(Math.abs(amount))}`
}

/** A dish's options as buttons on its tile: one tap each, then add. */
export function QuickOptions({
  item,
  onAdd,
  onMore,
}: {
  item: { name: string; price: number; modifierGroups: Group[] }
  onAdd: (optionIds: string[]) => void
  /** Opens the full dialog with what is chosen so far. */
  onMore: (selection: Selection) => void
}) {
  const { t } = useLanguage()
  const groups = item.modifierGroups
  const [selection, setSelection] = useState(() => startingSelection(groups))
  const chosen = stillOffered(groups, selection)
  const optionIds = Object.values(chosen).flat()
  const price = groups
    .flatMap((group) => group.options)
    .filter((option) => optionIds.includes(option.id))
    .reduce((sum, option) => sum + option.priceDelta, item.price)
  const missing = groups.find(
    (group) => chosen[group.id].length < group.minSelections
  )

  return (
    <>
      {groups.map((group) => {
        const full =
          group.maxSelections > 1 &&
          chosen[group.id].length >= group.maxSelections
        return (
          <div
            key={group.id}
            role="group"
            aria-label={`${item.name}: ${group.name}`}
          >
            <p className="text-xs font-medium text-muted-foreground">
              {group.name}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {group.options
                .filter((option) => option.active)
                .map((option) => {
                  const on = chosen[group.id].includes(option.id)
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={on}
                      disabled={full && !on}
                      onClick={() =>
                        setSelection({
                          ...chosen,
                          [group.id]: toggleOption(
                            group,
                            chosen[group.id],
                            option.id
                          ),
                        })
                      }
                      className={`min-h-11 rounded-xl border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40 ${on ? "border-secondary bg-secondary text-secondary-foreground" : "border-border bg-card"}`}
                    >
                      {option.name}
                      <span className="text-xs tabular-nums">
                        {priceChange(option.priceDelta)}
                      </span>
                    </button>
                  )
                })}
            </div>
          </div>
        )
      })}
      <Button
        className="h-11 w-full px-5"
        disabled={Boolean(missing)}
        onClick={() => {
          onAdd(optionIds)
          setSelection(startingSelection(groups))
        }}
        {...uiAction("item_added_to_order")}
      >
        {missing ? (
          `${t("Choose")}: ${missing.name}`
        ) : (
          <>
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            {t("Add to order")}{" "}
            <span className="tabular-nums">{formatMoney(price)}</span>
          </>
        )}
      </Button>
      <Button
        variant="ghost"
        className="-mt-1 h-11 w-full text-sm"
        onClick={() => onMore(chosen)}
        {...uiAction("menu_item_opened")}
      >
        {t("Add with a kitchen note")}
      </Button>
    </>
  )
}
