/**
 * Long enough that a shift running past midnight never loses a live order,
 * short enough that yesterday's leftovers don't crowd today's.
 */
export const STALE_AFTER_MS = 24 * 60 * 60 * 1000

/**
 * Splits active orders by when they were last touched, not when they were
 * placed, so working on a stale order brings it back to the live list.
 */
export function splitByAge<T extends { updatedAt: string }>(
  orders: T[],
  now = Date.now()
) {
  const live: T[] = []
  const stale: T[] = []
  for (const order of orders) {
    const idle = now - new Date(order.updatedAt).getTime()
    if (idle > STALE_AFTER_MS) stale.push(order)
    else live.push(order)
  }
  return { live, stale }
}
