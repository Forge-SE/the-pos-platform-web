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

import { FEATURES } from "@/lib/plan-access"
import { customPriceInput } from "./ops-assign-plan"
import { FEATURE_PRESETS } from "./ops-billing-model"
import type {
  OpsPlan,
  OpsSubscription,
  RestaurantFeature,
} from "./ops-billing-model"
import { OpsFeatureGrid } from "./ops-feature-grid"
import { OpsPlanForm } from "./ops-plan-form"
import { OpsRestaurantBilling } from "./ops-restaurant-billing"
import { SUBSCRIPTION_FILTERS } from "./ops-subscriptions"

const state = vi.hoisted(
  (): {
    data: Record<string, unknown>
    mutate: Mock<(...args: unknown[]) => unknown>
    refetch: ReturnType<typeof vi.fn>
  } => ({ data: {}, mutate: vi.fn(), refetch: vi.fn() })
)
vi.mock("@apollo/client/react", () => {
  const nameOf = (document: {
    definitions: Array<{ name?: { value: string } }>
  }) => document.definitions[0].name?.value ?? ""
  return {
    useApolloClient: vi.fn(),
    useQuery: (document: Parameters<typeof nameOf>[0]) => ({
      data: state.data[nameOf(document)],
      loading: false,
      refetch: state.refetch,
    }),
    useMutation: (document: Parameters<typeof nameOf>[0]) => [
      (options?: unknown) => state.mutate(nameOf(document), options),
      { loading: false },
    ],
  }
})
vi.mock("@tanstack/react-router", () => ({
  useNavigate: vi.fn(),
  useRouterState: vi.fn(),
  Link: (props: ComponentProps<"a">) => <a {...props} />,
}))
vi.mock("./use-ops-auth-error", () => ({ useOpsAuthError: vi.fn() }))

const plan: OpsPlan = {
  id: "p1",
  name: "Growth",
  description: null,
  amount: 60_000,
  interval: "monthly",
  prices: [{ interval: "monthly", amount: 60_000 }],
  disabledFeatures: ["PHONE_ORDERING"],
  active: true,
  isTrialPlan: false,
}

function subscription(changes: Partial<OpsSubscription> = {}): OpsSubscription {
  return {
    id: "s1",
    restaurantId: "r1",
    restaurantName: "Test Kitchen",
    status: "ACTIVE",
    billedByOvaal: true,
    billingEmail: "owner@example.com",
    billingPhone: null,
    lastPaidAt: null,
    nextPaymentAt: "2026-06-20T00:00:00Z",
    interval: "monthly",
    price: 60_000,
    pricePerBranch: 60_000,
    branchCount: 1,
    standardPrice: 60_000,
    customPrice: null,
    creditBalance: 0,
    card: null,
    graceEndsAt: null,
    cancelAtPeriodEnd: false,
    plan: { id: "p1", name: "Growth" },
    pendingPlan: null,
    openInvoice: null,
    ...changes,
  }
}

const features: RestaurantFeature[] = FEATURES.map((feature) => ({
  feature,
  enabled: feature !== "PHONE_ORDERING",
  onPlan: feature !== "PHONE_ORDERING",
  override: null,
}))

function mountBilling(changes?: Partial<OpsSubscription>, role = "ADMIN") {
  state.data = {
    PlatformBillingRole: { platformMe: { id: "me", role } },
    PlatformSubscriptionPlans: { platformSubscriptionPlans: [plan] },
    PlatformRestaurantBilling: {
      platformRestaurantSubscription: {
        ...subscription(changes),
        invoices: [],
      },
      platformRestaurantFeatures: features,
    },
  }
  render(
    <OpsRestaurantBilling restaurant={{ id: "r1", name: "Test Kitchen" }} />
  )
}

beforeEach(() => {
  state.data = {}
  state.mutate.mockReset().mockResolvedValue({ data: {} })
  state.refetch.mockReset().mockResolvedValue({})
})
afterEach(cleanup)

describe("feature grid", () => {
  it("asks before taking a feature away, and says how many lose it", async () => {
    render(<OpsFeatureGrid plans={[plan]} restaurantsOn={() => 3} canEdit />)
    fireEvent.click(screen.getByRole("switch", { name: "Stock on Growth" }))
    expect(state.mutate).not.toHaveBeenCalled()
    const dialog = screen.getByRole("dialog")
    expect(dialog.textContent).toContain("3 restaurants lose it straight away")
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn off" }))
    await waitFor(() =>
      expect(state.mutate).toHaveBeenCalledWith("PlatformSetPlanFeatures", {
        variables: {
          planId: "p1",
          disabledFeatures: ["PHONE_ORDERING", "INVENTORY"],
        },
      })
    )
  })

  it("turns a feature on without asking", () => {
    render(<OpsFeatureGrid plans={[plan]} restaurantsOn={() => 3} canEdit />)
    fireEvent.click(
      screen.getByRole("switch", { name: "Phone ordering on Growth" })
    )
    expect(state.mutate).toHaveBeenCalledWith("PlatformSetPlanFeatures", {
      variables: { planId: "p1", disabledFeatures: [] },
    })
  })

  it("is read-only for ops members who aren't admins", () => {
    render(
      <OpsFeatureGrid plans={[plan]} restaurantsOn={() => 0} canEdit={false} />
    )
    fireEvent.click(screen.getByRole("switch", { name: "Stock on Growth" }))
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})

describe("plan form", () => {
  it("saves only the prices that were filled in", async () => {
    const saved = vi.fn().mockResolvedValue(undefined)
    render(<OpsPlanForm onClose={vi.fn()} onSaved={saved} />)
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Starter", name: "name" },
    })
    fireEvent.change(screen.getByLabelText("Yearly price (GHS)"), {
      target: { value: "3000", name: "annually" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Starter" }))
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }))
    await waitFor(() => expect(saved).toHaveBeenCalled())
    expect(state.mutate).toHaveBeenCalledWith(
      "PlatformCreateSubscriptionPlan",
      {
        variables: {
          input: expect.objectContaining({
            name: "Starter",
            prices: [{ interval: "annually", amount: 300_000 }],
            disabledFeatures: FEATURE_PRESETS[0].disabled,
          }),
        },
      }
    )
  })

  it("needs at least one price", async () => {
    render(<OpsPlanForm onClose={vi.fn()} onSaved={vi.fn()} />)
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Starter", name: "name" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }))
    expect(await screen.findByText("Enter at least one price.")).toBeTruthy()
    expect(state.mutate).not.toHaveBeenCalled()
  })
})

