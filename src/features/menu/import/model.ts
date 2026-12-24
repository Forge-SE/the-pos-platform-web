import { gql } from "@apollo/client"

import { cedisToPesewas } from "@/features/menu/model"
import type { MenuManagementData, ModifierGroup } from "@/features/menu/model"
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
      options: Array<{ name: string; priceDelta: number | null }>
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
  options: DraftOption[]
}

export interface DraftOption {
  key: string
  name: string
  /** Blank means no extra charge, unless `unread`. */
  price: string
  /** The file's price wasn't clear, so someone has to type one. */
  unread?: boolean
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
        price: option.priceDelta ? cedis(option.priceDelta) : "",
        unread: option.priceDelta === null,
      })),
    })),
  }))
}

/** How the server compares names too: capitals and extra spaces don't count. */
export function nameKey(value: string) {
  return cleaned(value).toLowerCase()
}

const placeKey = (category: string, name: string) =>
  `${nameKey(category)}\n${nameKey(name)}`

function repeated(names: string[]) {
  return new Set(names.map(nameKey)).size !== names.length
}

/** The same limits the server checks when saving. */
const LIMITS = {
  category: 120,
  item: 160,
  description: 1000,
  group: 120,
  option: 120,
  groups: 10,
  options: 30,
  pesewas: 10_000_000,
}

/** Text as the server will store it. */
const cleaned = (value: string) =>
  value
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim()

/** A spreadsheet would run such text as a formula if the menu is exported. */
const looksLikeFormula = (value: string) => /^[=+\-@]/.test(cleaned(value))
const tooLong = (value: string, max: number) => cleaned(value).length > max

/** Pesewas, or null when it still has to be filled in or corrected. */
export function optionPrice(option: DraftOption) {
  if (!option.price.trim()) return option.unread ? null : 0
  const amount = cedisToPesewas(option.price, true)
  return amount === null || Math.abs(amount) > LIMITS.pesewas ? null : amount
}

function groupProblems(group: DraftGroup) {
  const { options } = group
  const min = Number(group.min.trim() || "x")
  const max = Number(group.max.trim() || "x")
  const problems: Array<[boolean, string]> = [
    [!cleaned(group.name), "Name every choice group."],
    [
      tooLong(group.name, LIMITS.group),
      "A choice group name is longer than 120 characters.",
    ],
    [
      looksLikeFormula(group.name),
      "A choice group name can’t start with =, +, - or @.",
    ],
    [options.length === 0, "Each choice group needs at least one choice."],
    [
      options.length > LIMITS.options,
      "A choice group can have up to 30 choices.",
    ],
    [options.some(({ name }) => !cleaned(name)), "Name every choice."],
    [
      options.some(({ name }) => tooLong(name, LIMITS.option)),
      "A choice name is longer than 120 characters.",
    ],
    [
      options.some(({ name }) => looksLikeFormula(name)),
      "A choice name can’t start with =, +, - or @.",
    ],
    [
      repeated(options.map(({ name }) => name)),
      "A choice group lists the same choice twice.",
    ],
    [
      options.some((option) => optionPrice(option) === null),
      "Enter the extra price of each choice in cedis, or 0 if it’s free.",
    ],
    [
      !Number.isInteger(min) ||
        !Number.isInteger(max) ||
        min < 0 ||
        max < 1 ||
        max > LIMITS.options ||
        min > max ||
        min > options.length,
      "Check how many choices customers can pick.",
    ],
  ]
  return problems.filter(([wrong]) => wrong).map(([, problem]) => problem)
}

function itemProblems(draft: DraftItem) {
  const price = cedisToPesewas(draft.price)
  const problems: Array<[boolean, string]> = [
    [!cleaned(draft.category), "Choose a category."],
    [
      tooLong(draft.category, LIMITS.category),
      "The category is longer than 120 characters.",
    ],
    [
      looksLikeFormula(draft.category),
      "The category can’t start with =, +, - or @.",
    ],
    [!cleaned(draft.name), "Enter the item name."],
    [
      tooLong(draft.name, LIMITS.item),
      "The item name is longer than 160 characters.",
    ],
    [
      looksLikeFormula(draft.name),
      "The item name can’t start with =, +, - or @.",
    ],
    [
      tooLong(draft.description, LIMITS.description),
      "The description is longer than 1000 characters.",
    ],
    [
      looksLikeFormula(draft.description),
      "The description can’t start with =, +, - or @.",
    ],
    [price === null, "Enter the price in cedis, such as 45.00."],
    [(price ?? 0) > LIMITS.pesewas, "The price is too high."],
    [
      draft.groups.length > LIMITS.groups,
      "An item can have up to 10 choice groups.",
    ],
    [
      repeated(draft.groups.map((group) => group.name)),
      "Two choice groups have the same name.",
    ],
  ]
  return [
    ...new Set([
      ...problems.filter(([wrong]) => wrong).map(([, problem]) => problem),
      ...draft.groups.flatMap(groupProblems),
    ]),
  ]
}

/**
 * Choices on the item now that saving will switch off, as "Size: Medium".
 * The file's list replaces a group of the same name; other groups are kept.
 */
