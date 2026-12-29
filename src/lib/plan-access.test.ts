import { expect, it } from "vitest"

import { pageFeatures } from "@/lib/plan-access"

it("opens Tables for walk-in QR ordering, where staff accept room charges", () => {
  expect(pageFeatures("/tables")).toContain("QR_WALK_IN_ORDERING")
})
