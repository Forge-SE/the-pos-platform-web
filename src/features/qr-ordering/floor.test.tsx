// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"

import { FloorEditor } from "./floor-editor"
import {
  FLOOR_GRID,
  areasOf,
  clampPlacement,
  freeSpot,
  overlappingIds,
  overlaps,
  resizePlacement,
  sortTables,
  tableState,
  usedBounds,
} from "./floor-model"
import { FloorView, seatedFor } from "./floor-view"
import type {
  FloorPlacement,
  FloorTable,
  FloorVisit,
  ServiceRequest,
} from "./operations"

const runtime = vi.hoisted(() => ({ mutate: vi.fn(), toast: vi.fn() }))

vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({
    data: {
      tableVisitOrders: [
        {
          paid: 1000,
          remaining: 1500,
          paymentCount: 1,
          payments: [{ id: "p", method: "CASH", amount: 1000 }],
          order: {
            id: "o1",
            ticketNumber: "B0007",
            status: "READY",
            total: 2500,
            createdAt: "2026-12-07T10:00:00Z",
            channel: "counter",
            createdBy: { id: "u1", name: "Kofi" },
            guestProfile: null,
            items: [{ id: "i", name: "Jollof", quantity: 2 }],
          },
        },
      ],
    },
    loading: false,
    error: undefined,
    refetch: () => Promise.resolve({}),
  }),
  useMutation: () => [runtime.mutate, { loading: false }],
  useApolloClient: () => ({ refetchQueries: vi.fn() }),
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))

const NOW = new Date("2026-12-07T10:30:00Z").getTime()

function spot(overrides: Partial<FloorPlacement> = {}): FloorPlacement {
  return { x: 0, y: 0, width: 3, height: 3, shape: "SQUARE", ...overrides }
}

function visit(overrides: Partial<FloorVisit> = {}): FloorVisit {
  return {
    id: "v1",
    openedAt: "2026-12-07T10:00:00Z",
    orderCount: 1,
    waitingOrders: 0,
    readyOrders: 0,
    total: 2500,
    paid: 1000,
    remaining: 1500,
    paymentCount: 1,
    ...overrides,
  }
}

function table(overrides: Partial<FloorTable> = {}): FloorTable {
  return {
    id: "t1",
    label: "Table 1",
    area: null,
    active: true,
    placement: null,
    visit: null,
    ...overrides,
  }
}

function request(overrides: Partial<ServiceRequest> = {}): ServiceRequest {
  return {
    id: "s1",
    kind: "CALL_WAITER",
    status: "OPEN",
    orderPointId: "t1",
    pointLabel: "Table 1",
    tableSessionId: "v1",
    note: null,
    amountDue: null,
    cashTendered: null,
    changeDue: null,
    acknowledgedAt: null,
    resolvedAt: null,
    createdAt: "2026-12-07T10:10:00Z",
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  window.history.replaceState(null, "", "/")
})

