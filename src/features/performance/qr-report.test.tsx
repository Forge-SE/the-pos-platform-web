// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { QrReportSection } from "./qr-report"
import type { QrReport } from "./qr-report"

const runtime = vi.hoisted(() => ({
  result: {},
  query: vi.fn(),
  refetch: vi.fn(),
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: (_query: unknown, options: { variables: object }) => {
    runtime.query(options.variables)
    return { refetch: runtime.refetch, ...runtime.result }
  },
}))
vi.mock("@/components/language-provider", () => ({
  useLanguage: () => ({ t: (value: string) => value, locale: "en" }),
}))

const busy: QrReport = {
  tables: [
    { id: "t1", label: "Bar 1", area: "Bar" },
    { id: "t2", label: "Patio 1", area: "Patio" },
  ],
  qr: { orderCount: 4, netRevenue: 13000 },
  till: { orderCount: 2, netRevenue: 13000 },
  other: { orderCount: 1, netRevenue: 2000 },
  share: 13 / 28,
  guestCount: 3,
  spendPerGuest: 4333,
  tableVisits: 2,
  ordersPerVisit: 2,
  reorders: { orderCount: 1, revenue: 5000 },
  upsells: { orderCount: 2, revenue: 6000 },
  payments: { count: 4, tippedCount: 2, tipRate: 0.5, averageTip: 300 },
  ratings: { count: 2, average: 3.5 },
  readyMinutes: 10.4,
  stations: [
    { id: "s1", name: "Grill", orderCount: 3, readyMinutes: 10.4 },
    { id: "s2", name: "Bar", orderCount: 1, readyMinutes: 0.4 },
  ],
}
const quiet: QrReport = {
  ...busy,
  tables: [],
  qr: { orderCount: 0, netRevenue: 0 },
  till: { orderCount: 0, netRevenue: 0 },
  other: { orderCount: 0, netRevenue: 0 },
  share: null,
  guestCount: 0,
  spendPerGuest: null,
  tableVisits: 0,
  ordersPerVisit: null,
  reorders: { orderCount: 0, revenue: 0 },
  upsells: { orderCount: 0, revenue: 0 },
  payments: { count: 0, tippedCount: 0, tipRate: null, averageTip: null },
  ratings: { count: 0, average: null },
  readyMinutes: null,
  stations: [],
}

const show = () => render(<QrReportSection from="2026-12-01" to="2026-12-27" />)
const tile = (label: string) =>
  screen.getByText(label, { selector: "dt" }).parentElement?.textContent

beforeEach(() => {
  runtime.query.mockReset()
  runtime.refetch.mockReset().mockResolvedValue({})
  window.history.replaceState(null, "", "/performance")
})
afterEach(cleanup)

it("shows QR's share, spend, repeats, tips, ratings and waits", () => {
  runtime.result = { data: { qrReport: busy } }
  show()
  const share = within(screen.getByRole("region", { name: "Share of sales" }))
  expect(share.getByText("46%")).toBeTruthy()
  expect(share.getAllByText(/orders? ·/)).toHaveLength(3)
  expect(tile("Spend per guest")).toMatch(/43\.33.*3 guests ordered by QR/)
  expect(tile("Orders per table visit")).toContain("2.0")
  expect(tile("Ordered again")).toMatch(/50\.00.*1 order repeated/)
  expect(tile("Tip rate")).toMatch(
    /50%.*2 of 4 phone payments had a tip, .*3\.00 on average/
  )
  expect(tile("Added from suggestions")).toMatch(/60\.00.*2 orders took/)
  expect(tile("Average rating")).toMatch(/3\.5.*2 ratings/)
  const waits = within(screen.getByRole("region", { name: "Order to ready" }))
  expect(waits.getAllByText("10 min")).toHaveLength(2)
  expect(waits.getByText("Under 1 min")).toBeTruthy()
})

it("shows dashes, not zeros, when there is nothing to work out", () => {
  runtime.result = { data: { qrReport: quiet } }
  show()
  expect(screen.getByText("No completed sales")).toBeTruthy()
  expect(screen.getByText("No times yet")).toBeTruthy()
  for (const label of ["Spend per guest", "Tip rate", "Average rating"])
    expect(tile(label)).toContain("—")
  expect(screen.queryByRole("combobox")).toBeNull()
})

it("keeps the chosen area and table in the link", () => {
  window.history.replaceState(null, "", "/performance?qrArea=Bar&qrTable=t1")
  runtime.result = { data: { qrReport: busy } }
  show()
  expect(runtime.query).toHaveBeenCalledWith({
    from: "2026-12-01",
    to: "2026-12-27",
    area: "Bar",
    orderPointId: "t1",
  })
  expect(screen.getByRole("combobox", { name: "Area" }).textContent).toContain(
    "Bar"
  )
  expect(
    screen.getByRole("combobox", { name: "Table or counter" }).textContent
  ).toContain("Bar 1")
})

it("clears the filters when trying again, in case the table is gone", () => {
  window.history.replaceState(null, "", "/performance?qrTable=gone")
  runtime.result = { error: new Error("Table not found") }
  show()
  screen.getByRole("button", { name: /try again/i }).click()
  expect(runtime.refetch).toHaveBeenCalled()
  expect(window.location.search).toBe("")
})
