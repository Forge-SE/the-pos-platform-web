// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { DocumentNode, OperationDefinitionNode } from "graphql"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { KitchenDisplay } from "@/features/orders/kitchen-display"
import { StationSettings } from "./station-settings"

const runtime = vi.hoisted(() => ({
  orders: [] as unknown[],
  stations: [] as unknown[],
  mutate: vi.fn(),
}))
const nameOf = (document: DocumentNode) =>
  (
    document.definitions.find(
      ({ kind }) => kind === "OperationDefinition"
    ) as OperationDefinitionNode
  ).name!.value
vi.mock("@apollo/client/react", () => {
  const subscribeToMore = () => () => undefined
  const refetch = () => Promise.resolve()
  const mutations = new Map<string, (options?: unknown) => unknown>()
  return {
    useApolloClient: () => ({ cache: { updateQuery: () => undefined } }),
    useSubscription: () => undefined,
    useQuery: (document: DocumentNode) => ({
      data:
        nameOf(document) === "Stations"
          ? { stations: runtime.stations }
          : { activeOrders: runtime.orders },
      loading: false,
      refetch,
      subscribeToMore,
    }),
    useMutation: (document: DocumentNode) => {
      const name = nameOf(document)
      // Apollo's function stays the same between renders, and effects rely on it.
      if (!mutations.has(name))
        mutations.set(name, (options) => runtime.mutate(name, options))
      return [mutations.get(name), { loading: false }]
    },
  }
})
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => ({
    role: "KITCHEN",
    permissions: ["ORDERS_ADVANCE"],
  }),
}))

const station = (id: string, name: string, isDefault = false) => ({
  id,
  name,
  guestName: null,
  isDefault,
  batchSeconds: 0,
  categoryIds: [],
  menuItemIds: [],
})
const ticket = (id: string, stationId: string, batchId: string | null) => ({
  id,
  stationId,
  stationName: stationId === "bar" ? "Bar" : "Kitchen",
  status: "NEW",
  batchId,
  batchClosesAt: null,
})
// One time for all: the screen puts the last updated first.
const now = new Date().toISOString()
const order = (number: number, batchId: string | null = null) => ({
  id: `o${number}`,
  ticketNumber: `T${number}`,
  status: "NEW",
  diningType: "DINE_IN",
  channel: "counter",
  paymentStatus: "UNPAID",
  notes: null,
  version: 1,
  createdAt: now,
  updatedAt: now,
  items: [
    {
      id: `c${number}`,
      name: "Club",
      quantity: 2,
      preparationTimeMinutes: null,
      notes: null,
      stationId: "bar",
      modifiers: [],
    },
    {
      id: `j${number}`,
      name: "Jollof",
      quantity: 1,
      preparationTimeMinutes: null,
      notes: null,
      stationId: "kitchen",
      modifiers: [],
    },
  ],
  stationTickets: [
    ticket(`k${number}`, "kitchen", null),
    ticket(`b${number}`, "bar", batchId),
  ],
})
const steps = () =>
  runtime.mutate.mock.calls.filter(([name]) => name !== "StationScreenSeen")

beforeEach(() => {
  window.history.replaceState(null, "", "/")
  Element.prototype.scrollTo = () => undefined
  runtime.mutate.mockReset().mockResolvedValue({ data: {} })
  runtime.stations = [
    station("kitchen", "Kitchen", true),
    station("bar", "Bar"),
  ]
  runtime.orders = [order(1)]
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

it("looks as it always did for a restaurant without stations", () => {
  runtime.stations = []
  runtime.orders = [{ ...order(1), stationTickets: [] }]
  render(<KitchenDisplay />)
  expect(screen.queryByRole("button", { name: "All stations" })).toBeNull()
  expect(screen.queryByRole("button", { name: /Print ticket/ })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: /Start cooking/ }))
  expect(steps()[0]).toMatchObject([
    "KitchenUpdateOrderStatus",
    { variables: { orderId: "o1", status: "PREPARING" } },
  ])
  expect(runtime.mutate.mock.calls.map(([name]) => name)).not.toContain(
    "StationScreenSeen"
  )
})

it("shows a station only its items, moves only its ticket, and reports the screen", async () => {
  const view = render(<KitchenDisplay />)
  expect(screen.getByText("Jollof", { exact: false })).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Bar" }))
  expect(screen.getByRole("heading", { name: "Bar" })).toBeTruthy()
  expect(screen.queryByText("Jollof", { exact: false })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: /Start cooking/ }))
  await waitFor(() =>
    expect(steps()).toEqual([
      [
        "KitchenUpdateStationTickets",
        { variables: { ticketIds: ["b1"], status: "PREPARING" } },
      ],
    ])
  )
  view.unmount()
  expect(
    runtime.mutate.mock.calls
      .filter(([name]) => name === "StationScreenSeen")
      .map(([, options]) => options.variables)
  ).toEqual([
    { stationId: "bar", open: true },
    { stationId: "bar", open: false },
  ])
})

