// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { STAFF_UPSELLS, StaffUpsellsCard } from "./staff-upsells"

afterEach(cleanup)

const range = { from: "2026-12-01", to: "2026-12-28" }
const person = (name: string, upsellOrderCount: number, revenue: number) => ({
  __typename: "StaffUpsells",
  staffId: name,
  name,
  orderCount: 8,
  upsellOrderCount,
  revenue,
})

function show(staffUpsells: ReturnType<typeof person>[]) {
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: STAFF_UPSELLS, variables: range },
          result: { data: { staffUpsells } },
        },
      ]}
    >
      <StaffUpsellsCard {...range} />
    </MockedProvider>
  )
}

it("shows what each person added", async () => {
  show([person("Kojo", 3, 4500), person("Ama", 0, 0)])
  const [kojo, ama] = await screen.findAllByRole("listitem")
  expect(kojo.textContent).toMatch(/Kojo.*45\.00.*3 of 8 orders/)
  expect(ama.textContent).toMatch(/Ama.*0\.00.*0 of 8 orders/)
})

it("says how to start when nobody has added anything", async () => {
  show([person("Kojo", 0, 0)])
  expect(await screen.findByText("No upsells yet")).toBeTruthy()
})
