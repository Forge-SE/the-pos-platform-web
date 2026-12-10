import { gql } from "@apollo/client"

import { amount } from "./model"

export type InventoryModel = "OFF" | "ORDER_LINKED" | "SHIFT_COUNT"

export const INVENTORY_MODEL_OPTIONS: ReadonlyArray<{
  value: InventoryModel
  label: string
  description: string
}> = [
  {
    value: "SHIFT_COUNT",
    label: "Count stock every shift",
    description:
      "Take stock when a shift opens and again before it closes. Orders never touch stock. Usage per shift and per day comes from the counts.",
  },
  {
    value: "ORDER_LINKED",
    label: "Track stock with meal recipes",
    description:
      "Each order reserves the ingredients in its meal recipe and uses them when the kitchen starts preparing it.",
  },
  {
    value: "OFF",
    label: "Don’t track stock",
    description:
      "No counts at shift close and no stock on orders. You can still record deliveries and counts by hand.",
  },
]

export const INVENTORY_MODEL_QUERY = gql`
  query RestaurantInventoryModel {
    restaurant {
      id
      inventoryModel
    }
  }
`

export const SET_INVENTORY_MODEL = gql`
  mutation SetInventoryModel($model: InventoryModel!) {
    setInventoryModel(model: $model) {
      id
      inventoryModel
    }
  }
`

export const SHIFT_STOCK_SHEET = gql`
  query ShiftStockSheet {
    shiftStockSheet {
      inventoryModel
      shiftOpen
      items {
        id
        name
        unit
        carriedForward
      }
    }
  }
`

export const STOCK_USAGE_REPORT = gql`
  query StockUsageReport($from: DateTime!, $to: DateTime!) {
    stockUsageReport(from: $from, to: $to) {
      days {
        businessDate
        shiftCount
        lines {
          stockItemId
          name
          unit
          opening
          received
          wasted
          closing
          usage
        }
      }
      shifts {
        shiftId
        businessDate
        openedAt
        closedAt
        countedByName
        lines {
          stockItemId
          name
          unit
          opening
          received
          wasted
          closing
          usage
        }
      }
    }
  }
`

export interface ShiftStockItem {
  id: string
  name: string
  unit: string
  carriedForward: number | null
}

export interface ShiftStockSheet {
  inventoryModel: InventoryModel
  shiftOpen: boolean
  items: ShiftStockItem[]
}

export interface StockUsageLine {
  stockItemId: string
  name: string
  unit: string
  opening: number
  received: number
  wasted: number
  closing: number
  usage: number
}

export interface StockUsageReport {
  days: Array<{
    businessDate: string
    shiftCount: number
    lines: StockUsageLine[]
  }>
  shifts: Array<{
    shiftId: string
    businessDate: string
    openedAt: string
    closedAt: string | null
    countedByName: string | null
    lines: StockUsageLine[]
  }>
}

export type CountValues = Record<string, string | undefined>
export type CountLine = { stockItemId: string; quantity: number }

/** Opening values start from what was carried forward. */
export function openingValues(items: ShiftStockItem[]): CountValues {
  return Object.fromEntries(
    items.map((item) => [item.id, String(item.carriedForward ?? 0)])
  )
}

/**
 * Only opening counts the person changed are sent; the rest carry forward on
 * the server, so a quick "looks right" open stays quick.
 */
export function openingLines(items: ShiftStockItem[], values: CountValues) {
  const lines: CountLine[] = []
  const invalid: string[] = []
  for (const item of items) {
    const raw = values[item.id]?.trim() ?? ""
    const parsed = amount(raw)
    if (parsed === undefined) {
      invalid.push(item.name)
      continue
    }
    if (parsed !== (item.carriedForward ?? 0))
      lines.push({ stockItemId: item.id, quantity: parsed })
  }
  return { lines, invalid }
}

/** A closing count needs every item, so nothing is assumed. */
export function closingLines(items: ShiftStockItem[], values: CountValues) {
  const lines: CountLine[] = []
  const missing: string[] = []
  const invalid: string[] = []
  for (const item of items) {
    const raw = values[item.id]?.trim() ?? ""
    if (!raw) {
      missing.push(item.name)
      continue
    }
    const parsed = amount(raw)
    if (parsed === undefined) invalid.push(item.name)
    else lines.push({ stockItemId: item.id, quantity: parsed })
  }
  return { lines, missing, invalid }
}

/** Calendar range for the report: the last `days` business dates up to today. */
export function reportRange(days: number, now = new Date()) {
  const to = new Date(now)
  to.setHours(23, 59, 59, 999)
  const from = new Date(to)
  from.setDate(from.getDate() - days)
  return { from: from.toISOString(), to: to.toISOString() }
}
