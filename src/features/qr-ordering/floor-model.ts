import type { FloorPlacement, FloorTable, ServiceRequest } from "./operations"

/** Each area's floor, in grid squares. The API checks the same limits. */
export const FLOOR_GRID = { columns: 24, rows: 16, minSize: 2, maxSize: 8 }

/** Smallest a grid square is drawn: a two-square table is still 48px to tap. */
export const MIN_SQUARE = 24

const DEFAULT_SIZE = 3

/** What a table needs, most urgent first. */
export type TableState =
  "WAITER" | "BILL" | "CASH" | "READY" | "COOKING" | "OPEN" | "PAID" | "FREE"

const REQUEST_STATE = {
  CALL_WAITER: "WAITER",
  REQUEST_BILL: "BILL",
  CASH_PAYMENT: "CASH",
} as const

const REQUEST_ORDER = ["CALL_WAITER", "REQUEST_BILL", "CASH_PAYMENT"] as const

export function requestsFor(tableId: string, requests: ServiceRequest[]) {
  return requests
    .filter(
      (request) =>
        request.orderPointId === tableId &&
        (request.status === "OPEN" || request.status === "ACKNOWLEDGED")
    )
    .sort(
      (a, b) =>
        Number(b.status === "OPEN") - Number(a.status === "OPEN") ||
        REQUEST_ORDER.indexOf(a.kind) - REQUEST_ORDER.indexOf(b.kind)
    )
}

/** The one thing to show on the table, and whether nobody has answered it yet. */
export function tableState(
  table: FloorTable,
  requests: ServiceRequest[]
): { state: TableState; unanswered: boolean } {
  const request = requestsFor(table.id, requests).at(0)
  if (request) {
    return {
      state: REQUEST_STATE[request.kind],
      unanswered: request.status === "OPEN",
    }
  }
  const visit = table.visit
  const settle = (state: TableState) => ({ state, unanswered: false })
  if (!visit) return settle("FREE")
  if (visit.readyOrders > 0) return settle("READY")
  if (visit.waitingOrders > 0) return settle("COOKING")
  if (visit.orderCount > 0 && visit.remaining <= 0) return settle("PAID")
  return settle("OPEN")
}

/** Tables without an area share one floor, listed first. */
export const NO_AREA = ""

const byLabel = new Intl.Collator("en", { numeric: true }).compare

export function sortTables<T extends { label: string }>(tables: T[]) {
  return [...tables].sort((a, b) => byLabel(a.label, b.label))
}

export function areasOf(tables: Array<{ area: string | null }>) {
  const areas = new Set(tables.map((table) => table.area ?? NO_AREA))
  return [...areas].sort(
    (a, b) => Number(b === NO_AREA) - Number(a === NO_AREA) || byLabel(a, b)
  )
}

export function overlaps(a: FloorPlacement, b: FloorPlacement) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  )
}

const between = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

/** Keeps a table a legal size and fully on the floor. */
export function clampPlacement(placement: FloorPlacement): FloorPlacement {
  const { columns, rows, minSize, maxSize } = FLOOR_GRID
  const width = between(Math.round(placement.width), minSize, maxSize)
  const height = between(Math.round(placement.height), minSize, maxSize)
  return {
    ...placement,
    width,
    height,
    x: between(Math.round(placement.x), 0, columns - width),
    y: between(Math.round(placement.y), 0, rows - height),
  }
}

/** Grows or shrinks from the bottom-right corner; the table itself stays put. */
export function resizePlacement(
  placement: FloorPlacement,
  width: number,
  height: number
): FloorPlacement {
  return clampPlacement({
    ...placement,
    width: Math.min(width, FLOOR_GRID.columns - placement.x),
    height: Math.min(height, FLOOR_GRID.rows - placement.y),
  })
}

/** The first gap a new table fits in, leaving a square to walk through. */
export function freeSpot(taken: FloorPlacement[]): FloorPlacement {
  const spot = {
    width: DEFAULT_SIZE,
    height: DEFAULT_SIZE,
    shape: "SQUARE" as const,
  }
  for (const gap of [1, 0]) {
    for (let y = gap; y + spot.height <= FLOOR_GRID.rows; y += 1) {
      for (let x = gap; x + spot.width <= FLOOR_GRID.columns; x += 1) {
        const room = {
          ...spot,
          x: x - gap,
          y: y - gap,
          width: spot.width + gap * 2,
          height: spot.height + gap * 2,
        }
        if (!taken.some((other) => overlaps(room, other)))
          return { ...spot, x, y }
      }
    }
  }
  return { ...spot, x: 0, y: 0 }
}

/** The part of the floor in use, with a square of space around it. */
export function usedBounds(placements: FloorPlacement[]) {
  if (!placements.length)
    return { x: 0, y: 0, columns: FLOOR_GRID.columns, rows: FLOOR_GRID.rows }
  const x = Math.max(0, Math.min(...placements.map((place) => place.x)) - 1)
  const y = Math.max(0, Math.min(...placements.map((place) => place.y)) - 1)
  const right = Math.max(...placements.map((place) => place.x + place.width))
  const bottom = Math.max(...placements.map((place) => place.y + place.height))
  return {
    x,
    y,
    columns: Math.min(FLOOR_GRID.columns, right + 1) - x,
    rows: Math.min(FLOOR_GRID.rows, bottom + 1) - y,
  }
}

/** Ids of placed tables that sit on top of another in the same area. */
export function overlappingIds(
  tables: Array<Pick<FloorTable, "id" | "area" | "placement">>
) {
  const clashing = new Set<string>()
  tables.forEach((table, index) => {
    for (const other of tables.slice(index + 1)) {
      if (
        table.placement &&
        other.placement &&
        (table.area ?? NO_AREA) === (other.area ?? NO_AREA) &&
        overlaps(table.placement, other.placement)
      ) {
        clashing.add(table.id).add(other.id)
      }
    }
  })
  return clashing
}