describe("agreed price", () => {
  it("accepts zero, needs a reason and includes the whole last day", () => {
    const draft = { amount: "0", reason: "Pilot partner", endsAt: "2027-03-31" }
    expect(customPriceInput(draft).input).toEqual({
      amount: 0,
      reason: "Pilot partner",
      endsAt: "2027-03-31T23:59:59Z",
    })
    expect(customPriceInput({ ...draft, reason: " " }).error).toBeTruthy()
    expect(customPriceInput({ ...draft, amount: "" }).error).toBeTruthy()
  })
})

describe("restaurant billing", () => {
  it("offers payment actions only when something is owed", () => {
    mountBilling()
    expect(
      screen.queryByRole("button", { name: "Send payment link" })
    ).toBeNull()
    cleanup()
    mountBilling({ status: "PAST_DUE" })
    expect(
      screen.getByRole("button", { name: "Send payment link" })
    ).toBeTruthy()
    // No card to charge.
    expect(screen.queryByRole("button", { name: "Retry charge" })).toBeNull()
  })

  it("says plainly when a retried card was declined", async () => {
    state.mutate.mockResolvedValue({
      data: { platformRetrySubscriptionCharge: "FAILED" },
    })
    mountBilling({
      status: "PAST_DUE",
      card: { brand: "visa", last4: "4081", expMonth: "12", expYear: "2030" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Retry charge" }))
    expect(await screen.findByText("The card was declined.")).toBeTruthy()
  })

  it("won't record a payment without saying how it was paid", async () => {
    mountBilling({ status: "PAST_DUE" })
    fireEvent.click(
      screen.getByRole("button", { name: "Record a payment made elsewhere" })
    )
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }))
    expect(await screen.findByText("Say how this was paid.")).toBeTruthy()
    expect(state.mutate).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText("How it was paid"), {
      target: { value: "Bank transfer" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }))
    expect(await screen.findByText("Payment recorded.")).toBeTruthy()
    expect(state.mutate).toHaveBeenCalledWith(
      "PlatformRecordSubscriptionPayment",
      { variables: { restaurantId: "r1", note: "Bank transfer", paidAt: null } }
    )
  })

  it("makes one restaurant different from its plan, with a reason", async () => {
    mountBilling()
    fireEvent.click(screen.getByRole("switch", { name: "Phone ordering" }))
    fireEvent.change(screen.getByLabelText("Why"), {
      target: { value: "Testing the assistant" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Turn on" }))
    await waitFor(() =>
      expect(state.mutate).toHaveBeenCalledWith(
        "PlatformSetRestaurantFeature",
        {
          variables: {
            restaurantId: "r1",
            feature: "PHONE_ORDERING",
            enabled: true,
            reason: "Testing the assistant",
            endsAt: null,
          },
        }
      )
    )
  })

  it("shows members the plan without the controls", () => {
    mountBilling({ status: "PAST_DUE" }, "MEMBER")
    expect(screen.queryByRole("button", { name: "Change plan" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Cancel plan" })).toBeNull()
    expect(screen.getByText(/Only ops admins/)).toBeTruthy()
  })
})

describe("subscription lists", () => {
  it("sorts restaurants into due, unpaid and agreed price", () => {
    const now = Date.parse("2026-06-15T00:00:00Z")
    const lists = (row: OpsSubscription) =>
      SUBSCRIPTION_FILTERS.filter(({ matches }) => matches(row, now)).map(
        ({ value }) => value
      )
    expect(lists(subscription())).toEqual(["all", "due"])
    expect(lists(subscription({ cancelAtPeriodEnd: true }))).toEqual(["all"])
    expect(lists(subscription({ status: "PAST_DUE" }))).toEqual([
      "all",
      "unpaid",
    ])
    expect(
      lists(
        subscription({
          nextPaymentAt: "2026-07-20T00:00:00Z",
          customPrice: { amount: 0, endsAt: null, reason: "Pilot" },
        })
      )
    ).toEqual(["all", "custom"])
  })
})
