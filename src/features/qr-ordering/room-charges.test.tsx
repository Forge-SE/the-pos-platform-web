// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import {
  ACCEPT_ROOM_CHARGE,
  REFUSE_ROOM_CHARGE,
  ROOM_CHARGES,
} from "./operations"
import type { RoomCharge } from "./operations"
import { RoomCharges } from "./room-charges"

const runtime = vi.hoisted(() => ({ allowed: true }))
vi.mock("@/lib/permissions", () => ({ hasPermission: () => runtime.allowed }))

beforeEach(() => {
  runtime.allowed = true
})
afterEach(cleanup)

const charge: RoomCharge = {
  id: "c1",
  guestName: "Ama Mensah",
  roomNumber: "240",
  pointLabel: "Room 204",
  total: 9000,
  notes: null,
  createdAt: "2026-12-28T10:00:00Z",
  expiresAt: "2026-12-28T10:30:00Z",
  items: [{ name: "Club", quantity: 2, options: [], notes: null }],
}

function show() {
  const accepted = vi.fn()
  const refused = vi.fn()
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: ROOM_CHARGES },
          result: { data: { roomCharges: [charge] } },
        },
        // Once answered, there is nothing left to check.
        {
          request: { query: ROOM_CHARGES },
          result: { data: { roomCharges: [] } },
        },
        {
          request: {
            query: ACCEPT_ROOM_CHARGE,
            variables: (variables: unknown) => {
              accepted(variables)
              return true
            },
          },
          result: {
            data: { acceptRoomCharge: { id: "o1", ticketNumber: "H1" } },
          },
        },
        {
          request: {
            query: REFUSE_ROOM_CHARGE,
            variables: (variables: unknown) => {
              refused(variables)
              return true
            },
          },
          result: { data: { refuseRoomCharge: true } },
        },
      ]}
    >
      <RoomCharges changes={0} now={Date.parse("2026-12-28T10:05:00Z")} />
    </MockedProvider>
  )
  return { accepted, refused }
}

it("shows what the guest typed beside the room they scanned, and accepts it", async () => {
  const { accepted } = show()
  expect(await screen.findByText("Ama Mensah")).toBeTruthy()
  expect(screen.getByText("240")).toBeTruthy()
  expect(screen.getByText("Room 204")).toBeTruthy()
  fireEvent.click(screen.getByRole("button", { name: "Accept" }))
  await vi.waitFor(() => expect(screen.queryByText("Ama Mensah")).toBeNull())
  expect(accepted).toHaveBeenCalledWith({ id: "c1" })
})

it("asks why before refusing", async () => {
  const { refused } = show()
  fireEvent.click(await screen.findByRole("button", { name: "Refuse" }))
  expect(refused).not.toHaveBeenCalled()
  fireEvent.click(
    screen.getByRole("button", { name: "Name and room don’t match" })
  )
  await vi.waitFor(() =>
    expect(refused).toHaveBeenCalledWith({
      id: "c1",
      reason: "Name and room don’t match",
    })
  )
})

it("asks for nothing when this person can't take payments", () => {
  runtime.allowed = false
  show()
  expect(screen.queryByText("Room charges to check")).toBeNull()
})
