import { gql } from "@apollo/client"

import { cedisToPesewas } from "@/features/menu/model"
import type { MenuManagementData } from "@/features/menu/model"
import { getValidAccessToken, refreshAccessToken } from "@/lib/auth-session"
import { graphqlUrl } from "@/lib/graphql-url"

export const MENU_IMPORT_SETTINGS = gql`
  query MenuImportSettings {
    menuImportSettings {
      pdfAndPhoto
      maxItems
    }
  }
`

export const IMPORT_MENU_ITEMS = gql`
  mutation ImportMenuItems($items: [MenuImportItemInput!]!) {
    importMenuItems(items: $items) {
      created
      updated
      unchanged
    }
  }
`

export interface MenuImportSettingsData {
  menuImportSettings: { pdfAndPhoto: boolean; maxItems: number }
}

export interface ImportResult {
  created: number
  updated: number
  unchanged: number
}

export interface MenuProposal {
  source: "SPREADSHEET" | "PDF" | "PHOTO"
  notes: string[]
  items: Array<{
    category: string
    name: string
    description: string | null
    price: number | null
    modifierGroups: Array<{
      name: string
      minSelections: number
      maxSelections: number
      options: Array<{ name: string; priceDelta: number }>
    }>
    problems: string[]
  }>
}

/** An item being reviewed. Amounts stay as typed until they are saved. */
export interface DraftItem {
  key: string
  category: string
  name: string
  description: string
  price: string
  groups: DraftGroup[]
  problems: string[]
}

export interface DraftGroup {
  key: string
  name: string
  min: string
  max: string
  options: Array<{ key: string; name: string; price: string }>
}

const SHEET_TYPES = ".csv,.xlsx"
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const MAX_FILE_BYTES = 10 * 1024 * 1024
const LONGEST_PHOTO_SIDE = 2400

export function acceptedFiles(pdfAndPhoto: boolean) {
  return pdfAndPhoto
    ? `${SHEET_TYPES},.pdf,image/jpeg,image/png,image/webp`
    : SHEET_TYPES
}

let nextKey = 0
export const draftKey = () => `draft-${(nextKey += 1)}`

const cedis = (pesewas: number) => (pesewas / 100).toFixed(2)

export function toDrafts(proposal: MenuProposal): DraftItem[] {
  return proposal.items.map((item) => ({
    key: draftKey(),
    category: item.category,
    name: item.name,
    description: item.description ?? "",
    price: item.price === null ? "" : cedis(item.price),
    problems: item.problems,
    groups: item.modifierGroups.map((group) => ({
      key: draftKey(),
      name: group.name,
      min: String(group.minSelections),
      max: String(group.maxSelections),
      options: group.options.map((option) => ({
        key: draftKey(),
        name: option.name,
        price: option.priceDelta === 0 ? "" : cedis(option.priceDelta),
      })),
    })),
  }))
}

/** How the server compares names too: capitals and extra spaces don't count. */
export function nameKey(value: string) {
  return value.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase()
}

const placeKey = (category: string, name: string) =>
  `${nameKey(category)}\n${nameKey(name)}`

function repeated(names: string[]) {
  return new Set(names.map(nameKey)).size !== names.length
}

function groupProblem(group: DraftGroup) {
  if (!group.name.trim()) return "Name every choice group."
  if (group.options.length === 0)
    return "Each choice group needs at least one choice."
  if (group.options.some((option) => !option.name.trim()))
    return "Name every choice."
  if (repeated(group.options.map((option) => option.name)))
    return "A choice group lists the same choice twice."
  if (
    group.options.some(
      (option) =>
        option.price.trim() && cedisToPesewas(option.price, true) === null
    )
  )
    return "Check the choice prices."
  const min = Number(group.min || "x")
  const max = Number(group.max || "x")
  if (
    !Number.isInteger(min) ||
    !Number.isInteger(max) ||
    min < 0 ||
    max < 1 ||
    min > max ||
    min > group.options.length
  )
    return "Check how many choices customers can pick."
  return null
}

export interface Review {
  /** Must be fixed before saving. */
  errors: string[]
  /** The item on the menu this one will update, if any. */
  match: { price: number; category: string } | null
  newCategory: boolean
}

/**
 * Checks every draft and finds the menu item each one updates: same name in
 * the same category, otherwise the only item of that name when the import
 * lists it once too. The server decides again, by the same rule, on saving.
 */
