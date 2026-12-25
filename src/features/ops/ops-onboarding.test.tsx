// @vitest-environment jsdom
import type { ComponentProps } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Mock } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"

import { OpsOnboarding } from "./ops-onboarding"
import type { RestaurantOnboarding } from "./ops-onboarding"

const state = vi.hoisted(
  (): {
    data: unknown
    mutate: Mock<(...args: unknown[]) => unknown>
    refetch: ReturnType<typeof vi.fn>
  } => ({ data: undefined, mutate: vi.fn(), refetch: vi.fn() })
)
vi.mock("@apollo/client/react", () => ({
  useApolloClient: vi.fn(),
  useQuery: () => ({
    data: state.data,
    loading: false,
    refetch: state.refetch,
  }),
  useMutation: (document: {
    definitions: Array<{ name?: { value: string } }>
  }) => [
    (options?: unknown) =>
      state.mutate(document.definitions[0].name?.value, options),
    { loading: false },
  ],
}))
vi.mock("@tanstack/react-router", () => ({
  useNavigate: vi.fn(),
  useRouterState: vi.fn(),
  Link: ({
    to,
    children,
  }: Pick<ComponentProps<"a">, "children"> & { to: string }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock("./use-ops-auth-error", () => ({ useOpsAuthError: vi.fn() }))

const KEYS = [
  "SIGNED",
  "PAID",
  "MENU_LOADED",
  "STAFF_ADDED",
  "PAYSTACK_CONNECTED",
  "HARDWARE_READY",
  "FIRST_LIVE_ORDER",
  "SEVEN_DAYS_ACTIVE",
] as const

function row(
  name: string,
  done: number,
  changes: Partial<RestaurantOnboarding> = {}
): RestaurantOnboarding {
  const finished = done === KEYS.length
  return {
    restaurantId: name,
    name,
    steps: KEYS.map((key, index) => ({
      key,
      doneAt: index < done ? "2026-06-01T12:00:00Z" : null,
    })),
    waitingOn: finished ? null : KEYS[done],
    waitingSince: finished ? null : "2026-06-01T12:00:00Z",
    waitingDays: finished ? null : 12,
    activeDays: finished ? 7 : 0,
    hardwareReadyBy: null,
    notes: [],
    ...changes,
  }
}

beforeEach(() => {
  window.history.replaceState(null, "", "/ops/onboarding")
  state.mutate.mockReset().mockResolvedValue({ data: {} })
  state.refetch.mockReset().mockResolvedValue({})
  state.data = {
    platformOnboarding: {
      goal: 30,
      onboardedCount: 1,
      restaurants: [
        row("Slow Kitchen", 1),
        row("Printer Place", 5, { waitingDays: 1 }),
        row("Live Grill", 8),
      ],
    },
  }
})
afterEach(cleanup)

const openDrawer = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }))
  return screen.getByRole("dialog")
}

describe("onboarding tracker", () => {
  it("shows progress to the goal, the definition, and who is stuck", () => {
    render(<OpsOnboarding />)
    expect(
      screen
        .getByRole("progressbar", { name: "Restaurants fully onboarded" })
        .getAttribute("aria-valuetext")
    ).toBe("1 of 30")
    expect(document.body.textContent).toContain(
      "Fully onboarded means all eight steps are done."
    )
    const slow = screen.getByText("Slow Kitchen").closest("tr")!
    expect(slow.textContent).toContain("Paid")
    expect(slow.textContent).toContain("12 days")
    expect(slow.textContent).toContain("1 of 8")
    expect(
      screen.getByText("Printer Place").closest("tr")!.textContent
    ).toContain("1 day")
  })

  it("filters by the step restaurants are stuck on", () => {
    window.history.replaceState(null, "", "?show=HARDWARE_READY")
    render(<OpsOnboarding />)
    expect(screen.getByText("Printer Place")).toBeTruthy()
    expect(screen.queryByText("Slow Kitchen")).toBeNull()
    expect(screen.queryByText("Live Grill")).toBeNull()
  })

  it("marks hardware ready, then reloads", async () => {
    render(<OpsOnboarding />)
    const drawer = openDrawer("Printer Place")
    fireEvent.click(within(drawer).getByRole("button", { name: "Mark ready" }))
    await waitFor(() => expect(state.refetch).toHaveBeenCalled())
    expect(state.mutate).toHaveBeenCalledWith("PlatformSetHardwareReady", {
      variables: { restaurantId: "Printer Place", ready: true },
    })
  })

  it("adds a note and clears the box, but keeps the text if saving fails", async () => {
    render(<OpsOnboarding />)
    const drawer = openDrawer("Slow Kitchen")
    const box = within(drawer).getByLabelText<HTMLTextAreaElement>("New note")
    const add = within(drawer).getByRole("button", { name: "Add note" })
    fireEvent.change(box, { target: { value: "Owner is travelling" } })
    state.mutate.mockRejectedValueOnce(new Error("Network down"))
    fireEvent.click(add)
    expect((await within(drawer).findByRole("alert")).textContent).toBe(
      "Network down"
    )
    expect(box.value).toBe("Owner is travelling")
    fireEvent.click(add)
    await waitFor(() => expect(box.value).toBe(""))
    expect(state.mutate).toHaveBeenLastCalledWith("PlatformAddOnboardingNote", {
      variables: { restaurantId: "Slow Kitchen", body: "Owner is travelling" },
    })
  })
})
