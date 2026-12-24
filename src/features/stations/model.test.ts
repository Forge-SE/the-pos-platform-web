import { describe, expect, it } from "vitest"

import { ticketStatusAt } from "@/features/orders/station-rules"
import {
  atStation,
  batchLines,
  batchTicketText,
  secondsLeft,
  splitBatches,
  ticketText,
} from "./model"
import type { StationTicket } from "./model"

const ticket = (
  stationId: string,
  status: StationTicket["status"],
  batchId: string | null = null
): StationTicket => ({
  id: `${stationId}-${Math.random()}`,
  stationId,
  stationName: stationId === "bar" ? "Bar" : "Kitchen",
  status,
  batchId,
  batchClosesAt: null,
})
const item = (name: string, stationId: string | null, quantity = 1) => ({
  id: name,
  name,
  quantity,
  notes: null as string | null,
  stationId,
  modifiers: [] as Array<{ name: string }>,
})
const order = (id: string, stationTickets: StationTicket[]) => ({
  id,
  ticketNumber: id,
  status: "PREPARING" as const,
  notes: null,
  createdAt: "2027-02-03T12:30:00.000Z",
  items: [item("Club", "bar", 2), item("Jollof", "kitchen")],
  stationTickets,
})
const bar = { id: "bar", isDefault: false }
const kitchen = { id: "kitchen", isDefault: true }

describe("what a station sees", () => {
  it("shows only its own items, at its own stage, and who is still working", () => {
    const whole = order("T1", [
      ticket("bar", "READY"),
      ticket("kitchen", "NEW"),
    ])
    expect(atStation(whole, bar)).toMatchObject({
      status: "READY",
      items: [{ name: "Club" }],
      waitingFor: ["Kitchen"],
    })
    expect(atStation(whole, kitchen)).toMatchObject({ status: "NEW" })
    expect(atStation({ ...whole, status: "READY" }, bar)?.waitingFor).toEqual(
      []
    )
  })

  it("hides an order it makes none of", () => {
    expect(atStation(order("T1", [ticket("kitchen", "NEW")]), bar)).toBeNull()
  })

  it("shows an order from before there were stations to the default one", () => {
    const old = order("T1", [])
    expect(atStation(old, kitchen)).toBe(old)
    expect(atStation(old, bar)).toBeNull()
  })

  it("rings only for its own tickets", () => {
    const whole = {
      ...order("T1", [ticket("kitchen", "NEW")]),
      status: "NEW" as const,
    }
    expect(ticketStatusAt(whole, "bar")).toBe("ELSEWHERE")
    expect(ticketStatusAt(whole, "kitchen")).toBe("NEW")
    expect(ticketStatusAt(whole, null)).toBe("NEW")
  })

  it("stops ringing when the order is cancelled, though its ticket stays new", () => {
    for (const status of ["CANCELLED", "COMPLETED"])
      expect(
        ticketStatusAt(
          { status, stationTickets: [ticket("bar", "NEW")] },
          "bar"
        )
      ).toBe(status)
  })
})

describe("batches", () => {
  const seen = (id: string, batch: string | null, status = "NEW") =>
    atStation(
      order(id, [ticket("bar", status as StationTicket["status"], batch)]),
      bar
    )!

  it("groups a batch, but leaves one ticket and finished ones on their own", () => {
    const entries = splitBatches([
      seen("T1", "a"),
      seen("T2", null),
      seen("T3", "a"),
      seen("T4", "b"),
    ])
    expect(
      entries.map((entry) =>
        "batch" in entry
          ? entry.batch.orders.map(({ id }) => id)
          : entry.order.id
      )
    ).toEqual([["T1", "T3"], "T2", "T4"])
    expect(
      splitBatches([seen("T1", "a", "READY"), seen("T2", "a", "READY")])
    ).toHaveLength(2)
  })

  it("adds the same item up across orders and keeps different notes apart", () => {
    const [first, second] = [seen("T1", "a"), seen("T2", "a")]
    second.items = [
      item("Club", "bar", 4),
      { ...item("Club", "bar"), notes: "No ice" },
    ]
    const lines = batchLines([first, second])
    expect(
      lines.map((line) => [
        line.quantity,
        line.name,
        line.notes,
        line.for.map((entry) => [entry.order.id, entry.quantity]),
      ])
    ).toEqual([
      [
        6,
        "Club",
        null,
        [
          ["T1", 2],
          ["T2", 4],
        ],
      ],
      [1, "Club", "No ice", [["T2", 1]]],
    ])
  })

  it("counts down to when the batch closes", () => {
    const now = Date.parse("2027-02-03T12:30:00Z")
    expect(secondsLeft("2027-02-03T12:30:20Z", now)).toBe(20)
    expect(secondsLeft("2027-02-03T12:29:00Z", now)).toBe(0)
    expect(secondsLeft(null, now)).toBe(0)
  })
})

it("prints the station, order, table, items, allergies and notes", () => {
  const plain = { ...order("T0001", []), notes: "Birthday" }
  const text = ticketText("Bar", {
    ...plain,
    orderPoint: { id: "p", label: "Table 4", kind: "TABLE" },
    guestProfile: {
      displayName: null,
      allergies: ["Peanuts"],
      dietaryPreferences: [],
      allergyNotes: null,
    },
  })
  for (const part of [
    "BAR",
    "T0001  Table 4",
    "2 x Club",
    "ALLERGIES: Peanuts",
    "Note: Birthday",
  ])
    expect(text).toContain(part)
  expect(ticketText("Bar", plain)).not.toContain("ALLERGIES")
})

it("prints a batch with totals, who each is for, and each order's allergies", () => {
  const text = batchTicketText("Bar", [
    {
      ...order("T1", []),
      items: [item("Club", "bar", 2)],
      guestProfile: {
        displayName: null,
        allergies: ["MILK"],
        dietaryPreferences: [],
        allergyNotes: null,
      },
    },
    { ...order("T2", []), items: [item("Club", "bar", 4)], notes: "Hurry" },
  ])
  expect(text).toContain("6 x Club\n    2 for T1\n    4 for T2")
  expect(text).toContain("T1:\nALLERGIES: Dairy")
  expect(text).toContain("T2:\nNote: Hurry")
})
