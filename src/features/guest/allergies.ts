import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import { guestText, inEnglish } from "@/features/guest/guest-language"
import type { Translate } from "@/features/guest/guest-language"
import { codeLabel } from "@/features/guest/labels"
import type { GuestMenuItem } from "@/features/guest/operations"

export interface ItemDiet {
  /** Null when nobody at the restaurant has checked. Empty means checked, with none. */
  allergens: string[] | null
  dietaryTags: string[]
}

/**
 * Apart from GUEST_MENU so an older API still serves the menu. Read without the
 * cache: this menu has no id, so it would replace the full one.
 */
export const GUEST_MENU_DIET: TypedDocumentNode<
  { guestMenu: { items: ({ id: string } & ItemDiet)[] } },
  { slug: string }
> = gql`
  query GuestMenuDiet($slug: String!) {
    guestMenu(slug: $slug) {
      items {
        id
        allergens
        dietaryTags
      }
    }
  }
`

export const ASK_STAFF = guestText("Ask staff about allergens")

export interface AllergyWarning {
  text: string
  /** The item has something the guest is allergic to, not just nobody knowing. */
  contains: boolean
}

const contains = (codes: string[], t: Translate) =>
  t("Contains {allergens}", {
    allergens: codes.map((code) => t(codeLabel(code)).toLowerCase()).join(", "),
  })

/**
 * What to tell a guest with saved allergies about an item. Null only when the
 * restaurant has checked it and it has none of theirs: anything unknown warns.
 */
export function allergyWarning(
  diet: ItemDiet | undefined,
  allergies: string[],
  t: Translate = inEnglish
): AllergyWarning | null {
  if (allergies.length === 0) return null
  if (!diet?.allergens) return { text: t(ASK_STAFF), contains: false }
  const found = diet.allergens.filter((code) => allergies.includes(code))
  return found.length > 0 ? { text: contains(found, t), contains: true } : null
}

/** The line on the item itself, for every guest. */
export function allergenLine(
  diet: ItemDiet | undefined,
  t: Translate = inEnglish
) {
  if (!diet?.allergens) return t(ASK_STAFF)
  if (diet.allergens.length === 0)
    return t("The restaurant lists no common allergens in this.")
  return contains(diet.allergens, t)
}

export interface MenuFilter {
  diets: string[]
  /** Hides what has the guest's allergens. What nobody has checked still shows. */
  hideAllergens: boolean
}

export const NO_FILTER: MenuFilter = { diets: [], hideAllergens: false }

/** Adds each item's allergens and warning, and leaves out what the guest filtered. */
export function withDiet(
  items: GuestMenuItem[],
  diets: Map<string, ItemDiet>,
  allergies: string[],
  filter: MenuFilter,
  t: Translate = inEnglish
): GuestMenuItem[] {
  return items.flatMap((item) => {
    const diet = diets.get(item.id)
    const warning = allergyWarning(diet, allergies, t)
    if (filter.hideAllergens && warning?.contains) return []
    if (!filter.diets.every((code) => diet?.dietaryTags.includes(code)))
      return []
    return [{ ...item, diet, allergyWarning: warning }]
  })
}

/**
 * What can be offered with one tap, unasked: nothing a guest with allergies
 * would need to check first, and nothing at all if we can't read their note.
 */
export function safeToOffer(
  items: GuestMenuItem[],
  allergyNotes?: string | null
) {
  return allergyNotes ? [] : items.filter((item) => !item.allergyWarning)
}

/** The diets worth offering: ones at least one item on this menu suits. */
export function dietsOn(diets: Map<string, ItemDiet>) {
  return [
    ...new Set([...diets.values()].flatMap(({ dietaryTags }) => dietaryTags)),
  ].sort((a, b) => codeLabel(a).localeCompare(codeLabel(b)))
}
