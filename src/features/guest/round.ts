import { MAX_LINE_QUANTITY } from "@/features/guest/cart"
import type { NewCartLine } from "@/features/guest/cart"
import type {
  GuestMenu,
  GuestMenuItem,
  GuestRound,
} from "@/features/guest/operations"

export const DRINKS =
  /drink|beverage|cocktail|juice|smoothie|beer|wine|coffee|tea|soda/i

function chosenModifiers(item: GuestMenuItem, optionIds: string[]) {
  const chosen = item.modifierGroups.flatMap((group) =>
    group.options.filter((option) => optionIds.includes(option.id))
  )
  const complete =
    chosen.length === optionIds.length &&
    item.modifierGroups.every((group) => {
      const count = group.options.filter((option) =>
        optionIds.includes(option.id)
      ).length
      return count >= group.minSelections && count <= group.maxSelections
    })
  return complete
    ? chosen.map(({ id, name, priceDelta }) => ({ id, name, priceDelta }))
    : null
}

/**
 * The guest's last order as new cart lines at today's prices, drinks first.
 * Lines that can't be ordered the same way again are named in `missing`.
 */
export function buildRound(
  round: GuestRound,
  menu: GuestMenu
): { lines: NewCartLine[]; missing: string[] } {
  const drinkCategories = new Set(
    menu.categories
      .filter((category) => DRINKS.test(category.name))
      .map((category) => category.id)
  )
  const drinks: NewCartLine[] = []
  const food: NewCartLine[] = []
  const missing: string[] = []
  for (const line of round.lines) {
    const item = menu.items.find((entry) => entry.id === line.menuItemId)
    const modifiers =
      item?.available && !line.optionsRemoved
        ? chosenModifiers(item, line.modifierOptionIds)
        : null
    if (!item || !modifiers) {
      if (!missing.includes(line.name)) missing.push(line.name)
      continue
    }
    const list = drinkCategories.has(item.categoryId) ? drinks : food
    list.push({
      menuItemId: item.id,
      name: item.name,
      unitPrice: item.price,
      imageUrl: item.imageUrl,
      quantity: Math.min(MAX_LINE_QUANTITY, line.quantity),
      modifiers,
      notes: line.notes ?? "",
    })
  }
  return { lines: [...drinks, ...food], missing }
}

export const roundSummary = (lines: NewCartLine[]) =>
  lines.map((line) => `${line.quantity}× ${line.name}`).join(", ")
