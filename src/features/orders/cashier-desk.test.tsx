// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import type { DocumentNode, OperationDefinitionNode } from "graphql"

import { readQueue } from "@/features/offline/queue"
import { clearAuthSession, setAuthSession } from "@/lib/auth-token"
import { CashierDesk } from "./cashier-desk"

const calls = vi.hoisted(() => ({
  mutations: [] as Array<{ name: string; input: Record<string, unknown> }>,
  permissions: ["PAYMENTS_RECORD"],
  /** What the server charges for a gizzard; the till may show an older price. */
  serverPrice: 2500,
}))

function operationName(document: DocumentNode) {
  return (document.definitions[0] as OperationDefinitionNode).name?.value ?? ""
}

vi.mock("@apollo/client/react", () => {
  const menu = {
    menuCategories: [],
    menuItems: [
      {
        id: "gizzard",
        categoryId: "mains",
        name: "Gizzard",
        description: null,
        price: 2500,
        preparationTimeMinutes: null,
        available: true,
        imageUrl: null,
        modifierGroups: [],
      },
    ],
  }
  const queries: Record<string, unknown> = {
    CounterMenu: menu,
    FloorTables: {
      floorTables: [
        { id: "t10", label: "Table 10", area: null, visit: null },
        { id: "t2", label: "Table 2", area: "Patio", visit: { id: "v" } },
      ],
    },
  }
  // Only a fresh answer from the server has its new price.
  const refetch = () =>
    Promise.resolve({
      data: {
        ...menu,
        menuItems: [{ ...menu.menuItems[0], price: calls.serverPrice }],
      },
    })
  return {
    useQuery: (
      document: DocumentNode,
      options?: { variables?: { subtotal?: number } }
    ) => {
      const subtotal = options?.variables?.subtotal ?? 0
      return {
        data:
          operationName(document) === "CounterPricingEstimate"
            ? {
                pricingEstimate: {
                  subtotal,
                  discount: 0,
                  taxAmount: 0,
                  taxLines: [],
                  total: subtotal,
                },
              }
            : (queries[operationName(document)] ?? {
                currentShift: { id: "shift" },
              }),
        loading: false,
        error: undefined,
        refetch,
      }
    },
    useMutation: (document: DocumentNode) => [
      ({ variables }: { variables: { input: Record<string, unknown> } }) => {
        const name = operationName(document)
        calls.mutations.push({ name, input: variables.input })
        if (
          name === "CreateCounterOrder" &&
          variables.input.expectedTotal !== calls.serverPrice
        )
          return Promise.reject(
            Object.assign(new Error("Prices have changed."), {
              errors: [{ extensions: { code: "CONFLICT" } }],
            })
          )
        return Promise.resolve({
          data:
            name === "CreateCounterOrder"
              ? {
                  createOrder: {
                    id: "o1",
                    ticketNumber: "B1",
                    total: calls.serverPrice,
                  },
                }
              : {},
        })
      },
      { loading: false },
    ],
  }
})
vi.mock("@/components/language-provider", () => ({
  useLanguage: () => ({ t: (text: string) => text }),
}))
vi.mock("@/lib/auth-token", () => ({
  getAccessTokenProfile: () => ({
    role: "CASHIER",
    permissions: calls.permissions,
  }),
}))
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }))
vi.mock("./cashier-live-orders", () => ({ CashierLiveOrders: () => null }))
vi.mock("./station-alarm", () => ({ StationAlarm: () => null }))
vi.mock("./receipt-dialog", () => ({ ReceiptDialog: () => null }))
vi.mock("./customer-lookup", () => ({ CustomerLookup: () => null }))

beforeEach(() => {
  calls.mutations = []
  calls.permissions = ["PAYMENTS_RECORD"]
  calls.serverPrice = 2500
  localStorage.clear()
})
afterEach(cleanup)

const button = (name: string | RegExp) => screen.getByRole("button", { name })

async function openBagWithGizzard() {
  fireEvent.click(button("Add to order"))
  fireEvent.click(button(/^Bag/))
  await screen.findByRole("button", { name: /^Place order/ })
}

it("starts every sale on Cash, even after a sale by another method", async () => {
  render(<CashierDesk />)
  await openBagWithGizzard()
  expect(button("Cash").getAttribute("aria-pressed")).toBe("true")
  expect(button("Place order · Cash")).toBeTruthy()

  fireEvent.click(button("Transfer"))
  fireEvent.click(screen.getByRole("checkbox", { name: /confirmed/ }))
  fireEvent.click(button("Place order · Transfer"))
  await waitFor(() =>
    expect(calls.mutations.at(-1)).toMatchObject({
      name: "RecordCounterPayment",
      input: { method: "TRANSFER" },
    })
  )
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: /^Place order/ })).toBeNull()
  )

  await openBagWithGizzard()
  expect(button("Place order · Cash")).toBeTruthy()
})

