import { describe, expect, it } from "vitest"

import { CONFIRM_AT, reachedEnd } from "@/features/guest/slide-to-pay"

describe("slide to pay", () => {
  it("only pays once the knob is dragged most of the way", () => {
    expect(reachedEnd(0, 300)).toBe(false)
    expect(reachedEnd(300 * CONFIRM_AT - 1, 300)).toBe(false)
    expect(reachedEnd(300 * CONFIRM_AT, 300)).toBe(true)
    expect(reachedEnd(300, 300)).toBe(true)
  })

  it("never pays before the track has been measured", () => {
    expect(reachedEnd(0, 0)).toBe(false)
  })
})
