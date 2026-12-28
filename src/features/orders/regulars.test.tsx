// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { ACTIVE_ORDER_GUESTS, RegularNote, RegularsProvider } from "./regulars"

const plan = vi.hoisted(() => ({ customers: true }))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({ has: () => plan.customers }),
}))
beforeEach(() => {
  plan.customers = true
})
afterEach(cleanup)

function show() {
  const asked = vi.fn(() => ({
    data: {
      activeOrderGuests: [
        { orderId: "a", visits: 12, regular: true, favourite: "Club" },
        { orderId: "b", visits: 2, regular: false, favourite: null },
      ],
    },
  }))
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: ACTIVE_ORDER_GUESTS },
          result: asked,
          maxUsageCount: 5,
        },
      ]}
    >
      <RegularsProvider orders={[{ id: "a" }, { id: "b" }, { id: "c" }]}>
        {["a", "b", "c"].map((id) => (
          <div key={id} data-testid={id}>
            <RegularNote orderId={id} />
          </div>
        ))}
      </RegularsProvider>
    </MockedProvider>
  )
  return asked
}

it("sums up a returning customer, and says nothing about a new one", async () => {
  show()
  expect(await screen.findByText("Regular, 12 visits, likes Club")).toBeTruthy()
  expect(screen.getByTestId("b").textContent).toBe("2 visits")
  expect(screen.getByTestId("c").textContent).toBe("")
})

it("asks for nothing on a plan without customers", async () => {
  plan.customers = false
  const asked = show()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(asked).not.toHaveBeenCalled()
})
