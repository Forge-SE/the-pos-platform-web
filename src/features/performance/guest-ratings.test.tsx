// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { GuestRatingsCard } from "./guest-ratings"

const runtime = vi.hoisted(() => ({ guestRatings: {} }))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({ data: runtime, refetch: vi.fn() }),
}))
vi.mock("@/components/language-provider", () => ({
  useLanguage: () => ({ t: (value: string) => value, locale: "en" }),
}))
afterEach(cleanup)

const stars = [1, 0, 0, 1, 0].map((count, index) => ({
  stars: 5 - index,
  count,
}))

it("shows the average, what was mentioned and the latest comments", () => {
  runtime.guestRatings = {
    count: 2,
    average: 3.5,
    reviewsOpened: 1,
    stars,
    tags: [{ tag: "WAIT_TIME", count: 1, average: 2 }],
    recent: [
      {
        id: "r1",
        place: "Table 4",
        stars: 2,
        tags: ["WAIT_TIME"],
        comment: "Slow tonight",
        createdAt: "2026-12-27T12:00:00Z",
      },
    ],
  }
  render(<GuestRatingsCard from="2026-12-01" to="2026-12-27" />)
  const text = document.body.textContent
  expect(text).toContain("3.5")
  expect(text).toContain("2.0 average · mentioned 1 time")
  expect(text).toContain("Slow tonight")
  expect(text).toContain("1 guest went on to your Google review page.")
  expect(screen.getByRole("img", { name: "2 out of 5 stars" })).toBeTruthy()
})

it("says so when nobody has rated yet", () => {
  runtime.guestRatings = {
    count: 0,
    average: null,
    reviewsOpened: 0,
    stars: [],
    tags: [],
    recent: [],
  }
  render(<GuestRatingsCard from="2026-12-01" to="2026-12-27" />)
  expect(screen.getByText("No ratings yet")).toBeTruthy()
})
