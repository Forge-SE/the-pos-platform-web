// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { MyOffers } from "./my-offers"
import {
  MY_OFFERS,
  OFFERS_TO_STOP,
  STOP_MY_OFFERS,
  STOP_OFFERS,
} from "./offers"
import { StopOffersScreen } from "./stop-offers"

afterEach(cleanup)

describe("StopOffersScreen", () => {
  function show(offersToStop: string | null) {
    const stopped = vi.fn(() => ({ data: { stopOffers: true } }))
    render(
      <MockedProvider
        mocks={[
          {
            request: { query: OFFERS_TO_STOP, variables: { token: "t" } },
            result: { data: { offersToStop } },
          },
          {
            request: { query: STOP_OFFERS, variables: { token: "t" } },
            result: stopped,
          },
        ]}
      >
        <StopOffersScreen token="t" />
      </MockedProvider>
    )
    return stopped
  }

  it("asks before stopping, so a link preview changes nothing", async () => {
    const stopped = show("Mama's")
    const button = await screen.findByRole("button", { name: "Stop offers" })
    expect(stopped).not.toHaveBeenCalled()
    fireEvent.click(button)
    expect((await screen.findByRole("status")).textContent).toContain(
      "any more offers from Mama's"
    )
  })

  it("says so when they had already stopped", async () => {
    show(null)
    expect(await screen.findByText("Offers stopped")).toBeTruthy()
  })
})

it("lists the restaurants a guest gets offers from, and stops one", async () => {
  const mamas = { slug: "mamas", restaurantName: "Mama's", since: "2026-12-28" }
  const osu = { slug: "osu", restaurantName: "Osu Bar", since: "2026-12-28" }
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: MY_OFFERS },
          result: { data: { myOffers: [mamas, osu] } },
        },
        {
          request: { query: STOP_MY_OFFERS, variables: { slug: "mamas" } },
          result: { data: { stopMyOffers: [osu] } },
        },
      ]}
    >
      <MyOffers />
    </MockedProvider>
  )
  fireEvent.click(
    await screen.findByRole("button", { name: "Stop offers from Mama's" })
  )
  await waitFor(() => expect(screen.queryByText("Mama's")).toBeNull())
  expect(screen.getByText("Osu Bar")).toBeTruthy()
})