export function reviewDrafts(
  drafts: DraftItem[],
  menu: Pick<MenuManagementData, "menuCategories" | "menuItems">
): Review[] {
  const categories = new Map(
    menu.menuCategories.map((category) => [category.id, category.name])
  )
  const known = new Set([...categories.values()].map(nameKey))
  const byPlace = new Map<string, Review["match"]>()
  const byName = new Map<string, Array<Review["match"]>>()
  // Items on sale win over switched-off copies, as on the server.
  for (const item of [...menu.menuItems].sort(
    (a, b) => Number(b.active) - Number(a.active)
  )) {
    const match = {
      price: item.price,
      category: categories.get(item.categoryId) ?? "",
    }
    const place = placeKey(match.category, item.name)
    if (!byPlace.has(place)) byPlace.set(place, match)
    byName.set(nameKey(item.name), [
      ...(byName.get(nameKey(item.name)) ?? []),
      match,
    ])
  }
  const places = new Map<string, number>()
  const names = new Map<string, number>()
  for (const draft of drafts) {
    const place = placeKey(draft.category, draft.name)
    places.set(place, (places.get(place) ?? 0) + 1)
    names.set(nameKey(draft.name), (names.get(nameKey(draft.name)) ?? 0) + 1)
  }

  return drafts.map((draft) => {
    const name = nameKey(draft.name)
    const place = placeKey(draft.category, draft.name)
    const errors: string[] = []
    if (!draft.category.trim()) errors.push("Choose a category.")
    if (!name) errors.push("Enter the item name.")
    if (cedisToPesewas(draft.price) === null)
      errors.push("Enter the price in cedis, such as 45.00.")
    if (name && (places.get(place) ?? 0) > 1)
      errors.push("This item is listed twice in the same category.")
    if (repeated(draft.groups.map((group) => group.name)))
      errors.push("Two choice groups have the same name.")
    for (const group of draft.groups) {
      const problem = groupProblem(group)
      if (problem && !errors.includes(problem)) errors.push(problem)
    }
    const sameName = byName.get(name) ?? []
    return {
      errors,
      match:
        byPlace.get(place) ??
        (sameName.length === 1 && names.get(name) === 1 ? sameName[0] : null),
      newCategory:
        Boolean(draft.category.trim()) && !known.has(nameKey(draft.category)),
    }
  })
}

/** What the file reader noticed, minus anything the live checks already say. */
export function readingNotes(draft: DraftItem) {
  const priced = cedisToPesewas(draft.price) !== null
  return draft.problems.filter(
    (problem) =>
      problem !== "Choose a category." &&
      problem !== "Enter the item name." &&
      problem !== "Enter the price." &&
      !(priced && problem.startsWith("Check the price:"))
  )
}

/** Call only once every draft has passed `reviewDrafts`. */
export function toImportItems(drafts: DraftItem[]) {
  return drafts.map((draft) => ({
    category: draft.category.trim(),
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    price: cedisToPesewas(draft.price) ?? 0,
    modifierGroups: draft.groups.map((group) => ({
      name: group.name.trim(),
      minSelections: Number(group.min),
      maxSelections: Number(group.max),
      options: group.options.map((option) => ({
        name: option.name.trim(),
        priceDelta: option.price.trim()
          ? (cedisToPesewas(option.price, true) ?? 0)
          : 0,
      })),
    })),
  }))
}

/** Phone photos are often over the limit, so they are made smaller first. */
async function shrinkPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size < 1024 * 1024) return file
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    })
    const scale = Math.min(
      1,
      LONGEST_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height)
    )
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas
      .getContext("2d")
      ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const smaller = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88)
    )
    return smaller && smaller.size < file.size ? smaller : file
  } catch {
    return file
  }
}

export function importEndpoint() {
  const url = new URL(graphqlUrl, window.location.origin)
  url.pathname = url.pathname.replace(/\/graphql\/?$/, "") + "/menu-import/read"
  return url.toString()
}

/** Sends the file to be read. Nothing is saved until the review is confirmed. */
export async function readMenuFile(
  file: File,
  signal: AbortSignal
): Promise<MenuProposal> {
  const body = await shrinkPhoto(file)
  if (body.size > MAX_FILE_BYTES)
    throw new Error("That file is too large. Use one of 10 MB or less.")
  if (file.type.startsWith("image/") && body.size > MAX_PHOTO_BYTES)
    throw new Error("Use a photo of 5 MB or less.")

  const send = async (token: string | null) => {
    try {
      return await fetch(importEndpoint(), {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body,
        signal,
      })
    } catch (error) {
      if (signal.aborted) throw error
      throw new Error(
        "Could not reach the server. Check your connection and try again."
      )
    }
  }
  let response = await send(await getValidAccessToken())
  if (response.status === 401) {
    const refreshed = await refreshAccessToken()
    if (refreshed) response = await send(refreshed)
  }
  const answer = (await response.json().catch(() => null)) as
    (MenuProposal & { error?: { message?: string } }) | null
  if (!response.ok || !answer)
    throw new Error(
      answer?.error?.message ?? "The menu couldn’t be read. Try again."
    )
  return answer
}
