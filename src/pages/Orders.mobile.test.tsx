// @vitest-environment jsdom
import { useState } from "react"
import type { ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { Orders } from "./Orders"

const session = vi.hoisted(
  (): {
    profile: { role: string; roles?: string[] }
  } => ({ profile: { role: "CASHIER" } })
)
vi.mock("@/lib/use-session-profile", () => ({
  useSessionProfile: () => session.profile,
}))
vi.mock("@/features/orders/live-queue", () => ({
  LiveQueue: () => <p>Live queue</p>,
}))
vi.mock("@/features/orders/cashier-desk", () => ({
  CashierDesk: ({
    active,
    switcher,
  }: {
    active: boolean
    switcher: ReactNode
  }) => {
    const [draft, setDraft] = useState("")
    return (
      <>
        <input
          aria-label="Bag draft"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <span data-testid="selling">{String(active)}</span>
        {switcher}
      </>
    )
  },
}))
vi.mock("@/features/orders/kitchen-display", () => ({
  KitchenDisplay: () => <p>Live order status</p>,
}))
vi.mock("@/features/orders/owner-orders", () => ({
  OwnerOrders: () => <p>Order history</p>,
}))
afterEach(() => {
  cleanup()
  session.profile = { role: "CASHIER" }
})

it("retains a cashier draft when visiting status and history then returning to Sell", () => {
  window.history.replaceState(null, "", "/orders")
  render(<Orders />)
  fireEvent.change(screen.getByRole("textbox", { name: "Bag draft" }), {
    target: { value: "2 jollof, no pepper" },
  })
  const visit = (search: string) => {
    window.history.replaceState(null, "", `/orders${search}`)
    fireEvent.popState(window)
  }
  visit("?desk=status")
  expect(screen.getByText("Live order status")).toBeTruthy()
  expect(screen.getByTestId("selling").textContent).toBe("false")
  visit("?desk=history")
  expect(screen.getByText("Order history")).toBeTruthy()
  visit("")
  expect(
    screen.getByRole<HTMLInputElement>("textbox", { name: "Bag draft" }).value
  ).toBe("2 jollof, no pepper")
  expect(screen.getByTestId("selling").textContent).toBe("true")
})

it("keeps the bag when someone who also cooks switches sides on a phone", () => {
  session.profile = { role: "CASHIER", roles: ["CASHIER", "KITCHEN"] }
  window.history.replaceState(null, "", "/orders")
  render(<Orders />)
  const draft = () =>
    screen.getByLabelText<HTMLInputElement>("Bag draft", { exact: true })
  fireEvent.change(draft(), { target: { value: "1 waakye" } })
  fireEvent.click(screen.getByRole("button", { name: /Live orders/ }))
  expect(window.location.search).toBe("?desk=status")
  expect(screen.getByTestId("selling").textContent).toBe("false")
  expect(screen.getByText("Live queue").parentElement?.className).not.toBe(
    "hidden"
  )
  fireEvent.click(screen.getByRole("button", { name: /Take orders/ }))
  expect(draft().value).toBe("1 waakye")
  expect(screen.getByTestId("selling").textContent).toBe("true")
})

it("keeps the bag when someone is given the kitchen role mid-sale", () => {
  window.history.replaceState(null, "", "/orders")
  const { rerender } = render(<Orders />)
  fireEvent.change(screen.getByLabelText("Bag draft"), {
    target: { value: "3 kelewele" },
  })
  session.profile = { role: "CASHIER", roles: ["CASHIER", "KITCHEN"] }
  rerender(<Orders />)
  expect(screen.getByText("Live queue")).toBeTruthy()
  expect(screen.getByLabelText<HTMLInputElement>("Bag draft").value).toBe(
    "3 kelewele"
  )
})
