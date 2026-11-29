import { useRef } from "react"

/**
 * Idempotency keys that survive a retry.
 *
 * The API stores each write's key with a hash of its input and replays the
 * original result when the same key and input arrive again. That only helps
 * if a retry sends the same key: a till that makes a fresh key on every tap
 * turns a lost response ("did the order go through?") into a second order or
 * a second payment.
 *
 * `keyFor(input)` returns the same key while the input is unchanged, and a new
 * one as soon as it differs. Call `reset()` once the write has succeeded, so
 * the next identical sale (two plain coffees in a row) gets its own key.
 */
export interface RetryKey {
  keyFor: (input: unknown) => string
  reset: () => void
}

export function createRetryKey(
  newKey: () => string = () => crypto.randomUUID()
): RetryKey {
  let last: { signature: string; key: string } | null = null
  return {
    keyFor(input) {
      const signature = JSON.stringify(input)
      if (last?.signature !== signature) last = { signature, key: newKey() }
      return last.key
    },
    reset() {
      last = null
    },
  }
}

export function useRetryKey(): RetryKey {
  const ref = useRef<RetryKey | null>(null)
  ref.current ??= createRetryKey()
  return ref.current
}
