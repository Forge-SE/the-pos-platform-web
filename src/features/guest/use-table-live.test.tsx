// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { expiresSoon, guestLiveUrl, useTableLive } from "./use-table-live"

const socket = vi.hoisted(() => ({
  subscribe: vi.fn(),
  end: vi.fn(),
  connected: undefined as (() => void) | undefined,
}))
vi.mock("graphql-ws", () => ({
  createClient: () => ({
    on: (_event: string, listener: () => void) => {
      socket.connected = listener
      return () => undefined
    },
    subscribe: (...args: unknown[]) => {
      socket.subscribe(...args)
      return socket.end
    },
  }),
}))

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe("live table bill", () => {
  async function listen(active = true) {
    const onChange = vi.fn()
    const view = renderHook(
      (props: { active: boolean }) =>
        useTableLive({ slug: "mamas", token: "t", onChange, ...props }),
      { initialProps: { active } }
    )
    await vi.dynamicImportSettled()
    await wait(0)
    return { onChange, ...view }
  }

  it("reloads once when several changes land together", async () => {
    const { onChange } = await listen()
    const { next } = socket.subscribe.mock.calls[0][1] as { next: () => void }
    next()
    next()
    await wait(200)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("catches up after reconnecting and when the phone is unlocked", async () => {
    const { onChange } = await listen()
    socket.connected?.()
    await wait(200)
    document.dispatchEvent(new Event("visibilitychange"))
    await wait(200)
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it("listens only while the bill is open", async () => {
    const { rerender } = await listen(false)
    expect(socket.subscribe).not.toHaveBeenCalled()
    rerender({ active: true })
    await wait(0)
    expect(socket.subscribe).toHaveBeenCalledTimes(1)
    rerender({ active: false })
    expect(socket.end).toHaveBeenCalledTimes(1)
  })

  it("connects to the guest API over a socket", () => {
    expect(guestLiveUrl("https://app.example.com")).toMatch(
      /^wss?:\/\/.+\/guest\/graphql$/
    )
  })

  it("spots a token about to run out", () => {
    const token = (exp: number) => `a.${btoa(JSON.stringify({ exp }))}.b`
    expect(expiresSoon(token(1000), 990_000)).toBe(true)
    expect(expiresSoon(token(1000), 100_000)).toBe(false)
    expect(expiresSoon("demo")).toBe(false)
  })
})
