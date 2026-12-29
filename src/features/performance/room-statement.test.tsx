// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import {
  ORDER_POINTS,
  ROOM_CHARGE_STATEMENT,
} from "@/features/qr-ordering/operations"
import type { OrderPoint } from "@/features/qr-ordering/operations"
import { RoomStatement } from "./room-statement"

const runtime = vi.hoisted(() => ({ download: vi.fn() }))
vi.mock("@/lib/download-csv", () => ({ downloadCsv: runtime.download }))

afterEach(cleanup)

const point: OrderPoint = {
  id: "p1",
  kind: "ROOM",
  label: "Room 204",
  area: null,
  active: true,
  orderingPaused: false,
  url: "https://order.example.com/r/hotel?t=abc",
  tokenRotatedAt: "2026-12-01T10:00:00Z",
  createdAt: "2026-12-01T10:00:00Z",
}

function show(kind: OrderPoint["kind"]) {
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: ORDER_POINTS },
          result: { data: { orderPoints: [{ ...point, kind }] } },
        },
        {
          request: { query: ROOM_CHARGE_STATEMENT, variables: { date: null } },
          result: {
            data: {
              roomChargeStatement: {
                date: "2026-12-28",
                charged: 9000,
                refunded: 2000,
                total: 7000,
                csv: "a,b",
                lines: [
                  {
                    id: "l1",
                    kind: "CHARGE",
                    at: "2026-12-28T10:00:00Z",
                    roomNumber: "204",
                    guestName: "Ama Mensah",
                    ticketNumber: "H1",
                    amount: 9000,
                  },
                ],
              },
            },
          },
        },
      ]}
    >
      <RoomStatement />
    </MockedProvider>
  )
}

it("shows today's total to bill and downloads it", async () => {
  show("ROOM")
  fireEvent.click(await screen.findByRole("button", { name: "Room charges" }))
  expect(await screen.findByText("GHS 70.00")).toBeTruthy()
  expect(screen.getByLabelText("Business day")).toHaveProperty(
    "value",
    "2026-12-28"
  )
  fireEvent.click(screen.getByRole("button", { name: "Download statement" }))
  expect(runtime.download).toHaveBeenCalledWith(
    "room-charges-2026-12-28.csv",
    "a,b"
  )
})

it("stays out of the way without room codes", async () => {
  show("TABLE")
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.queryByRole("button")).toBeNull()
})
