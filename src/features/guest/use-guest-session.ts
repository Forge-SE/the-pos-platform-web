import { useEffect, useState } from "react"

import {
  GUEST_SESSION_CHANGED_EVENT,
  readGuestSession,
} from "@/features/guest/guest-session"
import type { GuestSession } from "@/features/guest/guest-session"

/** The signed-in guest, kept in step across tabs and sign-in/out. */
export function useGuestSession(): GuestSession | null {
  const [session, setSession] = useState(readGuestSession)
  useEffect(() => {
    const sync = () => setSession(readGuestSession())
    window.addEventListener(GUEST_SESSION_CHANGED_EVENT, sync)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener(GUEST_SESSION_CHANGED_EVENT, sync)
      window.removeEventListener("storage", sync)
    }
  }, [])
  return session
}

/** Idempotency key for one checkout attempt: reused on retry, fresh after success. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID()
}

const tokenKey = (slug: string) => `ovaal.guest.point.${slug}`

/** Remembers the scanned QR token so the Paystack return page can link back. */
export function rememberPointToken(slug: string, token: string | undefined) {
  try {
    if (token) window.sessionStorage.setItem(tokenKey(slug), token)
  } catch {
    // Storage unavailable; the guest can rescan the code.
  }
}

const billKey = (slug: string) => `ovaal.guest.bill.${slug}`

/** Remembers a printed bill's code, for the same reason. */
export function rememberBill(slug: string, code: string) {
  try {
    window.sessionStorage.setItem(billKey(slug), code)
  } catch {
    // Storage unavailable; the guest can scan the bill again.
  }
}

export function recallBill(slug: string): string | undefined {
  try {
    return window.sessionStorage.getItem(billKey(slug)) ?? undefined
  } catch {
    return undefined
  }
}

const ROUND_KEY = "ovaal.guest.round-dismissed"

/** Remembers that the guest said "not now" to repeating this order. */
export function dismissRound(orderId: string) {
  try {
    window.sessionStorage.setItem(ROUND_KEY, orderId)
  } catch {
    // Storage unavailable; the guest is asked again if they reload.
  }
}

export function isRoundDismissed(orderId: string): boolean {
  try {
    return window.sessionStorage.getItem(ROUND_KEY) === orderId
  } catch {
    return false
  }
}

export function recallPointToken(slug: string): string | undefined {
  try {
    return window.sessionStorage.getItem(tokenKey(slug)) ?? undefined
  } catch {
    return undefined
  }
}
