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

import { CashierDesk } from "./cashier-desk"

const calls = vi.hoisted(() => ({
  mutations: [] as Array<{ name: string; input: Record<string, unknown> }>,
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
    CounterPricingEstimate: {
      pricingEstimate: {
        subtotal: 2500,
        discount: 0,
        taxAmount: 0,
        taxLines: [],
        total: 2500,
      },
    },
  }
  const refetch = () => Promise.resolve({})
  return {
    useQuery: (document: DocumentNode) => ({
      data: queries[operationName(document)] ?? {
        currentShift: { id: "shift" },
      },
      loading: false,
      error: undefined,
      refetch,
    }),
    useMutation: (document: DocumentNode) => [
      ({ variables }: { variables: { input: Record<string, unknown> } }) => {
        const name = operationName(document)
        calls.mutations.push({ name, input: variables.input })
        return Promise.resolve({
          data:
            name === "CreateCounterOrder"
              ? { createOrder: { id: "o1", ticketNumber: "B1", total: 2500 } }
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
vi.mock("@/lib/use-media-query", () => ({ useMediaQuery: () => true }))
vi.mock("./cashier-live-orders", () => ({ CashierLiveOrders: () => null }))
vi.mock("./station-alarm", () => ({ StationAlarm: () => null }))
vi.mock("./receipt-dialog", () => ({ ReceiptDialog: () => null }))
vi.mock("./customer-lookup", () => ({ CustomerLookup: () => null }))

beforeEach(() => {
  calls.mutations = []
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
