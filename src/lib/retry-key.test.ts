import { describe, expect, it } from "vitest"

import { createRetryKey } from "@/lib/retry-key"

function counter() {
  let n = 0
  return () => `key-${++n}`
}

describe("createRetryKey", () => {
  it("reuses the key for an identical resubmit", () => {
    const retry = createRetryKey(counter())
    const input = { orderId: "o1", amount: 2000 }
    expect(retry.keyFor(input)).toBe("key-1")
    expect(retry.keyFor({ orderId: "o1", amount: 2000 })).toBe("key-1")
  })

  it("makes a new key when the input changes", () => {
    const retry = createRetryKey(counter())
    expect(retry.keyFor({ amount: 2000 })).toBe("key-1")
    expect(retry.keyFor({ amount: 2500 })).toBe("key-2")
    // Going back to an earlier input is a new request, not a replay.
    expect(retry.keyFor({ amount: 2000 })).toBe("key-3")
  })

  it("makes a new key for the same input after a successful write", () => {
    const retry = createRetryKey(counter())
    const coffee = { items: [{ menuItemId: "coffee", quantity: 1 }] }
    expect(retry.keyFor(coffee)).toBe("key-1")
    retry.reset()
    expect(retry.keyFor(coffee)).toBe("key-2")
  })
})
