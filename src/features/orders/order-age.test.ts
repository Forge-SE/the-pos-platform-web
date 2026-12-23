import { expect, it } from "vitest"

import { splitByAge, STALE_AFTER_MS } from "./order-age"

const now = Date.parse("2026-12-21T12:00:00Z")
const order = (id: string, idleMs: number) => ({
  id,
  updatedAt: new Date(now - idleMs).toISOString(),
})

it("treats an order as stale once nobody has touched it for over 24 hours (OVA-36)", () => {
  const { live, stale } = splitByAge(
    [
      order("fresh", 0),
      order("limit", STALE_AFTER_MS),
      order("over", STALE_AFTER_MS + 1),
    ],
    now
  )
  expect(live.map(({ id }) => id)).toEqual(["fresh", "limit"])
  expect(stale.map(({ id }) => id)).toEqual(["over"])
})
