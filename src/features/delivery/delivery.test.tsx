// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import type { DocumentNode, OperationDefinitionNode } from "graphql"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { rings } from "@/features/orders/station-rules"
import {
  playStationChime,
  stopStationChime,
} from "@/features/orders/station-chime"
import { batchTicketText, ticketText } from "@/features/stations/model"
import { SettingsDialog } from "@/components/settings/settings-layout"
import { DeliveryOrders } from "./delivery-orders"
import { IntegrationsSettings } from "./integrations-settings"
import { channelLabel, countdown, secondsToAccept } from "./model"
import type { DeliveryOrder, DeliveryPlatform } from "./model"

const runtime = vi.hoisted(() => ({
  orders: [] as unknown[],
  platforms: [] as unknown[],
  mutate: vi.fn(),
  refetch: vi.fn(),
  role: "CASHIER",
}))
const nameOf = (document: DocumentNode) =>
  (
    document.definitions.find(
      ({ kind }) => kind === "OperationDefinition"
    ) as OperationDefinitionNode
  ).name!.value
vi.mock("@apollo/client/react", () => ({
  useQuery: (document: DocumentNode) => ({
    data:
      nameOf(document) === "DeliveryOrders"
        ? { deliveryOrders: runtime.orders }
        : { deliveryPlatforms: runtime.platforms },
    loading: false,
    refetch: runtime.refetch,
  }),
  useSubscription: () => undefined,
  useMutation: (document: DocumentNode) => [
    (options: { variables: unknown }) =>
      runtime.mutate(nameOf(document), options.variables),
    { loading: false },
  ],
}))
vi.mock("@/features/orders/station-chime", () => ({
  playStationChime: vi.fn(),
  stopStationChime: vi.fn(),
}))
vi.mock("@/lib/use-session-profile", () => ({
  useSessionProfile: () => ({ sub: "me", role: runtime.role }),
}))
vi.mock("@/components/ui/toaster", () => ({ toast: vi.fn() }))

const waiting = (change: Partial<DeliveryOrder> = {}): DeliveryOrder => ({
  id: "d1",
  platformName: "Some App",
  number: "4821",
  status: "WAITING",
  customerName: "Kofi",
  note: null,
  items: [
    {
      name: "Jollof",
      quantity: 2,
      notes: "No pepper",
      options: [{ name: "Large" }],
    },
  ],
  total: 13000,
  acceptBy: new Date(Date.now() + 5 * 60_000).toISOString(),
  ticketNumber: null,
  syncFailed: false,
  ...change,
})

beforeEach(() => {
  vi.clearAllMocks()
  runtime.orders = []
  runtime.platforms = []
  runtime.role = "CASHIER"
  runtime.mutate.mockResolvedValue({ data: {} })
  runtime.refetch.mockResolvedValue({})
  window.history.replaceState(null, "", "/settings")
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as never
})
afterEach(cleanup)

describe("waiting delivery orders", () => {
  it("shows nothing and stays quiet when there is nothing to do", () => {
    const { container } = render(<DeliveryOrders />)
    expect(container.innerHTML).toBe("")
    expect(playStationChime).not.toHaveBeenCalled()
  })

  it("rings, counts down and accepts", async () => {
    runtime.orders = [waiting()]
    render(<DeliveryOrders />)
    expect(playStationChime).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("article", { name: "Some App 4821" })).toBeTruthy()
    expect(screen.getByText(/^[45]:\d\d$/)).toBeTruthy()
    expect(screen.getByText("Large")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Accept" }))
    await waitFor(() => expect(runtime.refetch).toHaveBeenCalled())
    expect(runtime.mutate).toHaveBeenCalledWith("AcceptDeliveryOrder", {
      id: "d1",
    })
  })

  it("asks why before it rejects", async () => {
    runtime.orders = [waiting()]
    render(<DeliveryOrders />)
    fireEvent.click(screen.getByRole("button", { name: "Reject" }))
    expect(runtime.mutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Too busy" }))
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenCalledWith("RejectDeliveryOrder", {
        id: "d1",
        reason: "Too busy",
      })
    )
  })

  it("says why an order could not be accepted", async () => {
    runtime.orders = [waiting()]
    runtime.mutate.mockRejectedValue(
      new Error("Open a shift before accepting delivery orders.")
    )
    render(<DeliveryOrders />)
    fireEvent.click(screen.getByRole("button", { name: "Accept" }))
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /Open a shift/
    )
  })

  it("goes quiet when silenced, and rings again for the next order", () => {
    runtime.orders = [waiting()]
    const { rerender } = render(<DeliveryOrders />)
    fireEvent.click(screen.getByRole("button", { name: "Silence the alarm" }))
    expect(stopStationChime).toHaveBeenCalled()
    fireEvent.click(
      screen.getByRole("button", { name: "Hide delivery orders" })
    )
    expect(screen.queryByRole("article")).toBeNull()
    vi.mocked(playStationChime).mockClear()
    runtime.orders = [waiting(), waiting({ id: "d2", number: "77" })]
    rerender(<DeliveryOrders />)
    expect(playStationChime).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole("article")).toHaveLength(2)
  })

  it("shows an owner the order without ringing", () => {
    runtime.role = "OWNER"
    runtime.orders = [waiting()]
    render(<DeliveryOrders />)
    expect(screen.getByRole("article")).toBeTruthy()
    expect(playStationChime).not.toHaveBeenCalled()
  })

  it("offers to send a status again, without an alarm", async () => {
    runtime.orders = [
      waiting({ status: "ACCEPTED", syncFailed: true, ticketNumber: "T7" }),
    ]
    render(<DeliveryOrders />)
    expect(playStationChime).not.toHaveBeenCalled()
    expect(screen.getByText("Some App 4821 · T7")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenCalledWith("RetryDeliverySync", {
        id: "d1",
      })
    )
    await screen.findByRole("button", { name: "Trying again…" })
  })
})