it("shows a batch as one ticket and marks each order's part", async () => {
  localStorage.setItem("pos.station-screen", "bar")
  runtime.orders = [order(1, "x"), order(2, "x")]
  render(<KitchenDisplay />)
  expect(screen.getByText("4×")).toBeTruthy()
  expect(screen.getByText("T1 ×2 · T2 ×2")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Start all" }))
  await waitFor(() =>
    expect(steps()[0][1]).toEqual({
      variables: { ticketIds: ["b1", "b2"], status: "PREPARING" },
    })
  )
})

it("holds a finished part until the other stations are done", () => {
  localStorage.setItem("pos.station-screen", "bar")
  const half = order(1)
  half.stationTickets[1].status = "READY"
  runtime.orders = [{ ...half, status: "PREPARING" }]
  render(<KitchenDisplay />)
  expect(
    screen.getByRole<HTMLButtonElement>("button", {
      name: "Waiting for Kitchen",
    }).disabled
  ).toBe(true)
})

it("moves to the default station, and says so, when its own was removed", () => {
  localStorage.setItem("pos.station-screen", "gone")
  render(<KitchenDisplay />)
  expect(localStorage.getItem("pos.station-screen")).toBe("kitchen")
  expect(screen.getByText("Jollof", { exact: false })).toBeTruthy()
  expect(screen.getByText(/It now shows Kitchen/)).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }))
  expect(screen.queryByText(/It now shows/)).toBeNull()
})

it("shows every order again when the last station was removed", () => {
  localStorage.setItem("pos.station-screen", "gone")
  runtime.stations = []
  render(<KitchenDisplay />)
  expect(localStorage.getItem("pos.station-screen")).toBeNull()
  expect(screen.getByText("Jollof", { exact: false })).toBeTruthy()
  expect(screen.getByText(/It now shows every order/)).toBeTruthy()
})

it("prints a batch as one ticket", () => {
  localStorage.setItem("pos.station-screen", "bar")
  runtime.orders = [order(1, "x"), order(2, "x")]
  const page = {
    document: document.implementation.createHTMLDocument(),
    setTimeout: () => 0,
  }
  vi.spyOn(window, "open").mockReturnValue(page as unknown as Window)
  render(<KitchenDisplay />)
  fireEvent.click(
    screen.getByRole("button", { name: "Print these orders together" })
  )
  const text = page.document.querySelector("pre")!.textContent
  for (const part of ["BAR", "4 x Club", "2 for T1", "2 for T2"])
    expect(text).toContain(part)
  expect(text).not.toContain("Jollof")
})

it("saves a new station with its categories and batching", async () => {
  runtime.stations = []
  render(
    <StationSettings
      open
      onOpenChange={() => undefined}
      categories={[{ id: "c1", name: "Drinks", sortOrder: 0 }] as never}
      items={[]}
    />
  )
  fireEvent.click(screen.getByRole("button", { name: "Add station" }))
  fireEvent.change(screen.getByLabelText("Station name"), {
    target: { value: "Bar" },
  })
  fireEvent.click(screen.getByRole("checkbox", { name: "Drinks" }))
  fireEvent.change(screen.getByLabelText("Make several orders together"), {
    target: { value: "60" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(steps()[0]).toEqual([
      "SaveStation",
      {
        variables: {
          input: {
            name: "Bar",
            guestName: null,
            batchSeconds: 60,
            isDefault: true,
            categoryIds: ["c1"],
            menuItemIds: [],
          },
        },
      },
    ])
  )
})

it("shows a barista large names and options, oldest first, and remembers it", async () => {
  localStorage.setItem("pos.station-screen", "bar")
  const cup = (number: number, customerName: string | null, status = "NEW") => {
    const made = order(number)
    made.stationTickets = [{ ...ticket(`b${number}`, "bar", "x"), status }]
    return {
      ...made,
      items: made.items.map((item) => ({
        ...item,
        modifiers: [{ id: `m${number}`, name: `Oat ${number}` }],
      })),
      status,
      customerName,
      createdAt: new Date(Date.now() - number * 60_000).toISOString(),
      // Touched last, which must not move it to the front.
      updatedAt: new Date(Date.now() + number).toISOString(),
    }
  }
  runtime.orders = [
    cup(1, "Ama"),
    cup(3, null, "PREPARING"),
    cup(2, "Kofi"),
    cup(4, "Esi", "READY"),
  ]
  const view = render(<KitchenDisplay />)
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "T1" } })
  fireEvent.click(screen.getByRole("button", { name: "Large text" }))
  const cards = () =>
    within(screen.getByRole("list", { name: "To make" }))
      .getAllByRole("heading")
      .map(({ textContent }) => textContent)
  expect(cards()).toEqual(["T3", "Kofi", "Ama"])
  expect(screen.getByText("+ Oat 2")).toBeTruthy()

  fireEvent.click(screen.getByRole("button", { name: "Start: Kofi, T2" }))
  await waitFor(() =>
    expect(steps()[0][1]).toEqual({
      variables: { ticketIds: ["b2"], status: "PREPARING" },
    })
  )
  fireEvent.click(screen.getByRole("button", { name: /Esi.*Collected/ }))
  await waitFor(() =>
    expect(steps()[1]).toMatchObject([
      "KitchenUpdateOrderStatus",
      { variables: { orderId: "o4", status: "COMPLETED" } },
    ])
  )

  view.unmount()
  const again = render(<KitchenDisplay />)
  expect(cards()).toHaveLength(3)
  again.unmount()
  // The cashier's order status page keeps its own layout.
  render(<KitchenDisplay readOnly />)
  expect(screen.queryByRole("button", { name: "Large text" })).toBeNull()
  expect(screen.queryByRole("list", { name: "To make" })).toBeNull()
})
