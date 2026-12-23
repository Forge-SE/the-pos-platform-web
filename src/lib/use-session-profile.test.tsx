// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { setAuthSession } from "@/lib/auth-token"
import { rolesLabel } from "@/lib/roles"
import { useAccessSync, useSessionProfile } from "@/lib/use-session-profile"

const runtime = vi.hoisted(() => ({
  data: null as object | null,
  refresh: vi.fn(),
  toast: vi.fn(),
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({ data: runtime.data, refetch: vi.fn() }),
}))
vi.mock("@tanstack/react-router", () => ({ useLocation: () => "/orders" }))
vi.mock("@/lib/auth-session", () => ({ refreshAccessToken: runtime.refresh }))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))

function session(roles: string[], permissions: string[]) {
  const payload = {
    sub: "staff",
    restaurantId: "restaurant",
    name: "Ama",
    role: roles[0],
    roles,
    permissions,
  }
  setAuthSession({
    accessToken: `x.${btoa(JSON.stringify(payload))}.x`,
    refreshToken: "refresh",
  })
}

function Screen() {
  useAccessSync()
  const profile = useSessionProfile()
  return <p>{profile ? rolesLabel(profile) : "Signed out"}</p>
}

beforeEach(() => {
  runtime.refresh.mockReset()
  runtime.toast.mockReset()
  session(["CASHIER"], ["ORDERS_CREATE"])
})
afterEach(cleanup)

it("renews the session and redraws when the API reports new roles", async () => {
  runtime.data = {
    me: {
      role: "CASHIER",
      roles: ["CASHIER", "KITCHEN"],
      permissions: ["ORDERS_CREATE", "ORDERS_ADVANCE"],
    },
  }
  runtime.refresh.mockImplementation(async () => {
    act(() =>
      session(["CASHIER", "KITCHEN"], ["ORDERS_CREATE", "ORDERS_ADVANCE"])
    )
    return "token"
  })
  render(<Screen />)
  await waitFor(() =>
    expect(screen.getByText("Cashier · Kitchen")).toBeTruthy()
  )
  expect(runtime.refresh).toHaveBeenCalledTimes(1)
  expect(runtime.toast).toHaveBeenCalledTimes(1)
})

it("leaves the session alone when nothing changed", () => {
  runtime.data = {
    me: { role: "CASHIER", roles: ["CASHIER"], permissions: ["ORDERS_CREATE"] },
  }
  render(<Screen />)
  expect(runtime.refresh).not.toHaveBeenCalled()
})

it("asks once per change when the session cannot be brought up to date", () => {
  runtime.data = {
    me: { role: "KITCHEN", roles: ["KITCHEN"], permissions: [] },
  }
  runtime.refresh.mockResolvedValue("token")
  const { rerender } = render(<Screen />)
  runtime.data = {
    me: { role: "KITCHEN", roles: ["KITCHEN"], permissions: [] },
  }
  rerender(<Screen />)
  expect(runtime.refresh).toHaveBeenCalledTimes(1)
})
