import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

export interface CategoryPause {
  off?: boolean
  /** When it comes back by itself. Null: until someone turns it on. */
  offUntil?: string | null
}

/** A screen can stay open past the time, so the clock is checked here too. */
export function isOff(category: CategoryPause | undefined, now = Date.now()) {
  return Boolean(
    category?.off &&
    (!category.offUntil || new Date(category.offUntil).getTime() > now)
  )
}

/** "17:00" today, "Mon 09:00" on another day. */
export function backAt(offUntil: string, now = Date.now()) {
  const date = new Date(offUntil)
  const today = date.toDateString() === new Date(now).toDateString()
  return date.toLocaleString(undefined, {
    ...(today ? {} : { weekday: "short" }),
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** The next time the clock shows this, today or tomorrow. */
export function nextAt(time: string, now = new Date()) {
  const [hours, minutes] = time.split(":").map(Number)
  const date = new Date(now)
  date.setHours(hours, minutes, 0, 0)
  if (date <= now) date.setDate(date.getDate() + 1)
  return date
}

export const SET_CATEGORY_OFF: TypedDocumentNode<
  {
    setMenuCategoryOff: { id: string; off: boolean; offUntil: string | null }
  },
  { categoryId: string; off: boolean; until?: string | null }
> = gql`
  mutation SetMenuCategoryOff(
    $categoryId: ID!
    $off: Boolean!
    $until: DateTime
  ) {
    setMenuCategoryOff(categoryId: $categoryId, off: $off, until: $until) {
      id
      off
      offUntil
    }
  }
`

/** Small enough to poll: keeps an open till up to date with what is off. */
export const CATEGORY_PAUSES: TypedDocumentNode<{
  menuCategories: Array<{ id: string; off: boolean; offUntil: string | null }>
}> = gql`
  query CategoryPauses {
    menuCategories {
      id
      off
      offUntil
    }
  }
`
