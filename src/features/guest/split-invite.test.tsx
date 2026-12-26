// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { MY_TABLE_BILL } from "./operations"
import type { GuestBill, GuestBillPayer } from "./operations"
import { MenuSplitInvite, splitToJoin } from "./split-invite"

const live = vi.hoisted(() => ({ change: () => undefined as void }))
vi.mock("./use-table-live", () => ({
  useTableLive: ({ onChange }: { onChange: () => void }) => {
    live.change = onChange
  },
}))
afterEach(cleanup)

const payer = (over: Partial<GuestBillPayer> = {}): GuestBillPayer => ({
  id: "p1",
  name: "Ama",
  status: "PAYING",
  amount: 3000,
  mine: false,
  ...over,
})
const before: GuestBill = {
  orders: [],
  items: [],
  total: 9000,
  paid: 0,
  remaining: 9000,
  beingPaid: 0,
  splitPeople: null,
  splitPaid: 0,
  payers: [],
  paidWithStaff: 0,
}
const split: GuestBill = {
  ...before,
  beingPaid: 3000,
  splitPeople: 3,
  splitPaid: 1,
  payers: [payer()],
}

it("appears over the menu as soon as someone starts paying their share", async () => {
  let shown = before
  const loaded = vi.fn()
  const joined = vi.fn()
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: MY_TABLE_BILL, variables: () => true },
          maxUsageCount: Infinity,
          result: () => {
            loaded()
            return {
              data: {
                myTableBill: {
                  __typename: "GuestBill",
                  ...shown,
                  payers: shown.payers.map((one) => ({
                    __typename: "GuestBillPayer",
                    ...one,
                  })),
                },
              },
            }
          },
        },
      ]}
    >
      <MenuSplitInvite slug="s" token="t" currency="GHS" onJoin={joined} />
    </MockedProvider>
  )
  await waitFor(() => expect(loaded).toHaveBeenCalled())
  expect(screen.queryByText(/splitting/)).toBeNull()

  shown = split
  act(() => live.change())
  await screen.findByText("Ama is splitting the bill 3 ways")
  screen.getByText("GHS 30.00")
  fireEvent.click(screen.getByRole("button", { name: "Pay my share" }))
  expect(joined).toHaveBeenCalledOnce()

  fireEvent.click(screen.getByRole("button", { name: "Not now" }))
  expect(screen.queryByText(/splitting/)).toBeNull()
})

it("only invites guests who still have a share to pay", () => {
  expect(splitToJoin(split)).toBe(3)
  expect(splitToJoin(undefined)).toBeNull()
  expect(splitToJoin({ ...split, payers: [payer({ mine: true })] })).toBeNull()
  expect(splitToJoin({ ...split, beingPaid: 9000 })).toBeNull()
  // Someone paying for their items is not a split to join.
  expect(splitToJoin({ ...split, splitPeople: null, splitPaid: 0 })).toBeNull()
})