describe("floor model", () => {
  it("shows the most urgent thing about a table", () => {
    const state = (
      over: Partial<FloorVisit> | null,
      asks = [] as ServiceRequest[]
    ) => tableState(table({ visit: over && visit(over) }), asks).state
    expect(state(null)).toBe("FREE")
    expect(state({ orderCount: 0, total: 0, paid: 0, remaining: 0 })).toBe(
      "OPEN"
    )
    expect(state({})).toBe("OPEN")
    expect(state({ waitingOrders: 1 })).toBe("COOKING")
    expect(state({ waitingOrders: 1, readyOrders: 1 })).toBe("READY")
    expect(state({ paid: 2500, remaining: 0 })).toBe("PAID")
    expect(state({ paid: 2500, remaining: 0, waitingOrders: 1 })).toBe(
      "COOKING"
    )
    expect(state({ readyOrders: 1 }, [request({ kind: "REQUEST_BILL" })])).toBe(
      "BILL"
    )
  })

  it("puts an unanswered request ahead of one being handled", () => {
    const asks = [
      request({ status: "ACKNOWLEDGED" }),
      request({ id: "s2", kind: "CASH_PAYMENT" }),
      request({ id: "s3", kind: "CALL_WAITER", orderPointId: "other" }),
    ]
    expect(tableState(table(), asks)).toEqual({
      state: "CASH",
      unanswered: true,
    })
    expect(tableState(table(), asks.slice(0, 1))).toEqual({
      state: "WAITER",
      unanswered: false,
    })
  })

  it("keeps tables on the floor and within size limits", () => {
    expect(clampPlacement(spot({ x: 40, y: -3 }))).toMatchObject({
      x: FLOOR_GRID.columns - 3,
      y: 0,
    })
    // Growing at the edge must not push the table sideways.
    expect(resizePlacement(spot({ x: 20 }), 8, 1)).toMatchObject({
      x: 20,
      width: 4,
      height: FLOOR_GRID.minSize,
    })
  })

  it("finds free spots that never overlap until the floor is full", () => {
    const taken: FloorPlacement[] = []
    for (let count = 0; count < 24; count += 1) {
      const next = freeSpot(taken)
      expect(taken.some((other) => overlaps(next, other))).toBe(false)
      taken.push(next)
    }
  })

  it("only counts overlaps within one area", () => {
    const tables = [
      table({ id: "a", placement: spot() }),
      table({ id: "b", placement: spot({ x: 2 }) }),
      table({ id: "c", placement: spot(), area: "Patio" }),
      table({ id: "d", placement: spot({ x: 5 }) }),
    ]
    expect([...overlappingIds(tables)].sort()).toEqual(["a", "b"])
  })

  it("orders tables and areas, and crops the floor to what is used", () => {
    expect(
      sortTables([{ label: "Table 10" }, { label: "Table 2" }]).map(
        ({ label }) => label
      )
    ).toEqual(["Table 2", "Table 10"])
    expect(
      areasOf([{ area: "Patio" }, { area: null }, { area: "Bar" }])
    ).toEqual(["", "Bar", "Patio"])
    expect(usedBounds([spot({ x: 4, y: 5 })])).toEqual({
      x: 3,
      y: 4,
      columns: 5,
      rows: 5,
    })
  })

  it("shortens how long guests have been seated", () => {
    expect(seatedFor("2026-12-07T10:18:00Z", NOW)).toBe("12m")
    expect(seatedFor("2026-12-07T09:25:00Z", NOW)).toBe("1h 5m")
  })
})

describe("floor view", () => {
  const view = (tables: FloorTable[], requests: ServiceRequest[] = []) =>
    render(
      <FloorView tables={tables} requests={requests} now={NOW} changes={0} />
    )

  it("says each table's state in words and opens its orders", () => {
    view([
      table({ placement: spot(), visit: visit() }),
      table({ id: "t2", label: "Table 2" }),
    ])
    expect(screen.getByRole("button", { name: "Table 2, Free" })).toBeTruthy()
    fireEvent.click(
      screen.getByRole("button", {
        name: "Table 1, Open, 30m, GHS 15.00 to pay",
      })
    )
    const details = within(screen.getByRole("dialog", { name: "Table 1" }))
    expect(details.getByText("B0007")).toBeTruthy()
    expect(details.getByText("2× Jollof")).toBeTruthy()
    expect(details.getByText("Added by Kofi")).toBeTruthy()
    expect(details.getByText("Cash GHS 10.00 · GHS 15.00 to pay")).toBeTruthy()
    expect(details.getByRole("button", { name: "Clear table" })).toBeTruthy()
  })

  it("lets a manager stop phone ordering for the area shown", () => {
    const tables = [
      table({ orderingPaused: true }),
      table({ id: "t2", label: "Table 2" }),
      table({ id: "t3", label: "Patio 1", area: "Patio" }),
    ]
    view(tables)
    expect(
      screen.getByRole("button", { name: "Table 1, Free, QR ordering is off" })
    ).toBeTruthy()
    expect(screen.queryByRole("switch")).toBeNull()
    cleanup()
    runtime.mutate.mockReset().mockResolvedValue({})
    render(
      <FloorView tables={tables} requests={[]} now={NOW} changes={0} canPause />
    )
    expect(screen.getByText("On at 1 / 2 tables")).toBeTruthy()
    fireEvent.click(
      screen.getByRole("switch", { name: "Phone ordering, Main floor" })
    )
    expect(runtime.mutate).toHaveBeenCalledWith({
      variables: { ids: ["t1", "t2"], enabled: true },
    })
  })

  it("switches areas and flags the one with a waiting guest", () => {
    view(
      [table(), table({ id: "t2", label: "Patio 1", area: "Patio" })],
      [request({ orderPointId: "t2" })]
    )
    expect(screen.queryByRole("button", { name: /Patio 1/ })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /^Patio.*1/ }))
    expect(screen.getByRole("button", { name: "Patio 1, Waiter" })).toBeTruthy()
  })

  it("opens the table an alert links to, and stays in its area after", () => {
    window.history.replaceState(null, "", "/tables?table=t2")
    view([table(), table({ id: "t2", label: "Patio 1", area: "Patio" })])
    expect(screen.getByRole("dialog", { name: "Patio 1" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }))
    expect(window.location.search).toBe("")
    expect(screen.getByRole("button", { name: "Patio 1, Free" })).toBeTruthy()
  })
})

