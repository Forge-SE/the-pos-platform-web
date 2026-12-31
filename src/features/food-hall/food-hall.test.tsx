// @vitest-environment jsdom
import { InMemoryCache } from "@apollo/client"
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { UsersThreeIcon } from "@phosphor-icons/react"
import { afterEach, expect, it, vi } from "vitest"

import { SettingsDialog } from "@/components/settings/settings-layout"
import { FoodHallSettings } from "./food-hall-settings"
import {
  FOOD_HALL,
  FOOD_HALL_BANKS,
  FOOD_HALL_REPORT,
  INVITE_VENDOR,
  JOIN_HALL,
  MARK_REFUNDED,
} from "./operations"
import type { FoodHall, Membership } from "./operations"

afterEach(cleanup)

const hall: FoodHall = {
  enabled: true,
  paystackConnected: true,
  vendors: [
    { id: "v1", name: "Jollof Spot", status: "ACTIVE", canBePaid: true },
    { id: "v2", name: "Grill House", status: "INVITED", canBePaid: false },
  ],
  refundsDue: [],
}
const invited: Membership = {
  id: "m1",
  hallName: "Osu Food Hall",
  status: "INVITED",
  account: null,
}
const totals = { orders: 2, sales: 9000, fees: 176, refunded: 0, refundDue: 0 }

function show(
  foodHall: FoodHall,
  foodHallMemberships: Membership[],
  mocks: object[] = []
) {
  render(
    <MockedProvider
      cache={new InMemoryCache()}
      mocks={
        [
          {
            request: { query: FOOD_HALL },
            result: { data: { foodHall, foodHallMemberships } },
            maxUsageCount: 5,
          },
          {
            request: { query: FOOD_HALL_REPORT, variables: () => true },
            result: {
              data: {
                foodHallReport: {
                  vendors: [{ vendorId: "r1", name: "Jollof Spot", ...totals }],
                  total: { ...totals, refundDue: 4000 },
                },
              },
            },
            maxUsageCount: 5,
          },
          ...mocks,
        ] as never
      }
    >
      <SettingsDialog
        open
        onOpenChange={vi.fn()}
        label="Settings"
        items={[{ id: "food-hall", label: "Food hall", icon: UsersThreeIcon }]}
        section="food-hall"
        onSectionChange={vi.fn()}
      >
        <FoodHallSettings />
      </SettingsDialog>
    </MockedProvider>
  )
}

it("lists the vendors, their sales and what to refund", async () => {
  show(hall, [])
  expect(await screen.findByText("Waiting for them to agree")).toBeTruthy()
  expect(screen.getByText("Selling")).toBeTruthy()
  expect(await screen.findByText(/listed under Refunds to make/)).toBeTruthy()
  expect(screen.getAllByText(/90\.00/).length).toBe(2)
})

it("invites by code and says why it was refused", async () => {
  show(
    hall,
    [],
    [
      {
        request: { query: INVITE_VENDOR, variables: { code: "WAAK" } },
        result: { errors: [{ message: "No restaurant has that code." }] },
      },
    ]
  )
  fireEvent.change(await screen.findByLabelText("Vendor's sign-in code"), {
    target: { value: " WAAK " },
  })
  fireEvent.click(screen.getByRole("button", { name: "Invite" }))
  expect((await screen.findByRole("alert")).textContent).toBe(
    "No restaurant has that code."
  )
})

it("marks a refund only after a second tap, not a double-click", async () => {
  const now = vi.spyOn(Date, "now")
  const marked = vi.fn()
  const refund = {
    id: "p1",
    vendor: "Grill House",
    amount: 4000,
    reference: "hall-abc",
    reason: null,
    paidAt: "2026-12-30T12:00:00Z",
  }
  show(
    { ...hall, refundsDue: [refund] },
    [],
    [
      {
        request: { query: MARK_REFUNDED, variables: { id: "p1" } },
        result: () => {
          marked()
          return { data: { markFoodHallRefunded: hall } }
        },
      },
    ]
  )
  expect(await screen.findByText("hall-abc")).toBeTruthy()
  const start = Date.now()
  now.mockReturnValue(start)
  fireEvent.click(screen.getByRole("button", { name: /^Mark as refunded/ }))
  const confirm = screen.getByRole("button", {
    name: "Yes, I refunded it in Paystack",
  })
  now.mockReturnValue(start + 300)
  fireEvent.click(confirm)
  // A mark that got through would disable the button straight away.
  expect(confirm.hasAttribute("disabled")).toBe(false)
  expect(marked).not.toHaveBeenCalled()
  now.mockReturnValue(start + 1500)
  fireEvent.click(confirm)
  now.mockRestore()
  await vi.waitFor(() => expect(marked).toHaveBeenCalledOnce())
})

it("can't be switched on without Paystack", async () => {
  show(
    { enabled: false, paystackConnected: false, vendors: [], refundsDue: [] },
    []
  )
  const toggle = await screen.findByRole("switch", { name: "Run a food hall" })
  expect(
    toggle.hasAttribute("disabled") ||
      toggle.getAttribute("aria-disabled") === "true"
  ).toBe(true)
  expect(screen.getByText("Connect Paystack in Payouts first.")).toBeTruthy()
})

it("has the vendor say where to be paid before joining", async () => {
  const joined = vi.fn()
  show(
    { enabled: false, paystackConnected: true, vendors: [], refundsDue: [] },
    [invited],
    [
      {
        request: { query: FOOD_HALL_BANKS, variables: { membershipId: "m1" } },
        result: { data: { foodHallBanks: [{ name: "MTN", code: "MTN" }] } },
      },
      {
        request: {
          query: JOIN_HALL,
          variables: {
            membershipId: "m1",
            account: {
              businessName: "Stall Ltd",
              bankCode: "MTN",
              accountNumber: "0241234567",
            },
          },
        },
        result: () => {
          joined()
          return { data: { joinFoodHall: [] } }
        },
      },
    ]
  )
  fireEvent.click(
    await screen.findByRole("button", { name: "Choose where to be paid" })
  )
  const join = screen.getByRole("button", { name: "Agree and join" })
  fireEvent.click(join)
  expect((await screen.findByRole("alert")).textContent).toMatch(/name/)
  fireEvent.change(screen.getByLabelText("Name on the account"), {
    target: { value: "Stall Ltd" },
  })
  fireEvent.change(screen.getByLabelText("Account or wallet number"), {
    target: { value: "024 123 4567" },
  })
  const bank = screen.getByRole("combobox")
  fireEvent.focus(bank)
  fireEvent.keyDown(bank, { key: "ArrowDown" })
  fireEvent.change(bank, { target: { value: "MT" } })
  fireEvent.click(await screen.findByRole("option", { name: "MTN" }))
  fireEvent.click(join)
  await vi.waitFor(() => expect(joined).toHaveBeenCalledOnce())
})
