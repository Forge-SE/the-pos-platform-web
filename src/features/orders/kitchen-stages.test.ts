import { describe, expect, it } from "vitest"

import { highlightedStage } from "./kitchen-stages"

const stages = (width: number) =>
  [0, 1, 2].map((index) => ({ left: index * (width + 16), width }))

describe("highlightedStage (OVA-36)", () => {
  it("keeps Ready highlighted on a tablet, where Preparing is also visible", () => {
    const view = { left: 361, width: 705 }
    expect(highlightedStage(stages(345), view, 2)).toBe(2)
    expect(highlightedStage(stages(345), view, 1)).toBe(1)
  })

  it("moves on when the current stage scrolls out of view", () => {
    expect(highlightedStage(stages(345), { left: 361, width: 705 }, 0)).toBe(1)
    expect(highlightedStage(stages(345), { left: 0, width: 705 }, 2)).toBe(0)
  })

  it("follows the swiped stage on a phone", () => {
    expect(highlightedStage(stages(315), { left: 331, width: 343 }, 0)).toBe(1)
    expect(highlightedStage(stages(315), { left: 634, width: 343 }, 1)).toBe(2)
  })
})
