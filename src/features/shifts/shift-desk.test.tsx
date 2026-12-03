// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { ShiftDesk } from "./shift-desk"

const state = vi.hoisted(() => ({
  check: {
    shiftId: "shift-1",
    activeOrderCount: 0,
    unpaidOrders: [] as Array<{ id: string }>,
    stockCountRequired: false,
  },
  sheet: {
    inventoryModel: "ORDER_LINKED",
    shiftOpen: true,
    items: [] as Array<{
      id: string
      name: string
      unit: string
      carriedForward: number | null
    }>,
  },
  closeShift: vi.fn(),
  error: undefined as Error | undefined,
  loading: false,
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: (document: { definitions: Array<{ name?: { value: string } }> }) =>
    document.definitions[0].name?.value === "CurrentShift"
      ? {
          data: {
            currentShift: {
              id: "shift-1",
              status: "OPEN",
              openingFloat: 1000,
              openedAt: "2026-10-07T12:00:00Z",
            },
          },
          loading: false,
          refetch: vi.fn(),
        }
      : document.definitions[0].name?.value === "ShiftStockSheet"
        ? { data: { shiftStockSheet: state.sheet }, refetch: vi.fn() }
        : {
            data: { shiftClosureCheck: state.check },
            loading: state.loading,
            error: state.error,
            refetch: vi.fn(),
          },
  useMutation: (document: {
    definitions: Array<{ name?: { value: string } }>
  }) => [
    document.definitions[0].name?.value === "CloseShift"
      ? state.closeShift
      : vi.fn(),
    { loading: false },
  ],
}))
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => ({ role: "CASHIER" }),
}))
vi.mock("./shift-payments", () => ({
  SHIFT_CLOSURE_CHECK: {
    definitions: [{ name: { value: "ShiftClosureCheck" } }],
  },
  ShiftPayments: () => <div>Recovery panel</div>,
}))
beforeEach(() => {
  state.check = {
    shiftId: "shift-1",
    activeOrderCount: 0,
    unpaidOrders: [],
    stockCountRequired: false,
  }
  state.sheet = { inventoryModel: "ORDER_LINKED", shiftOpen: true, items: [] }
  state.closeShift = vi.fn().mockResolvedValue({ data: {} })
  state.error = undefined
  state.loading = false
})
afterEach(cleanup)
describe("shift close readiness", () => {
  it("blocks closing until all completed orders are paid", () => {
    state.check.unpaidOrders = [{ id: "order-1" }]
    render(<ShiftDesk />)
    expect(
      screen
        .getByRole("button", { name: "Close shift" })
        .hasAttribute("disabled")
    ).toBe(true)
    expect(screen.getByText("Recovery panel")).toBeDefined()
  })
  it("blocks closing on active orders and query failures", () => {
    state.check.activeOrderCount = 1
    const view = render(<ShiftDesk />)
    expect(
      screen
        .getByRole("button", { name: "Close shift" })
        .hasAttribute("disabled")
    ).toBe(true)
    state.check.activeOrderCount = 0
    state.error = new Error("Network failure")
    view.rerender(<ShiftDesk />)
    expect(
      screen
        .getByRole("button", { name: "Close shift" })
        .hasAttribute("disabled")
    ).toBe(true)
  })
  it("enables closing only after the readiness check succeeds", () => {
    state.loading = true
    const view = render(<ShiftDesk />)
    expect(
      screen
        .getByRole("button", { name: "Close shift" })
        .hasAttribute("disabled")
    ).toBe(true)
    state.loading = false
    view.rerender(<ShiftDesk />)
    expect(
      screen
        .getByRole("button", { name: "Close shift" })
        .hasAttribute("disabled")
    ).toBe(false)
  })
})

describe("closing stock-take", () => {
  beforeEach(() => {
    state.check.stockCountRequired = true
    state.sheet = {
      inventoryModel: "SHIFT_COUNT",
      shiftOpen: true,
      items: [
        { id: "rice", name: "Rice", unit: "g", carriedForward: null },
        { id: "oil", name: "Oil", unit: "ml", carriedForward: null },
      ],
    }
  })

  it("asks for every item before closing and sends the counts with the cash", async () => {
    render(<ShiftDesk />)
    expect(screen.getByText("Closing stock-take")).toBeDefined()
    expect(screen.getByText("2 stock items left to count.")).toBeDefined()
    fireEvent.change(screen.getByLabelText("Counted cash (GHS)"), {
      target: { value: "10" },
    })
    fireEvent.change(screen.getByLabelText("Rice (g)"), {
      target: { value: "1500" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Close shift" }))
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Still to count: Oil"
    )
    expect(state.closeShift).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText("Oil (ml)"), {
      target: { value: "0" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Close shift" }))
    await waitFor(() => expect(state.closeShift).toHaveBeenCalledTimes(1))
    expect(state.closeShift.mock.calls[0][0].variables.input).toMatchObject({
      shiftId: "shift-1",
      countedCash: 1000,
      closingStock: [
        { stockItemId: "rice", quantity: 1500 },
        { stockItemId: "oil", quantity: 0 },
      ],
    })
  })
})
