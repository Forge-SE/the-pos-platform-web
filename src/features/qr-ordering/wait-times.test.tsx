// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { SET_STATION_ORDERING, SET_WAIT_TIME, WAIT_TIMES } from "./operations"
import type { WaitTime } from "./operations"
import { WaitTimes } from "./wait-times"

afterEach(cleanup)

const wait = (over: Partial<WaitTime> = {}): WaitTime => ({
  stationId: "bar",
  name: "Bar",
  minutes: 5,
  setMinutes: null,
  until: null,
  openGuestOrders: 0,
  orderLimit: null,
  limitPauses: true,
  paused: null,
  ...over,
})
const kitchen = wait({ stationId: "kitchen", name: "Kitchen", minutes: 30 })

function show(
  waitTimes: WaitTime[],
  after: WaitTime[] = waitTimes,
  canLimit = false
) {
  const saved = vi.fn()
  render(
    <MockedProvider
      mocks={[
        { request: { query: WAIT_TIMES }, result: { data: { waitTimes } } },
        {
          request: {
            query: SET_WAIT_TIME,
            variables: (variables: unknown) => {
              saved(variables)
              return true
            },
          },
          result: { data: { setWaitTime: after } },
        },
        {
          request: {
            query: SET_STATION_ORDERING,
            variables: (variables: unknown) => {
              saved(variables)
              return true
            },
          },
          result: { data: { setStationOrdering: after } },
        },
      ]}
    >
      <WaitTimes changes={0} canLimit={canLimit} />
    </MockedProvider>
  )
  return saved
}
const pressed = (group: string) =>
  [...screen.getByRole("group", { name: group }).querySelectorAll("button")]
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.textContent)

it("sets one station's wait in one tap and leaves the other alone", async () => {
  const until = "2026-12-27T21:40:00Z"
  const saved = show(
    [wait(), kitchen],
    [wait({ minutes: 25, setMinutes: 25, until }), kitchen]
  )
  await screen.findByText("About 5 min")
  expect(pressed("Wait time, Bar")).toEqual(["Automatic"])
  fireEvent.click(screen.getAllByRole("button", { name: /^Busy/ })[0])
  expect(await screen.findByText(/About 25 min · until/)).toBeTruthy()
  expect(saved).toHaveBeenCalledWith({ stationId: "bar", minutes: 25 })
  expect(pressed("Wait time, Bar")).toEqual(["Busy · 25 min"])
  expect(pressed("Wait time, Kitchen")).toEqual(["Automatic"])
})

it("goes back to automatic, and says when guests see no wait", async () => {
  const one = { stationId: null, name: null }
  const saved = show(
    [wait({ ...one, minutes: 45, setMinutes: 45 })],
    [wait({ ...one, minutes: null })]
  )
  await screen.findByText("All orders")
  fireEvent.click(screen.getByRole("button", { name: "Automatic" }))
  expect(await screen.findByText(/No wait shown/)).toBeTruthy()
  expect(saved).toHaveBeenCalledWith({ stationId: null, minutes: null })
})

it("says why a station is paused, and resumes only that one", async () => {
  const full = { openGuestOrders: 10, orderLimit: 10 }
  const saved = show(
    [wait({ paused: "STAFF" }), { ...kitchen, ...full, paused: "LIMIT" }],
    [wait({ paused: "STAFF" }), { ...kitchen, ...full }]
  )
  expect(await screen.findByText(/Paused by staff/)).toBeTruthy()
  expect(screen.getByText(/at its limit.*10 \/ 10 open now/)).toBeTruthy()
  fireEvent.click(
    screen.getByRole("button", { name: "Resume phone orders, Kitchen" })
  )
  expect(await screen.findByText(/Taking phone orders/)).toBeTruthy()
  expect(saved).toHaveBeenCalledWith({ stationId: "kitchen", paused: false })
  expect(screen.getByText(/Paused by staff/)).toBeTruthy()
})

it("offers the limit only to someone who may change settings", async () => {
  show([wait()])
  await screen.findByText(/Taking phone orders/)
  expect(screen.queryByRole("combobox")).toBeNull()
  cleanup()
  show([wait({ orderLimit: 7 })], undefined, true)
  await screen.findByText(/0 \/ 7 open now/)
  expect(screen.getAllByRole("combobox")).toHaveLength(2)
})
