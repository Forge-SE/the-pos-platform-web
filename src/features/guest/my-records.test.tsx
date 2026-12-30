// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { MyRecords } from "./my-records"
import { DELETE_MY_RECORD, MY_RECORDS } from "./records"

afterEach(cleanup)

const record = (slug: string, restaurantName: string) => ({
  slug,
  restaurantName,
  name: "Ama",
  phone: "0241234567",
  visits: 12,
  lastVisitAt: "2026-12-20T12:00:00.000Z",
  totalSpent: 45000,
  ratings: 1,
  points: 120,
  birthday: null,
  orderTexts: true,
  offers: false,
})
const mamas = record("mamas", "Mama's")
const osu = record("osu", "Osu Bar")

function show(result: object) {
  const deleted = vi.fn(() => result)
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: MY_RECORDS },
          result: { data: { myRestaurantRecords: [mamas, osu] } },
        },
        {
          request: { query: DELETE_MY_RECORD, variables: { slug: "mamas" } },
          result: deleted,
        },
      ]}
    >
      <MyRecords />
    </MockedProvider>
  )
  return deleted
}
const ask = async () =>
  fireEvent.click(
    await screen.findByRole("button", { name: "Delete what Mama's holds" })
  )

it("shows what a restaurant holds, and deletes it only once confirmed", async () => {
  const deleted = show({ data: { deleteMyRestaurantRecord: [osu] } })
  await ask()
  expect(screen.getAllByText("Ama, 0241234567")).toHaveLength(2)
  expect(screen.getAllByText(/12 visits, .*450/)).toHaveLength(2)
  expect(deleted).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Delete" }))
  await waitFor(() => expect(screen.queryByText("Mama's")).toBeNull())
  expect(screen.getByText("Osu Bar")).toBeTruthy()
})

it("says why when an order is still being made", async () => {
  show({
    errors: [
      {
        message: "You still have an order or payment under way at Mama's.",
        extensions: { code: "CONFLICT" },
      },
    ],
  })
  await ask()
  fireEvent.click(screen.getByRole("button", { name: "Delete" }))
  expect((await screen.findByRole("alert")).textContent).toContain("under way")
  expect(screen.getByText("Mama's")).toBeTruthy()
})
