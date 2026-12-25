// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"

import { axisTicks, OpsGrowth } from "./ops-growth"
import type { GrowthMetrics, GrowthWeek } from "./ops-growth"

const state = vi.hoisted(() => ({
  result: {},
  refetch: vi.fn(),
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({ ...state.result, refetch: state.refetch }),
}))
vi.mock("./use-ops-auth-error", () => ({ useOpsAuthError: vi.fn() }))

const weeks: GrowthWeek[] = ["2026-06-01", "2026-06-08", "2026-06-15"].map(
  (weekStart, index) => ({
    weekStart,
    current: index === 2,
    mrr: [900_000, 1_000_000, 1_249_900][index],
    newMrr: [900_000, 100_000, 300_000][index],
    returningMrr: 0,
    upgradeMrr: 0,
    downgradeMrr: 0,
    churnedMrr: index === 2 ? 50_100 : 0,
    onboardedCount: 20 + index,
    activeCount: 14 + index,
    payingCount: 10 + index,
  })
)

function mount(changes: Partial<GrowthMetrics> = {}) {
  const growth: GrowthMetrics = {
    mrr: 1_249_900,
    mrrGoal: 2_500_000,
    pastDueMrr: 60_000,
    cancellingMrr: 0,
    onboardedCount: 22,
    activeCount: 16,
    payingCount: 12,
    restaurantGoal: 30,
    byPlan: [
      { planId: "p1", planName: "Growth", mrr: 1_249_900, restaurantCount: 12 },
    ],
    weeks,
    ...changes,
  }
  state.result = { data: { platformGrowthMetrics: growth }, loading: false }
  return render(<OpsGrowth />)
}

beforeEach(() => state.refetch.mockReset())
afterEach(cleanup)

describe("company goals", () => {
  it("shows progress to each goal, never rounded up", () => {
    mount()
    const [mrr, paying] = screen.getAllByRole("progressbar")
    expect(mrr.getAttribute("aria-valuenow")).toBe("49")
    expect(mrr.getAttribute("aria-valuetext")).toContain("25,000")
    expect(paying.getAttribute("aria-valuetext")).toBe("40% of 30")
  })

  it("keeps the bar full but the figure true once a goal is passed", () => {
    mount({ payingCount: 36 })
    const paying = screen.getAllByRole("progressbar")[1]
    expect(paying.getAttribute("aria-valuenow")).toBe("100")
    expect(screen.getByText("120% of the 30 goal")).toBeTruthy()
  })

  it("marks the goal on the MRR chart and each restaurant chart", () => {
    const { container } = mount()
    const lines = [...container.querySelectorAll("[data-goal-line]")]
    expect(lines.map((line) => line.textContent)).toEqual([
      "Goal GHS 25K",
      "Goal 30",
      "Goal 30",
      "Goal 30",
    ])
    for (const name of ["Onboarded", "Active", "Paying"])
      expect(
        screen.getByRole("figure", { name: `${name} restaurants` })
      ).toBeTruthy()
  })

  it("reads out the week under the pointer", () => {
    mount()
    const chart = screen.getByRole("figure", { name: "Paying restaurants" })
    expect(chart.textContent).toContain("12 Week of 15 Jun, so far")
    const plot = within(chart).getByRole("img")
    vi.spyOn(plot, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 200, 100)
    )
    fireEvent.pointerMove(plot, { clientX: 5 })
    expect(chart.textContent).toContain("10 Week of 1 Jun")
    fireEvent.pointerLeave(plot)
    expect(chart.textContent).toContain("12 Week of 15 Jun")
  })

  it("lists weeks newest first, with new and churned MRR", () => {
    mount()
    const table = screen.getByRole("table")
    const rows = within(table).getAllByRole("row").slice(1)
    expect(rows).toHaveLength(3)
    expect(rows[0].textContent).toContain("15 Jun")
    expect(rows[0].textContent).toContain("3,000.00")
    expect(rows[0].textContent).toContain("501.00")
  })

  it("says how MRR is counted, and what is at risk", () => {
    mount()
    expect(screen.getByText(/600\.00 of it is past due/)).toBeTruthy()
    expect(
      screen.getByText("Trials, unpaid sign-ups and free plans don’t count.")
    ).toBeTruthy()
  })

  it("explains an empty plan list, and offers a retry on failure", () => {
    mount({ byPlan: [], mrr: 0, payingCount: 0 })
    expect(screen.getByText("No MRR yet.")).toBeTruthy()
    cleanup()
    state.result = { error: new Error("down"), loading: false }
    render(<OpsGrowth />)
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(state.refetch).toHaveBeenCalled()
  })

  it("uses round axis steps that leave room above the goal", () => {
    expect(axisTicks(30)).toEqual([0, 10, 20, 30, 40])
    expect(axisTicks(2_500_000)).toEqual([0, 1_000_000, 2_000_000, 3_000_000])
  })
})
