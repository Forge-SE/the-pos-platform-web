// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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
  favourites: [] as string[],
}))

function operationName(document: DocumentNode) {
  return (document.definitions[0] as OperationDefinitionNode).name?.value ?? ""
}

vi.mock("@apollo/client/react", () => {
  const group = (
    id: string,
    name: string,
    minSelections: number,
    maxSelections: number,
    options: Array<[string, string, number]>
  ) => ({
    id,
    name,
    minSelections,
    maxSelections,
    options: options.map(([key, label, priceDelta]) => ({
      id: key,
      name: label,
      priceDelta,
      active: true,
    })),
  })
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
      {
        id: "latte",
        categoryId: "drinks",
        name: "Latte",
        description: null,
        price: 3000,
        preparationTimeMinutes: null,
        available: true,
        imageUrl: null,
        modifierGroups: [
          group("size", "Size", 1, 1, [
            ["small", "Small", 0],
            ["large", "Large", 500],
          ]),
          group("milk", "Milk", 0, 1, [["oat", "Oat", 300]]),
          group("extras", "Extras", 0, 2, [
            ["shot", "Extra shot", 400],
            ["syrup", "Syrup", 200],
            ["cream", "Cream", 100],
          ]),
        ],
      },
    ],
  }
  const queries: Record<string, unknown> = {
    CounterMenu: menu,
    TillUpsells: {
      tillUpsells: {
        get favouriteItemIds() {
          return calls.favourites
        },
        pairings: [
          {
            itemId: "latte",
            categoryId: null,
            suggestedItemId: "gizzard",
            suggestedCategoryId: null,
          },
          {
            itemId: null,
            categoryId: "mains",
            suggestedItemId: null,
            suggestedCategoryId: "drinks",
          },
        ],
      },
    },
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
vi.mock("@/lib/auth-token", async (original) => ({
  ...(await original<object>()),
  getAccessTokenProfile: () => ({
    sub: "cashier",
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
  calls.favourites = []
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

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

const pressed = (name: string | RegExp) =>
  button(name).getAttribute("aria-pressed")

it("enters options in one tap each, and charges for them", async () => {
  render(<CashierDesk />)
  // A required choice is already made; tapping it again can't clear it.
  fireEvent.click(button("Small"))
  expect(pressed("Small")).toBe("true")
  fireEvent.click(button(/^Large/))
  expect(pressed("Small")).toBe("false")
  fireEvent.click(button(/^Oat/))
  fireEvent.click(button(/^Extra shot/))
  fireEvent.click(button(/^Syrup/))
  // Two extras at most.
  expect(button(/^Cream/)).toHaveProperty("disabled", true)
  fireEvent.click(button(/^Syrup/))
  fireEvent.click(button(/^Add to order GH.*42\.00/))
  // The next one starts fresh.
  expect(pressed("Small")).toBe("true")
  expect(pressed(/^Oat/)).toBe("false")

  fireEvent.click(button(/^Bag/))
  expect(await screen.findByText("Large · Oat · Extra shot")).toBeTruthy()
  fireEvent.click(button("Place order · Cash"))
  await waitFor(() =>
    expect(
      calls.mutations.find(({ name }) => name === "CreateCounterOrder")?.input
        .items
    ).toEqual([
      {
        menuItemId: "latte",
        quantity: 1,
        modifierOptionIds: ["large", "oat", "shot"],
        notes: null,
      },
    ])
  )
})

it("carries tapped options into the full dialog, but not into the next sale", async () => {
  render(<CashierDesk />)
  fireEvent.click(button(/^Oat/))
  // The dish without options has this button too, and comes first.
  fireEvent.click(
    screen.getAllByRole("button", { name: "Add with a kitchen note" })[1]
  )
  const dialog = await screen.findByRole("dialog")
  expect(
    within(dialog)
      .getByRole("button", { name: /^Oat/ })
      .getAttribute("aria-pressed")
  ).toBe("true")
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(pressed(/^Oat/)).toBe("true")

  await openBagWithGizzard()
  fireEvent.click(button("Place order · Cash"))
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: /^Place order/ })).toBeNull()
  )
  expect(pressed(/^Oat/)).toBe("false")
})

it("totals quick options the same while offline", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  render(<CashierDesk />)
  fireEvent.click(button(/^Large/))
  fireEvent.click(button(/^Oat/))
  fireEvent.click(button(/^Add to order GH/))
  fireEvent.click(button(/^Bag/))
  fireEvent.click(await screen.findByRole("button", { name: /^Place order/ }))
  await waitFor(() => expect(readQueue()).toHaveLength(1))
  expect(readQueue()[0]).toMatchObject({
    amount: 3800,
    input: {
      offlineTotal: 3800,
      items: [{ menuItemId: "latte", modifierOptionIds: ["large", "oat"] }],
    },
  })
})

it("offers what goes with the order, and says which lines came from it", async () => {
  // The latte the prompt adds comes to GHS 30 on top of the gizzard.
  calls.serverPrice = 5500
  render(<CashierDesk />)
  expect(
    screen.queryByRole("region", { name: "Offer with this order" })
  ).toBeNull()
  fireEvent.click(button("Add to order"))
  fireEvent.click(button("Add Latte"))
  // It needs a size, so the cashier chooses that first.
  const dialog = await screen.findByRole("dialog", { name: "Latte" })
  fireEvent.click(within(dialog).getByRole("button", { name: /^Add to order/ }))
  await waitFor(() =>
    expect(
      screen.queryByRole("region", { name: "Offer with this order" })
    ).toBeNull()
  )
  fireEvent.click(button(/^Bag/))
  fireEvent.click(await screen.findByRole("button", { name: /^Place order/ }))
  await waitFor(() =>
    expect(calls.mutations.map(({ name }) => name)).toContain(
      "CreateCounterOrder"
    )
  )
  const items = calls.mutations.find(
    ({ name }) => name === "CreateCounterOrder"
  )?.input.items as Array<Record<string, unknown>>
  expect(items[0]).not.toHaveProperty("suggested")
  expect(items[1]).toMatchObject({ menuItemId: "latte", suggested: true })
})

it("hides the offers until the next dish is added", () => {
  render(<CashierDesk />)
  fireEvent.click(button("Add to order"))
  fireEvent.click(button("Hide suggestions"))
  expect(screen.queryByRole("button", { name: "Add Latte" })).toBeNull()
  fireEvent.click(button("Add to order"))
  expect(button("Add Latte")).toBeTruthy()
})

it("puts a person's favourites first", () => {
  calls.favourites = ["latte"]
  render(<CashierDesk />)
  expect(
    screen.getAllByRole("heading", { level: 2 }).map((dish) => dish.textContent)
  ).toEqual(["Latte", "Gizzard"])
  expect(button("Favourite: Latte").getAttribute("aria-pressed")).toBe("true")
  expect(button("Favourite: Gizzard").getAttribute("aria-pressed")).toBe(
    "false"
  )
})