function choicesSwitchedOff(draft: DraftItem, current: ModifierGroup[]) {
  return draft.groups.flatMap((group) => {
    const listed = new Map(
      group.options.map((option) => [nameKey(option.name), optionPrice(option)])
    )
    const sameName = current
      .filter(({ name }) => nameKey(name) === nameKey(group.name))
      .map((existing) => ({
        ...existing,
        options: existing.options.filter(({ active }) => active),
      }))
    const unchanged = sameName.some(
      (existing) =>
        existing.minSelections === Number(group.min) &&
        existing.maxSelections === Number(group.max) &&
        existing.options.length === listed.size &&
        existing.options.every(
          (option) => listed.get(nameKey(option.name)) === option.priceDelta
        )
    )
    if (unchanged) return []
    const gone = sameName
      .flatMap(({ options }) => options)
      .filter(({ name }) => !listed.has(nameKey(name)))
      .map(({ name }) => name)
    return gone.length > 0
      ? [`${cleaned(group.name)}: ${[...new Set(gone)].join(", ")}`]
      : []
  })
}

interface MenuMatch {
  price: number
  category: string
  /** Hidden or off sale now; importing doesn't change that. */
  unavailable: boolean
  groupIds: string[]
}

export interface Review {
  /** Must be fixed before saving. */
  errors: string[]
  /** The item on the menu this one will update, if any. */
  match: MenuMatch | null
  newCategory: boolean
  switchedOff: string[]
}

/**
 * Checks every draft and finds the menu item each one updates: same name in
 * the same category, otherwise the only item of that name when the import
 * lists it once too. The server decides again, by the same rule, on saving.
 */
export function reviewDrafts(
  drafts: DraftItem[],
  menu: MenuManagementData
): Review[] {
  const categories = new Map(
    menu.menuCategories.map((category) => [category.id, category.name])
  )
  const known = new Set([...categories.values()].map(nameKey))
  const groups = new Map(menu.modifierGroups.map((group) => [group.id, group]))
  const byPlace = new Map<string, MenuMatch>()
  const byName = new Map<string, MenuMatch[]>()
  // Items on sale win over switched-off copies, as on the server.
  for (const item of [...menu.menuItems].sort(
    (a, b) => Number(b.active) - Number(a.active)
  )) {
    const match = {
      price: item.price,
      category: categories.get(item.categoryId) ?? "",
      unavailable: !item.active || !item.available,
      groupIds: item.modifierGroups.map(({ id }) => id),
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
    const errors = itemProblems(draft)
    if (name && (places.get(place) ?? 0) > 1)
      errors.push("This item is listed twice in the same category.")
    const sameName = byName.get(name) ?? []
    const match =
      byPlace.get(place) ??
      (sameName.length === 1 && names.get(name) === 1 ? sameName[0] : null)
    const current = (match?.groupIds ?? []).flatMap(
      (id) => groups.get(id) ?? []
    )
    return {
      errors,
      match,
      switchedOff: choicesSwitchedOff(draft, current),
      newCategory:
        Boolean(draft.category.trim()) && !known.has(nameKey(draft.category)),
    }
  })
}

/** What the file reader noticed, minus anything the live checks already say. */
export function readingNotes(draft: DraftItem) {
  const priced = cedisToPesewas(draft.price) !== null
  const choicesPriced = draft.groups.every((group) =>
    group.options.every((option) => optionPrice(option) !== null)
  )
  return draft.problems.filter(
    (problem) =>
      problem !== "Choose a category." &&
      problem !== "Enter the item name." &&
      problem !== "Enter the price." &&
      !(priced && problem.startsWith("Check the price:")) &&
      !(choicesPriced && problem.startsWith("Check the choice “"))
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
        priceDelta: optionPrice(option) ?? 0,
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

export function importEndpoint(step: "read" | "save") {
  const url = new URL(graphqlUrl, window.location.origin)
  url.pathname = `${url.pathname.replace(/\/graphql\/?$/, "")}/menu-import/${step}`
  return url.toString()
}

async function post<T>(
  step: "read" | "save",
  type: string,
  body: Blob | string,
  fallback: string,
  signal?: AbortSignal
): Promise<T> {
  const send = async (token: string | null) => {
    try {
      return await fetch(importEndpoint(step), {
        method: "POST",
        headers: {
          "Content-Type": type,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body,
        signal,
      })
    } catch (error) {
      if (signal?.aborted) throw error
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
    (T & { error?: { message?: string } }) | null
  if (!response.ok || !answer)
    throw new Error(answer?.error?.message ?? fallback)
  return answer
}

/**
 * Saves every reviewed item or none. Not a GraphQL mutation: a long menu is
 * larger than GraphQL accepts. Sending it twice doesn't add items twice.
 */
export function saveMenuItems(drafts: DraftItem[]) {
  return post<ImportResult>(
    "save",
    "application/json",
    JSON.stringify({ items: toImportItems(drafts) }),
    "The menu could not be saved. Try again."
  )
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

  return post<MenuProposal>(
    "read",
    "application/octet-stream",
    body,
    "The menu couldn’t be read. Try again.",
    signal
  )
}
