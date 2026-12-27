// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { FloorPanel } from "./floor-panel"

const runtime = vi.hoisted(() => ({
  refetch: vi.fn(),
  tableChanged: null as null | (() => void),
}))

vi.mock("@apollo/client/react", () => ({
  useApolloClient: () => ({ cache: { updateQuery: vi.fn() } }),
  useMutation: () => [vi.fn(), { loading: false }],
  useQuery: () => ({
    data: { floorTables: [], openTableSessions: [], serviceRequests: [] },
    loading: false,
    refetch: runtime.refetch,
  }),
  useSubscription: (
    document: { definitions: Array<{ name: { value: string } }> },
    options?: { onData?: () => void }
  ) => {
    if (document.definitions[0].name.value === "TableChanged")
      runtime.tableChanged = options?.onData ?? null
    return { data: undefined }
  },
}))
vi.mock("./floor-view", () => ({ FloorView: () => null }))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({ has: () => true }),
}))

beforeEach(() => {
  vi.useFakeTimers()
  runtime.refetch.mockReset().mockResolvedValue({})
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("reloads for every change at a table, even when two look the same", () => {
  render(<FloorPanel />)
  const change = () => {
    act(() => runtime.tableChanged?.())
    act(() => vi.advanceTimersByTime(2000))
  }
  change()
  const once = runtime.refetch.mock.calls.length
  expect(once).toBeGreaterThan(0)
  change()
  expect(runtime.refetch.mock.calls.length).toBeGreaterThan(once)
})
