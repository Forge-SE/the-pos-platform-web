// @vitest-environment jsdom
import { ApolloClient, ApolloLink } from "@apollo/client"
import { CombinedGraphQLErrors } from "@apollo/client/errors"
import { ApolloProvider } from "@apollo/client/react"
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import type { DocumentNode, SelectionSetNode } from "graphql"
import { Observable, Subject } from "rxjs"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { KitchenDisplay } from "@/features/orders/kitchen-display"
import { StationAlarm } from "@/features/orders/station-alarm"
import { createCache } from "@/lib/apollo-client"

// The board and the alarm run side by side on one real cache here, because
// each reads the same orders with different fields.
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => ({
    sub: "me",
    role: "KITCHEN",
    permissions: ["ORDERS_ADVANCE"],
  }),
}))
vi.mock("@/features/orders/station-chime", () => ({
  playPaymentChime: vi.fn(),
  playStationChime: vi.fn(),
  saveSoundsOn: vi.fn(),
  soundsOn: () => true,
  stopStationChime: vi.fn(),
  unlockPaymentChime: vi.fn(),
  unlockStationChime: vi.fn(),
}))

const station = (id: string, name: string, isDefault = false) => ({
  __typename: "Station",
  id,
  name,
  guestName: null,
  isDefault,
  batchSeconds: 0,
  categoryIds: [],
  menuItemIds: [],
})
const order = (number: number, status = "NEW", version = 1) => ({
  __typename: "Order",
  id: `o${number}`,
  ticketNumber: `T${number}`,
  customerName: null,
  customerPhone: null,
  status,
  diningType: "DINE_IN",
  channel: "counter",
  paymentStatus: "UNPAID",
  momoPayment: null,
  manualMomoPayment: null,
  delivery: null,
  notes: null,
  version,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  orderPoint: null,
  guestProfile: null,
  declaredPayment: null,
  createdBy: { __typename: "User", id: "till", name: "Kofi" },
  items: [
    {
      __typename: "OrderItem",
      id: `i${number}`,
      menuItemId: "club",
      name: `Club ${number}`,
      quantity: 1,
      preparationTimeMinutes: null,
      notes: null,
      imageUrl: null,
      stationId: "bar",
      modifiers: [],
    },
  ],
  stationTickets: [
    {
      __typename: "StationTicket",
      id: `t${number}`,
      stationId: "bar",
      stationName: "Bar",
      status: "NEW",
      batchId: null,
      batchClosesAt: null,
    },
  ],
})

/**
 * Only what the operation asked for, as a server answers. Apollo reads an `id`
 * it is given even when it wasn't asked for, which would hide a missing one.
 */
function answer(document: DocumentNode, data: unknown): never {
  const pick = (value: unknown, set: SelectionSetNode | undefined): unknown => {
    if (!set || value === null || typeof value !== "object") return value
    if (Array.isArray(value)) return value.map((entry) => pick(entry, set))
    const from = value as Record<string, unknown>
    const result: Record<string, unknown> = {}
    for (const node of set.selections) {
      if (node.kind === "Field") {
        if (node.name.value in from)
          result[node.name.value] = pick(
            from[node.name.value],
            node.selectionSet
          )
      } else if (node.kind === "FragmentSpread") {
        const fragment = document.definitions.find(
          (entry) =>
            entry.kind === "FragmentDefinition" &&
            entry.name.value === node.name.value
        )
        if (fragment?.kind === "FragmentDefinition")
          Object.assign(result, pick(from, fragment.selectionSet))
      }
    }
    return result
  }
  const operation = document.definitions.find(
    (entry) => entry.kind === "OperationDefinition"
  )
  return pick(
    data,
    operation?.kind === "OperationDefinition"
      ? operation.selectionSet
      : undefined
  ) as never
}

let orders: Array<ReturnType<typeof order>>
let stations: Array<ReturnType<typeof station>>
let asked: string[]
let removedAtCheckIn: boolean
let live: Subject<{ field: string; order: ReturnType<typeof order> }>

