// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest"

import { readMenuCache, writeMenuCache } from "@/features/offline/queue"
import { clearAuthSession, setAuthSession } from "@/lib/auth-token"

function signInTo(restaurantId: string) {
  const payload = window.btoa(
    JSON.stringify({ sub: "u1", restaurantId, name: "Ama", role: "CASHIER" })
  )
  setAuthSession({ accessToken: `h.${payload}.s`, refreshToken: "r" })
}

describe("menu snapshot", () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it("is kept per restaurant", () => {
    signInTo("r1")
    writeMenuCache({ menuItems: ["jollof"] })
    signInTo("r2")
    expect(readMenuCache()).toBeNull()
    writeMenuCache({ menuItems: ["waakye"] })
    signInTo("r1")
    expect(readMenuCache()).toEqual({ menuItems: ["jollof"] })
  })

  it("drops the old device-wide snapshot", () => {
    window.localStorage.setItem("pos.menu-cache", "{}")
    signInTo("r1")
    writeMenuCache({ menuItems: [] })
    expect(window.localStorage.getItem("pos.menu-cache")).toBeNull()
  })

  it("is not read or written without a session", () => {
    clearAuthSession()
    writeMenuCache({ menuItems: ["jollof"] })
    expect(readMenuCache()).toBeNull()
    expect(window.localStorage.length).toBe(0)
  })
})
