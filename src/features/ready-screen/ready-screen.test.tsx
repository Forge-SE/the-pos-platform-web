// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { ReadyScreenBoard } from "./ready-screen"

const client = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock("@apollo/client/react", () => ({ useApolloClient: () => client }))

const answer = (...readyOrders: string[]) => ({ data: { readyOrders } })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const names = () =>
  screen.queryAllByRole("listitem").map(({ textContent }) => textContent)

beforeEach(() => {
  vi.useFakeTimers()
  client.query.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("lists the ready names as plain text and drops the collected ones", async () => {
  client.query.mockResolvedValueOnce(answer("Ama", "<b>T12</b>"))
  client.query.mockResolvedValue(answer("Ama"))
  render(<ReadyScreenBoard token="link" />)
  await wait(0)
  expect(names()).toEqual(["Ama", "<b>T12</b>"])
  expect(client.query.mock.calls[0][0].variables).toEqual({ token: "link" })
  await wait(5_000)
  expect(names()).toEqual(["Ama"])
})

it("takes names down when the connection is lost, and recovers", async () => {
  client.query.mockResolvedValueOnce(answer("Ama"))
  client.query.mockRejectedValue(new Error("offline"))
  render(<ReadyScreenBoard token="link" />)
  await wait(30_000)
  expect(names()).toEqual(["Ama"])
  await wait(31_000)
  expect(names()).toEqual([])
  expect(screen.getByText("Connecting…")).toBeTruthy()
  client.query.mockResolvedValue(answer("Kofi"))
  await wait(5_000)
  expect(names()).toEqual(["Kofi"])
})

it("says so when the link was switched off", async () => {
  client.query.mockRejectedValue({
    errors: [{ extensions: { code: "NOT_FOUND" } }],
  })
  render(<ReadyScreenBoard token="old" />)
  await wait(0)
  expect(
    screen.getByRole("heading", { name: "This screen is switched off" })
  ).toBeTruthy()
})
