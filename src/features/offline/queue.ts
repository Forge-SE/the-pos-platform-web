import { getAccessTokenProfile } from "@/lib/auth-token"

const QUEUE_KEY = "pos.offline-queue"
const DEVICE_KEY = "pos.device-id"
const MENU_KEY = "pos.menu-cache"
export const OFFLINE_QUEUE_EVENT = "pos-offline-queue"

export type QueuedOrder = {
  idempotencyKey: string
  paymentKey: string
  userId: string
  deviceId: string
  createdOfflineAt: string
  shiftId: string
  input: Record<string, unknown>
  amount: number
  status: "queued" | "conflict" | "waiting"
  error?: string
}

export function deviceId() {
  const existing = localStorage.getItem(DEVICE_KEY)
  if (existing) return existing
  const created = crypto.randomUUID()
  localStorage.setItem(DEVICE_KEY, created)
  return created
}

export function readQueue(): QueuedOrder[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]")
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function writeQueue(items: QueuedOrder[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items))
  window.dispatchEvent(new Event(OFFLINE_QUEUE_EVENT))
}

export function enqueueOrder(item: QueuedOrder) {
  const items = readQueue().filter(
    (current) => current.idempotencyKey !== item.idempotencyKey
  )
  items.push(item)
  writeQueue(items)
}

export function updateQueued(
  idempotencyKey: string,
  patch: Partial<QueuedOrder>
) {
  writeQueue(
    readQueue().map((item) =>
      item.idempotencyKey === idempotencyKey ? { ...item, ...patch } : item
    )
  )
}

export function removeQueued(idempotencyKey: string) {
  writeQueue(
    readQueue().filter((item) => item.idempotencyKey !== idempotencyKey)
  )
}

/**
 * The menu snapshot is kept per restaurant, so a till that signs in to another
 * restaurant never shows the previous one's dishes while its menu loads.
 */
function menuKey() {
  const restaurantId = getAccessTokenProfile()?.restaurantId
  return restaurantId ? `${MENU_KEY}:${restaurantId}` : null
}

export function writeMenuCache(value: unknown) {
  const key = menuKey()
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify(value))
    // Older builds kept one snapshot for every restaurant on the device.
    localStorage.removeItem(MENU_KEY)
  } catch {
    // A full or blocked storage only costs the instant first paint.
  }
}

export function readMenuCache<T>() {
  const key = menuKey()
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
