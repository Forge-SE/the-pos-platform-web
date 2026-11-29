// @vitest-environment jsdom

import { webcrypto } from "node:crypto"
import { beforeEach, describe, expect, it } from "vitest"

import {
  MAX_OFFLINE_ATTEMPTS,
  hasOfflineCredential,
  offlineRestaurantFor,
  saveOfflineCredential,
  saveOfflineRestaurant,
  signInOffline,
} from "@/features/auth/offline-credentials"

function jwt(payload: Record<string, unknown>) {
  return `h.${window.btoa(JSON.stringify(payload))}.s`
}

const inAWeek = Math.floor(Date.now() / 1000) + 7 * 24 * 3600
const tokens = {
  accessToken: jwt({
    sub: "u1",
    restaurantId: "r1",
    name: "Ama",
    role: "CASHIER",
  }),
  refreshToken: jwt({ sub: "u1", exp: inAWeek, tokenType: "refresh" }),
}

function save(role = "CASHIER", refreshToken = tokens.refreshToken) {
  return saveOfflineCredential({
    userId: "u1",
    restaurantId: "r1",
    role,
    pin: "1234",
    tokens: { ...tokens, refreshToken },
  })
}

describe("offline sign-in", () => {
  beforeEach(() => {
    window.localStorage.clear()
    Object.defineProperty(window, "isSecureContext", {
      value: true,
      configurable: true,
    })
    Object.defineProperty(globalThis, "crypto", {
      value: webcrypto,
      configurable: true,
    })
  })

  it("signs in with the right PIN and gets the saved tokens back", async () => {
    await save()
    await expect(signInOffline("u1", "1234")).resolves.toEqual({
      ok: true,
      tokens,
    })
  })

  it("does not store the tokens or the PIN in readable form", async () => {
    await save()
    const stored = window.localStorage.getItem("pos.offline-credentials") ?? ""
    expect(stored).not.toContain(tokens.refreshToken)
    expect(stored).not.toContain("1234")
  })

  it("rejects a wrong PIN", async () => {
    await save()
    await expect(signInOffline("u1", "9999")).resolves.toEqual({
      ok: false,
      reason: "wrong-pin",
    })
  })

  it("removes the saved sign-in after too many wrong PINs", async () => {
    await save()
    for (let attempt = 1; attempt < MAX_OFFLINE_ATTEMPTS; attempt++) {
      await signInOffline("u1", "0000")
    }
    await expect(signInOffline("u1", "0000")).resolves.toEqual({
      ok: false,
      reason: "locked",
    })
    expect(hasOfflineCredential("u1")).toBe(false)
    await expect(signInOffline("u1", "1234")).resolves.toMatchObject({
      reason: "missing",
    })
  }, 20_000)

  it("resets the count after a right PIN", async () => {
    await save()
    for (let attempt = 1; attempt < MAX_OFFLINE_ATTEMPTS; attempt++) {
      await signInOffline("u1", "0000")
    }
    await signInOffline("u1", "1234")
    await expect(signInOffline("u1", "0000")).resolves.toMatchObject({
      reason: "wrong-pin",
    })
  }, 20_000)

  it("never saves an owner", async () => {
    await save("OWNER")
    expect(hasOfflineCredential("u1")).toBe(false)
  })

  it("ends when the refresh token expires", async () => {
    await save("CASHIER", jwt({ sub: "u1", exp: 1, tokenType: "refresh" }))
    expect(hasOfflineCredential("u1")).toBe(false)
  })

  it("lists only people who can sign in offline", async () => {
    await save()
    saveOfflineRestaurant({
      code: "ABC123",
      restaurantId: "r1",
      restaurantName: "Chop Bar",
      profiles: [
        { id: "u1", name: "Ama", role: "CASHIER", pinSet: true },
        { id: "u2", name: "Kofi", role: "KITCHEN", pinSet: true },
      ],
    })
    expect(offlineRestaurantFor("abc123")?.profiles.map((p) => p.id)).toEqual([
      "u1",
    ])
    expect(offlineRestaurantFor("OTHER")).toBeNull()
  })
})
