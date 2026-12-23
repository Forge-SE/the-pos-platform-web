import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { elapsedLabel } from "./overview-model"

const NOW = new Date("2026-12-18T12:00:00Z")
const ago = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString()

describe("elapsedLabel", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })
  afterEach(() => vi.useRealTimers())

  it("counts minutes under an hour", () => {
    expect(elapsedLabel(ago(0), "en")).toBe("Just now")
    expect(elapsedLabel(ago(1), "en")).toBe("1 min ago")
    expect(elapsedLabel(ago(42), "en")).toBe("42 min ago")
    expect(elapsedLabel(ago(42), "fr")).toBe("Il y a 42 min")
  })

  it("switches to hours, then days", () => {
    expect(elapsedLabel(ago(60), "en")).toBe("1 h ago")
    expect(elapsedLabel(ago(65), "en")).toBe("1 h 5 min ago")
    expect(elapsedLabel(ago(65), "fr")).toBe("Il y a 1 h 5 min")
    expect(elapsedLabel(ago(24 * 60), "en")).toBe("Yesterday")
    expect(elapsedLabel(ago(3 * 24 * 60), "en")).toBe("3 days ago")
    expect(elapsedLabel(ago(3 * 24 * 60), "fr")).toBe("Il y a 3 jours")
  })

  it("shows a date once the order is over a week old", () => {
    // 73307 minutes is the label seen on staging: about 51 days.
    expect(elapsedLabel(ago(73_307), "en")).toBe("28 Oct")
  })
})
