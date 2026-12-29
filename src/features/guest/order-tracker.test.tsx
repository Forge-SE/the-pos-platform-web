// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { TrackedOrder } from "./operations"
import { ordersToShow, progressSteps, timeLeft } from "./order-progress"
import { OrderStatusCard, OrdersSheet } from "./order-tracker"

const NOW = Date.parse("2026-12-25T20:00:00Z")
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()

const order = (over: Partial<TrackedOrder> = {}): TrackedOrder => ({
  id: "o1",
  ticketNumber: "H0005",
  status: "PREPARING",
  channel: "qr_table",
  subtotal: 3300,
  taxAmount: 0,
  tip: 0,
  total: 3300,
  declaredPaymentMethod: null,
  declaredCashTendered: null,
  changeDue: null,
  paid: false,
  createdAt: ago(10),
  preparingAt: ago(8),
  readyAt: null,
  completedAt: null,
  cancelledAt: null,
  estimatedReadyAt: ago(-12),
  parts: [],
  items: [
    {
      name: "Club",
      quantity: 1,
      unitPrice: 3300,
      lineTotal: 3300,
      notes: null,
      modifiers: [{ name: "Large", priceDelta: 800 }],
    },
  ],
  ...over,
})
const states = (over: Partial<TrackedOrder>) =>
  progressSteps(order(over)).map((step) => `${step.label}: ${step.state}`)

describe("order progress (OVA-171)", () => {
  it("marks each step for a table order", () => {
    expect(states({})).toEqual([
      "Order sent: done",
      "Being prepared: current",
      "Ready: next",
      "Served: next",
    ])
    expect(states({ status: "COMPLETED" })).toEqual([
      "Order sent: done",
      "Being prepared: done",
      "Ready: done",
      "Served: done",
    ])
  })

  it("speaks of collecting at a counter, delivering to a room, and cancelling", () => {
    expect(states({ channel: "qr_walk_in", status: "READY" })).toEqual([
      "Order sent: done",
      "Being prepared: done",
      "Ready to collect: current",
      "Collected: next",
    ])
    expect(states({ channel: "qr_room", status: "READY" })).toEqual([
      "Order sent: done",
      "Being prepared: done",
      "On its way: current",
      "Delivered: next",
    ])
    expect(states({ status: "CANCELLED" })).toEqual([
      "Order sent: done",
      "Cancelled: current",
    ])
  })

  it("counts down only while there is an estimate and food to wait for", () => {
    expect(timeLeft(order(), NOW)).toBe("About 12 min")
    expect(timeLeft(order({ estimatedReadyAt: ago(3) }), NOW)).toBe(
      "Any minute now"
    )
    expect(timeLeft(order({ estimatedReadyAt: null }), NOW)).toBeNull()
    expect(timeLeft(order({ status: "READY" }), NOW)).toBeNull()
  })

  it("shows orders in progress, then briefly one that just finished", () => {
    const done = order({ id: "o2", status: "COMPLETED", completedAt: ago(2) })
    const forgotten = order({ id: "o3", status: "READY", createdAt: ago(500) })
    const ids = (orders: TrackedOrder[]) =>
      ordersToShow(orders, NOW).map((entry) => entry.id)
    expect(ids([done, order(), forgotten])).toEqual(["o1"])
    const ready = order({ id: "o4", status: "READY", createdAt: ago(20) })
    expect(ids([order({ status: "NEW" }), order(), ready])).toEqual([
      "o4",
      "o1",
      "o1",
    ])
    expect(ids([done, forgotten])).toEqual(["o2"])
    expect(ids([{ ...done, completedAt: ago(11) }])).toEqual([])
  })
})

describe("order tracker", () => {
  afterEach(cleanup)

  it("opens the timeline from the status card", () => {
    const onOpen = vi.fn()
    render(
      <OrderStatusCard
        orders={[order(), order({ id: "o2" })]}
        now={NOW}
        onOpen={onOpen}
      />
    )
    expect(screen.getByText("About 12 min")).toBeTruthy()
    expect(screen.getByText(/1 more in progress/)).toBeTruthy()
    fireEvent.click(
      screen.getByRole("button", { name: /H0005: Being prepared/ })
    )
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it("says a new order is on its way instead of looking empty", () => {
    const sheet = (loading: boolean) => (
      <OrdersSheet
        open
        onOpenChange={vi.fn()}
        orders={[]}
        now={NOW}
        currency="GHS"
        loading={loading}
        error={null}
      />
    )
    const { rerender } = render(sheet(true))
    expect(
      screen.getByRole("status", { name: /order's progress/ })
    ).toBeTruthy()
    expect(screen.queryByText(/Orders you place here/)).toBeNull()
    rerender(sheet(false))
    expect(screen.getByText(/Orders you place here/)).toBeTruthy()
  })

  it("shows how far each station's part has got", () => {
    render(
      <OrdersSheet
        open
        onOpenChange={vi.fn()}
        orders={[
          order({
            parts: [
              { name: "Drinks", status: "READY" },
              { name: "Food", status: "NEW" },
            ],
          }),
        ]}
        now={NOW}
        currency="GHS"
        loading={false}
        error={null}
      />
    )
    expect(screen.getByText("Drinks").parentElement?.textContent).toMatch(
      /Ready/
    )
    expect(screen.getByText("Food")).toBeTruthy()
  })

  it("lists live orders with their steps and earlier ones below", () => {
    render(
      <OrdersSheet
        open
        onOpenChange={vi.fn()}
        orders={[
          order(),
          order({
            id: "o2",
            ticketNumber: "H0001",
            status: "COMPLETED",
            completedAt: ago(60),
          }),
        ]}
        now={NOW}
        currency="GHS"
        loading={false}
        error={null}
      />
    )
    expect(
      document.querySelector('[aria-current="step"]')?.textContent
    ).toContain("Being prepared")
    expect(screen.getByText("Earlier")).toBeTruthy()
    expect(screen.getByText("#H0001")).toBeTruthy()
  })
})
