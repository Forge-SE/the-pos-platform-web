// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { NotificationButton } from "./notification-button"

const state = vi.hoisted(() => ({
  role: "MANAGER",
  notice: null as null | Record<string, unknown>,
  toast: vi.fn(),
}))
vi.mock("@/components/ui/toaster", () => ({ toast: state.toast }))
vi.mock("@/lib/use-session-profile", () => ({
  useSessionProfile: () => ({ role: state.role, roles: [state.role] }),
}))
vi.mock("@apollo/client/react", () => ({
  useApolloClient: () => ({ cache: { updateQuery: vi.fn() } }),
  useMutation: () => [vi.fn()],
  useQuery: () => ({ data: { notifications: [] }, refetch: vi.fn() }),
  useSubscription: () => ({
    data: state.notice ? { notificationRaised: state.notice } : undefined,
  }),
}))

const notice = (kind: string) => ({
  id: "n1",
  kind,
  title: "Table 4 is still waiting",
  body: "They called a waiter 5 minutes ago and nobody has answered.",
  href: "/tables?table=t4",
  readAt: null,
  createdAt: "2026-12-27T20:00:00Z",
})

beforeEach(() => state.toast.mockReset())
afterEach(cleanup)

it("shows a manager urgent alerts straight away, with a link", () => {
  state.role = "MANAGER"
  state.notice = notice("REQUEST_WAITING")
  render(<NotificationButton />)
  expect(state.toast).toHaveBeenCalledWith(
    expect.objectContaining({ id: "n1", href: "/tables?table=t4" })
  )
})

it("leaves the rest for the bell", () => {
  state.role = "MANAGER"
  state.notice = notice("LOW_STOCK")
  render(<NotificationButton />)
  state.role = "CASHIER"
  state.notice = notice("PAYMENT_FAILURE")
  render(<NotificationButton />)
  expect(state.toast).not.toHaveBeenCalled()
})
