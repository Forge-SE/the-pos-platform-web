/**
 * Offline sign-in.
 *
 * After a person signs in online with their PIN, this till keeps their session
 * tokens encrypted with a key derived from that PIN. When the network is down,
 * the same PIN decrypts them and the app runs on them as usual; the first
 * request after the connection returns refreshes the session, and the server
 * checks the person again then. Nothing here grants access the server has not
 * already granted, and no PIN is stored.
 *
 * Limits, because a four-digit PIN is easy to guess:
 * - five wrong PINs offline remove that person's saved sign-in from the till;
 * - a saved sign-in ends when its refresh token expires;
 * - owners are never saved: their session can change payouts and staff.
 */

import type { AuthSessionTokens } from "@/lib/auth-token"

const CREDENTIALS_KEY = "pos.offline-credentials"
const RESTAURANT_KEY = "pos.offline-restaurant"
const ITERATIONS = 310_000
export const MAX_OFFLINE_ATTEMPTS = 5

export interface OfflineProfile {
  id: string
  name: string
  role: string
  avatarUrl?: string | null
  pinSet: boolean
}

export interface OfflineRestaurant {
  code: string
  restaurantId: string
  restaurantName: string
  profiles: OfflineProfile[]
}

interface StoredCredential {
  userId: string
  restaurantId: string
  salt: string
  iv: string
  ciphertext: string
  expiresAt: number
  failedAttempts: number
}

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  return window.btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(window.atob(text), (char) => char.charCodeAt(0))
}

function tokenExpiry(token: string): number | null {
  try {
    const encoded = token.split(".")[1]
    if (!encoded) return null
    const payload = JSON.parse(
      window.atob(encoded.replace(/-/g, "+").replace(/_/g, "/"))
    ) as { exp?: number }
    return payload.exp ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

function readAll(): StoredCredential[] {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(CREDENTIALS_KEY) ?? "[]"
    ) as unknown
    return Array.isArray(parsed) ? (parsed as StoredCredential[]) : []
  } catch {
    return []
  }
}

function writeAll(items: StoredCredential[]) {
  try {
    window.localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(items))
  } catch {
    // Without storage the till simply cannot sign in offline.
  }
}

function usable(item: StoredCredential) {
  return item.expiresAt > Date.now()
}

async function keyFromPin(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"]
  )
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

export function offlineSignInSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof crypto !== "undefined" &&
    Boolean(crypto.subtle)
  )
}

/** Save a person's session for offline sign-in after an online PIN sign-in. */
export async function saveOfflineCredential(input: {
  userId: string
  restaurantId: string
  role: string
  pin: string
  tokens: AuthSessionTokens
}): Promise<void> {
  if (!offlineSignInSupported()) return
  const others = readAll().filter(
    (item) => item.userId !== input.userId && usable(item)
  )
  const expiresAt = tokenExpiry(input.tokens.refreshToken)
  if (input.role === "OWNER" || !expiresAt) {
    writeAll(others)
    return
  }
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await keyFromPin(input.pin, salt)
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(input.tokens))
  )
  writeAll([
    ...others,
    {
      userId: input.userId,
      restaurantId: input.restaurantId,
      salt: toBase64(salt),
      iv: toBase64(iv),
      ciphertext: toBase64(ciphertext),
      expiresAt,
      failedAttempts: 0,
    },
  ])
}

export function hasOfflineCredential(userId: string): boolean {
  return readAll().some((item) => item.userId === userId && usable(item))
}

export type OfflineSignInResult =
  | { ok: true; tokens: AuthSessionTokens }
  | { ok: false; reason: "missing" | "wrong-pin" | "locked" }

/** Try a PIN against this till's saved sign-in for one person. */
export async function signInOffline(
  userId: string,
  pin: string
): Promise<OfflineSignInResult> {
  const items = readAll().filter(usable)
  const item = items.find((candidate) => candidate.userId === userId)
  if (!item || !offlineSignInSupported())
    return { ok: false, reason: "missing" }
  try {
    const key = await keyFromPin(pin, fromBase64(item.salt))
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(item.iv) },
      key,
      fromBase64(item.ciphertext)
    )
    const tokens = JSON.parse(
      new TextDecoder().decode(plain)
    ) as AuthSessionTokens
    writeAll(
      items.map((current) =>
        current.userId === userId ? { ...current, failedAttempts: 0 } : current
      )
    )
    return { ok: true, tokens }
  } catch {
    const failedAttempts = item.failedAttempts + 1
    if (failedAttempts >= MAX_OFFLINE_ATTEMPTS) {
      writeAll(items.filter((current) => current.userId !== userId))
      return { ok: false, reason: "locked" }
    }
    writeAll(
      items.map((current) =>
        current.userId === userId ? { ...current, failedAttempts } : current
      )
    )
    return { ok: false, reason: "wrong-pin" }
  }
}

/** Remember the staff directory so the profile list can be shown offline. */
export function saveOfflineRestaurant(restaurant: OfflineRestaurant) {
  try {
    window.localStorage.setItem(RESTAURANT_KEY, JSON.stringify(restaurant))
  } catch {
    // Offline sign-in then needs one more online visit first.
  }
}

/** The saved restaurant for this code, listing only people who can sign in offline. */
export function offlineRestaurantFor(code: string): OfflineRestaurant | null {
  try {
    const raw = window.localStorage.getItem(RESTAURANT_KEY)
    if (!raw) return null
    const restaurant = JSON.parse(raw) as OfflineRestaurant
    if (restaurant.code.toUpperCase() !== code.toUpperCase()) return null
    const profiles = restaurant.profiles.filter((profile) =>
      hasOfflineCredential(profile.id)
    )
    return profiles.length ? { ...restaurant, profiles } : null
  } catch {
    return null
  }
}