function show() {
  const link = new ApolloLink((operation) => {
    const name = operation.operationName!
    asked.push(name)
    const reply = (data: Record<string, unknown>) =>
      new Observable<ApolloLink.Result>((observer) => {
        const timer = setTimeout(() => {
          observer.next({ data: answer(operation.query, data) })
          observer.complete()
        })
        return () => clearTimeout(timer)
      })
    const field = {
      KitchenOrderCreated: "orderCreated",
      StationAlarmCreated: "orderCreated",
      KitchenOrderStatusChanged: "orderStatusChanged",
      StationAlarmChanged: "orderStatusChanged",
    }[name]
    if (field)
      return new Observable<ApolloLink.Result>((observer) => {
        const events = live.subscribe((event) => {
          if (event.field === field)
            observer.next({
              data: answer(operation.query, { [field]: event.order }),
            })
        })
        return () => events.unsubscribe()
      })
    if (name === "Stations") return reply({ stations })
    if (name === "StationScreenSeen") {
      if (!removedAtCheckIn) return reply({ stationScreenSeen: true })
      stations = stations.filter(({ id }) => id !== "bar")
      return new Observable<ApolloLink.Result>((observer) =>
        observer.error(
          new CombinedGraphQLErrors({
            errors: [
              {
                message: "Station not found",
                extensions: { code: "NOT_FOUND" },
              },
            ],
          })
        )
      )
    }
    if (name === "KitchenActiveOrders" || name === "StationAlarmOrders")
      return reply({ activeOrders: orders })
    return new Observable<ApolloLink.Result>(() => undefined)
  })
  const client = new ApolloClient({ link, cache: createCache() })
  return render(
    <ApolloProvider client={client}>
      <KitchenDisplay />
      <StationAlarm />
    </ApolloProvider>
  )
}
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)))
const push = async (field: string, changed: ReturnType<typeof order>) => {
  orders = [...orders.filter(({ id }) => id !== changed.id), changed].filter(
    ({ status }) => status !== "CANCELLED"
  )
  act(() => live.next({ field, order: changed }))
  await settle()
}

beforeEach(() => {
  window.history.replaceState(null, "", "/")
  Element.prototype.scrollTo = () => undefined
  localStorage.setItem("pos.station-alarm", "on")
  localStorage.setItem("pos.station-screen", "bar")
  orders = [order(1)]
  stations = [station("kitchen", "Kitchen", true), station("bar", "Bar")]
  asked = []
  removedAtCheckIn = false
  live = new Subject()
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

it("keeps the board whole and live while the alarm reads the same orders", async () => {
  show()
  await screen.findByText(/Club 1/)
  await settle()
  await push("orderCreated", order(2))
  expect(screen.getByText(/Club 1/)).toBeTruthy()
  expect(screen.getByText(/Club 2/)).toBeTruthy()
  expect(screen.queryByText("The kitchen board is offline")).toBeNull()
  // One load each: a second means one query broke the other's cached orders.
  expect(asked.filter((name) => name === "KitchenActiveOrders")).toHaveLength(1)
  expect(asked.filter((name) => name === "StationAlarmOrders")).toHaveLength(1)
})

it("rings for the station's new order and stops when it is cancelled", async () => {
  show()
  await screen.findByText(/Club 1/)
  await settle()
  await push("orderCreated", order(2))
  expect(screen.getByRole("button", { name: "Silence the alarm" })).toBeTruthy()
  expect(screen.getByText(/Club 2/)).toBeTruthy()
  await push("orderStatusChanged", order(2, "CANCELLED", 2))
  expect(screen.queryByRole("button", { name: "Silence the alarm" })).toBeNull()
  expect(screen.queryByText(/Club 2/)).toBeNull()
})

it("moves to the default station when a check-in finds its own removed", async () => {
  removedAtCheckIn = true
  show()
  const notice = await screen.findByText(/It now shows Kitchen/)
  expect(within(notice).queryByText("Bar")).toBeNull()
  await waitFor(() =>
    expect(localStorage.getItem("pos.station-screen")).toBe("kitchen")
  )
  expect(screen.getByRole("heading", { name: "Kitchen" })).toBeTruthy()
})
