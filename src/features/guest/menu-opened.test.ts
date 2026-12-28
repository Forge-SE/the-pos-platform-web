// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest"

import { track } from "@/lib/analytics"
import { countMenuOpened } from "./menu-opened"

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }))

beforeEach(() => {
  vi.mocked(track).mockReset()
  window.sessionStorage.clear()
})

it("counts a tap or a scan once for each code, without its secret", () => {
  countMenuOpened("mamas", "one", true)
  // Back from paying: the link no longer says it was a tap.
  countMenuOpened("mamas", "one", false)
  countMenuOpened("mamas", "two", false)
  expect(vi.mocked(track).mock.calls).toEqual([
    ["guest_menu_opened", { restaurant_slug: "mamas", opened_by: "tap" }],
    ["guest_menu_opened", { restaurant_slug: "mamas", opened_by: "scan" }],
  ])
})

it("counts nothing without a code", () => {
  countMenuOpened("mamas", undefined, false)
  expect(track).not.toHaveBeenCalled()
})