it("clears the amount received before the next sale", async () => {
  render(<CashierDesk />)
  await openBagWithGizzard()
  const received = () =>
    screen.getByRole<HTMLInputElement>("textbox", {
      name: "Amount received in cedis",
    })
  fireEvent.change(received(), { target: { value: "100" } })
  fireEvent.click(button("Place order · Cash"))
  await waitFor(() =>
    expect(calls.mutations.at(-1)).toMatchObject({
      name: "RecordCounterPayment",
      input: { method: "CASH", amount: 10000 },
    })
  )
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: /^Place order/ })).toBeNull()
  )

  await openBagWithGizzard()
  expect(received().value).toBe("")
})

it("puts a dine-in order on the chosen table, for that sale only", async () => {
  render(<CashierDesk />)
  await openBagWithGizzard()
  expect(screen.queryByRole("combobox", { name: /^Table/ })).toBeNull()
  fireEvent.click(screen.getByRole("radio", { name: /^dine.in/i }))
  fireEvent.click(screen.getByRole("combobox", { name: "Table (optional)" }))
  const choice = await screen.findByRole("option", {
    name: "Table 2 · Patio (in use)",
  })
  fireEvent.pointerDown(choice, { pointerType: "mouse", button: 0 })
  fireEvent.click(choice, { detail: 1 })
  fireEvent.click(button("Place order · Cash"))
  await waitFor(() =>
    expect(
      calls.mutations.find(({ name }) => name === "CreateCounterOrder")?.input
    ).toMatchObject({ diningType: "DINE_IN", tableId: "t2" })
  )
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: /^Place order/ })).toBeNull()
  )

  calls.mutations = []
  await openBagWithGizzard()
  fireEvent.click(button("Place order · Cash"))
  await waitFor(() =>
    expect(
      calls.mutations.find(({ name }) => name === "CreateCounterOrder")?.input
    ).not.toHaveProperty("tableId")
  )
})

it("records MoMo sent to the restaurant's number, for staff allowed to", async () => {
  const { unmount } = render(<CashierDesk />)
  await openBagWithGizzard()
  expect(
    screen.queryByRole("button", { name: "MoMo to our number" })
  ).toBeNull()
  unmount()

  calls.permissions = ["PAYMENTS_RECORD", "PAYMENTS_RECORD_MANUAL"]
  render(<CashierDesk />)
  await openBagWithGizzard()
  fireEvent.click(button("MoMo to our number"))
  const place = () => button("Place order · MoMo to our number")
  expect(place().hasAttribute("disabled")).toBe(true)
  fireEvent.click(screen.getByRole("checkbox", { name: /has arrived/ }))
  fireEvent.click(place())
  expect((await screen.findByRole("alert")).textContent).toContain("network")
  expect(calls.mutations).toEqual([])

  fireEvent.click(button("Telecel"))
  fireEvent.click(place())
  await waitFor(() =>
    expect(calls.mutations.at(-1)).toMatchObject({
      name: "RecordManualMomoPayment",
      input: { orderId: "o1", amount: 2500, network: "VODAFONE" },
    })
  )
})

it("shows the new total when a price changed, and takes no money before it is confirmed", async () => {
  render(<CashierDesk />)
  await openBagWithGizzard()
  calls.serverPrice = 3000
  fireEvent.click(button("Place order · Cash"))
  await screen.findByText("Prices have changed.")
  expect(calls.mutations.map(({ name }) => name)).toEqual([
    "CreateCounterOrder",
  ])
  expect(calls.mutations[0].input.expectedTotal).toBe(2500)
  await waitFor(() =>
    expect(screen.getAllByText(/30\.00/).length).toBeGreaterThan(0)
  )

  fireEvent.click(button("Place order · Cash"))
  await waitFor(() =>
    expect(calls.mutations.at(-1)).toMatchObject({
      name: "RecordCounterPayment",
      input: { amount: 3000 },
    })
  )
  const [refused, placed] = calls.mutations
  expect(placed.input.expectedTotal).toBe(3000)
  // The same sale, so an order the till never heard back about isn't repeated.
  expect(placed.input.idempotencyKey).toBe(refused.input.idempotencyKey)
})

it("queues offline orders at the price the till charged, with nothing to refuse them", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  const profile = btoa(
    JSON.stringify({
      sub: "u1",
      restaurantId: "r1",
      name: "Ama",
      role: "CASHIER",
    })
  )
  setAuthSession({ accessToken: `h.${profile}.s`, refreshToken: "r" })
  try {
    render(<CashierDesk />)
    await openBagWithGizzard()
    calls.serverPrice = 3000
    fireEvent.click(button("Place order · Cash"))
    await waitFor(() => expect(readQueue()).toHaveLength(1))
    const [{ input }] = readQueue()
    expect(input).toMatchObject({ offlineTotal: 2500 })
    expect(input).not.toHaveProperty("expectedTotal")
    expect(calls.mutations).toEqual([])
  } finally {
    clearAuthSession()
    vi.restoreAllMocks()
  }
})