describe("floor editor", () => {
  beforeEach(() => {
    runtime.mutate.mockReset().mockResolvedValue({})
    runtime.toast.mockReset()
  })
  const onDone = vi.fn()
  const edit = (tables: FloorTable[]) => {
    onDone.mockReset()
    return render(<FloorEditor tables={tables} onDone={onDone} />)
  }
  const save = () => screen.getByRole("button", { name: "Save floor plan" })

  it("places a table, moves it with the keyboard and saves only that table", async () => {
    edit([table({ placement: spot() }), table({ id: "t2", label: "Table 2" })])
    fireEvent.click(screen.getByRole("button", { name: "Table 2" }))
    const placed = screen.getByRole("button", { name: /^Table 2\. Arrow/ })
    fireEvent.keyDown(placed, { key: "ArrowDown" })
    fireEvent.keyDown(placed, { key: "ArrowRight", shiftKey: true })
    fireEvent.click(screen.getByRole("button", { name: "Round" }))
    fireEvent.click(save())
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(runtime.mutate).toHaveBeenCalledWith({
      variables: {
        tables: [
          {
            id: "t2",
            label: "Table 2",
            area: null,
            placement: { x: 4, y: 2, width: 4, height: 3, shape: "ROUND" },
          },
        ],
      },
    })
  })

  it("won't save overlapping tables or an empty name", () => {
    edit([
      table({ placement: spot() }),
      table({ id: "t2", label: "Table 2", placement: spot({ x: 3 }) }),
    ])
    const second = screen.getByRole("button", { name: /^Table 2\. Arrow/ })
    fireEvent.keyDown(second, { key: "ArrowLeft" })
    expect(screen.getByRole("alert").textContent).toMatch(/Table 1, Table 2/)
    expect(save()).toHaveProperty("disabled", true)
    fireEvent.keyDown(second, { key: "ArrowRight" })
    expect(screen.queryByRole("alert")).toBeNull()
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " " } })
    expect(save()).toHaveProperty("disabled", true)
  })

  it("asks before throwing changes away", () => {
    edit([table({ placement: spot() })])
    fireEvent.keyDown(screen.getByRole("button", { name: /^Table 1\./ }), {
      key: "Delete",
    })
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(onDone).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Discard" }))
    expect(onDone).toHaveBeenCalled()
    expect(runtime.mutate).not.toHaveBeenCalled()
  })

  it("keeps the draft when saving fails", async () => {
    runtime.mutate.mockRejectedValue(new Error("nope"))
    edit([table({ placement: spot() })])
    fireEvent.keyDown(screen.getByRole("button", { name: /^Table 1\./ }), {
      key: "ArrowRight",
    })
    fireEvent.click(save())
    await waitFor(() =>
      expect(runtime.toast).toHaveBeenCalledWith(
        expect.objectContaining({ status: "error" })
      )
    )
    expect(onDone).not.toHaveBeenCalled()
  })
})