describe("integrations settings", () => {
  const platform = (change: Partial<DeliveryPlatform> = {}) => ({
    key: "some_app",
    name: "Some App",
    usesOAuth: true,
    store: null,
    ...change,
  })
  const store = {
    id: "s1",
    name: "Osu branch",
    autoAccept: false,
    acceptMinutes: 7,
  }
  const show = () =>
    render(
      <SettingsDialog
        open
        onOpenChange={() => undefined}
        label="Settings"
        items={[]}
        section="integrations"
        onSectionChange={() => undefined}
      >
        <IntegrationsSettings />
      </SettingsDialog>
    )

  it("says plainly that no delivery app is available yet", () => {
    show()
    expect(screen.getByText("No delivery app is available yet")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Link store" })).toBeNull()
  })

  it("finishes a link once and takes the code out of the address", async () => {
    window.history.replaceState(
      null,
      "",
      "/settings?settings=integrations&code=c1&state=s1"
    )
    runtime.platforms = [platform()]
    const { rerender } = show()
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenCalledWith("FinishDeliveryLink", {
        state: "s1",
        code: "c1",
      })
    )
    rerender(<IntegrationsSettingsInDialog />)
    await act(async () => undefined)
    expect(runtime.mutate).toHaveBeenCalledTimes(1)
    expect(window.location.search).toBe("?settings=integrations")
  })

  it("explains when the manager said no on the platform", async () => {
    window.history.replaceState(null, "", "/settings?error=denied&state=s1")
    runtime.platforms = [platform()]
    show()
    expect((await screen.findByRole("alert")).textContent).toMatch(/not linked/)
    expect(runtime.mutate).not.toHaveBeenCalled()
  })

  it("asks for a code when the platform has no sign-in page", async () => {
    runtime.platforms = [platform({ usesOAuth: false })]
    runtime.mutate.mockResolvedValue({
      data: { startDeliveryLink: { state: "s2", url: null } },
    })
    show()
    fireEvent.click(screen.getByRole("button", { name: "Link store" }))
    fireEvent.change(
      await screen.findByLabelText("Code from the delivery app"),
      {
        target: { value: "abc" },
      }
    )
    fireEvent.click(screen.getByRole("button", { name: "Link store" }))
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenCalledWith("FinishDeliveryLink", {
        state: "s2",
        code: "abc",
      })
    )
  })

  it("changes auto-accept and the time limit, and asks before unlinking", async () => {
    runtime.platforms = [platform({ store })]
    show()
    fireEvent.click(
      screen.getByRole("switch", { name: "Accept orders automatically" })
    )
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenLastCalledWith("UpdateDeliveryStore", {
        id: "s1",
        autoAccept: true,
        acceptMinutes: 7,
      })
    )
    fireEvent.change(screen.getByLabelText("Time to accept"), {
      target: { value: "15" },
    })
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenLastCalledWith("UpdateDeliveryStore", {
        id: "s1",
        autoAccept: false,
        acceptMinutes: 15,
      })
    )
    fireEvent.click(screen.getByRole("button", { name: "Unlink" }))
    expect(runtime.mutate).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole("button", { name: "Unlink store" }))
    await waitFor(() =>
      expect(runtime.mutate).toHaveBeenLastCalledWith("UnlinkDeliveryStore", {
        id: "s1",
      })
    )
  })

  function IntegrationsSettingsInDialog() {
    return (
      <SettingsDialog
        open
        onOpenChange={() => undefined}
        label="Settings"
        items={[]}
        section="integrations"
        onSectionChange={() => undefined}
      >
        <IntegrationsSettings />
      </SettingsDialog>
    )
  }
})

describe("delivery orders in the kitchen", () => {
  const order = {
    ticketNumber: "T7",
    notes: null,
    createdAt: "2026-12-24T12:00:00Z",
    orderPoint: null,
    guestProfile: null,
    declaredPayment: null,
    delivery: { platformName: "Some App", number: "4821", syncFailed: false },
    items: [
      {
        id: "i1",
        menuItemId: null,
        name: "Mystery box",
        quantity: 1,
        notes: null,
        stationId: null,
        modifiers: [],
      },
      {
        id: "i2",
        menuItemId: "m1",
        name: "Jollof",
        quantity: 2,
        notes: null,
        stationId: null,
        modifiers: [],
      },
    ],
  }

  it("prints the platform, its number, and what isn't on the menu", () => {
    for (const text of [
      ticketText("Kitchen", order),
      batchTicketText("Kitchen", [order]),
    ]) {
      expect(text).toContain("T7  Some App 4821")
      expect(text).toContain("1 x Mystery box\n    * Not on your menu")
      expect(text.match(/Not on your menu/g)).toHaveLength(1)
    }
    expect(ticketText("Kitchen", { ...order, delivery: null })).not.toContain(
      "Not on your menu"
    )
  })

  it("rings for an auto-accepted order saved under the person's own name", () => {
    const mine = { status: "NEW", createdBy: { id: "me" } }
    expect(rings("BOTH", { ...mine, channel: "delivery:some_app" }, "me")).toBe(
      true
    )
    expect(rings("BOTH", { ...mine, channel: "counter" }, "me")).toBe(false)
  })

  it("names channels and counts down", () => {
    expect(channelLabel("delivery:some_app")).toBe("Some app")
    expect(channelLabel("counter")).toBe("Till")
    expect(countdown(65)).toBe("1:05")
    expect(secondsToAccept(new Date(1000).toISOString(), 5000)).toBe(0)
  })
})
