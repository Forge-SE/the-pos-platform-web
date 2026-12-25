// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Mock } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"

import { planShows } from "@/components/layout/navigation-model"
import type { AccessTokenProfile } from "@/lib/auth-token"
import { BillingBanner, billingNotice } from "./billing-banner"
import { statusSentence } from "./billing-sections"
import { FeatureLocked } from "./feature-locked"
import { fill } from "./model"
import type { Plan, Subscription } from "./model"
import { SubscriptionPanel } from "./subscription-panel"

const state = vi.hoisted(
  (): {
    data: Record<string, unknown>
    mutate: Mock<(...args: unknown[]) => unknown>
    profile: unknown
  } => ({ data: {}, mutate: vi.fn(), profile: null })
)
vi.mock("@apollo/client/react", () => {
  const nameOf = (document: {
    definitions: Array<{ name?: { value: string } }>
  }) => document.definitions[0].name?.value ?? ""
  return {
    useQuery: (document: never, options?: { skip?: boolean }) => ({
      data: options?.skip ? undefined : state.data[nameOf(document)],
      loading: false,
      refetch: vi.fn(),
    }),
    useMutation: (document: never) => [
      (options?: unknown) => state.mutate(nameOf(document), options),
      { loading: false },
    ],
  }
})
vi.mock("@/lib/auth-token", async (original) => ({
  ...(await original()),
  getAccessTokenProfile: () => state.profile,
}))

const NOW = Date.parse("2026-06-10T09:00:00Z")
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString()

function subscription(changes: Partial<Subscription> = {}): Subscription {
  return {
    id: "s1",
    status: "ACTIVE",
    billedByOvaal: true,
    billingEmail: "owner@example.com",
    billingPhone: null,
    lastPaidAt: null,
    nextPaymentAt: inDays(20),
    interval: "monthly",
    price: 30_000,
    pricePerBranch: 30_000,
    branchCount: 1,
    standardPrice: 30_000,
    customPrice: null,
    creditBalance: 0,
    card: null,
    graceEndsAt: null,
    cancelAtPeriodEnd: false,
    plan: { id: "p1", name: "Starter" },
    pendingPlan: null,
    openInvoice: null,
    ...changes,
  }
}

const plans: Plan[] = [
  {
    id: "p1",
    name: "Starter",
    description: null,
    prices: [{ interval: "monthly", amount: 30_000 }],
    disabledFeatures: ["INVENTORY"],
  },
  {
    id: "p2",
    name: "Growth",
    description: null,
    prices: [
      { interval: "monthly", amount: 60_000 },
      { interval: "annually", amount: 600_000 },
    ],
    disabledFeatures: [],
  },
]

const profile = (role: string) =>
  ({
    sub: "u1",
    restaurantId: "r1",
    name: "Ama",
    role,
  }) as unknown as AccessTokenProfile

beforeEach(() => {
  state.profile = profile("OWNER")
  state.mutate.mockReset().mockResolvedValue({ data: {} })
  state.data = {
    SubscriptionPlans: { subscriptionPlans: plans },
    MyPlanAccess: { myPlanAccess: { features: [], restricted: false } },
  }
  window.history.replaceState(null, "", "/overview")
})
afterEach(cleanup)

describe("billing banner", () => {
  it("only speaks up when something needs doing", () => {
    expect(billingNotice(null)).toBeNull()
    expect(billingNotice(subscription())).toBeNull()
    expect(
      billingNotice(subscription({ status: "PAST_DUE", billedByOvaal: false }))
    ).toBeNull()
    expect(billingNotice(subscription({ status: "PENDING" }))?.action).toBe(
      "Finish payment"
    )
  })

  it("gets stronger once the seven days are up", () => {
    const due = (graceEndsAt: string) =>
      billingNotice(subscription({ status: "PAST_DUE", graceEndsAt }), NOW)
    expect(due("2026-06-12T09:00:00Z")?.urgent).toBe(false)
    expect(due("2026-06-10T08:59:00Z")?.urgent).toBe(true)
  })

  it("mentions the end of a trial only when it is close and no card is saved", () => {
    const trial = (changes: Partial<Subscription>) =>
      billingNotice(
        subscription({
          status: "TRIAL",
          nextPaymentAt: "2026-06-12T09:00:00Z",
          ...changes,
        }),
        NOW
      )
    expect(trial({})?.action).toBe("Save a card")
    expect(trial({ nextPaymentAt: "2026-06-20T09:00:00Z" })).toBeNull()
    expect(trial({ price: 0 })).toBeNull()
    expect(
      trial({
        card: { brand: "visa", last4: "4081", expMonth: null, expYear: null },
      })
    ).toBeNull()
  })

  it("isn't shown to staff who can't pay the bill", () => {
    state.data.MySubscription = {
      mySubscription: subscription({ status: "PENDING" }),
    }
    const { unmount } = render(<BillingBanner />)
    expect(screen.getByRole("status").textContent).toContain("Finish paying")
    unmount()
    state.profile = profile("CASHIER")
    render(<BillingBanner />)
    expect(screen.queryByRole("status")).toBeNull()
  })
})

describe("locked features", () => {
  it("offers the owner an upgrade and tells staff to ask", () => {
    const { unmount } = render(<FeatureLocked feature="PERFORMANCE" />)
    fireEvent.click(screen.getByRole("button", { name: "Upgrade" }))
    expect(window.location.search).toBe("?settings=subscription")
    unmount()
    state.profile = profile("CASHIER")
    render(<FeatureLocked feature="PERFORMANCE" />)
    expect(screen.queryByRole("button")).toBeNull()
    expect(screen.getByText(/Ask the owner/)).toBeTruthy()
  })

  it("hides a locked screen from staff but not from the owner", () => {
    const none = () => false
    expect(planShows(profile("OWNER"), "/customers", none)).toBe(true)
    expect(planShows(profile("CASHIER"), "/tables", none)).toBe(false)
    expect(planShows(profile("CASHIER"), "/orders", none)).toBe(true)
    expect(
      planShows(profile("CASHIER"), "/tables", (...anyOf) =>
        anyOf.includes("QR_TABLE_ORDERING")
      )
    ).toBe(true)
  })
})

describe("subscription panel", () => {
  it("shows what each plan includes and marks the current one", () => {
    state.data.MySubscription = { mySubscription: subscription() }
    render(<SubscriptionPanel canManage />)
    expect(screen.getByText("Your plan")).toBeTruthy()
    // Growth includes stock, Starter doesn't.
    expect(screen.getAllByText("Stock")).toHaveLength(1)
    expect(
      screen.getAllByText("Orders, kitchen, cash and shifts")
    ).toHaveLength(2)
  })

  it("changes to the plan and interval that were picked", async () => {
    state.data.MySubscription = { mySubscription: subscription() }
    render(<SubscriptionPanel canManage />)
    fireEvent.click(screen.getByRole("button", { name: "Yearly" }))
    // Starter has no yearly price, so it isn't offered.
    expect(screen.queryByRole("button", { name: "Choose Starter" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Choose Growth" }))
    await waitFor(() =>
      expect(state.mutate).toHaveBeenCalledWith("ChooseSubscriptionPlan", {
        variables: { planId: "p2", interval: "annually", email: null },
      })
    )
    expect(await screen.findByText("Your plan is updated.")).toBeTruthy()
  })

  it("asks for an email before the first payment", () => {
    state.data.MySubscription = { mySubscription: null }
    render(<SubscriptionPanel canManage />)
    const choose = screen.getByRole<HTMLButtonElement>("button", {
      name: "Choose Growth",
    })
    expect(choose.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText("Billing email"), {
      target: { value: "owner@example.com" },
    })
    expect(choose.disabled).toBe(false)
  })

  it("keeps an agreed price from being changed by accident", () => {
    state.data.MySubscription = {
      mySubscription: subscription({
        price: 20_000,
        customPrice: { amount: 20_000, endsAt: null },
      }),
    }
    render(<SubscriptionPanel canManage />)
    expect(screen.getByText("Your agreed price.")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^Choose/ })).toBeNull()
  })

  it("asks before cancelling", () => {
    state.data.MySubscription = { mySubscription: subscription() }
    render(<SubscriptionPanel canManage />)
    fireEvent.click(screen.getByRole("button", { name: "Cancel plan" }))
    expect(state.mutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Yes, cancel my plan" }))
    expect(state.mutate).toHaveBeenCalledWith("CancelSubscription", undefined)
  })

  it("confirms a payment once when Paystack sends the owner back", async () => {
    window.history.replaceState(
      null,
      "",
      "/settings?settings=subscription&trxref=sub_1&reference=sub_1"
    )
    state.data.MySubscription = {
      mySubscription: subscription({ status: "PENDING" }),
    }
    state.mutate.mockResolvedValue({
      data: { confirmSubscriptionPayment: subscription() },
    })
    render(<SubscriptionPanel canManage />)
    expect(
      await screen.findByText("Payment received. Your plan is active.")
    ).toBeTruthy()
    expect(state.mutate).toHaveBeenCalledTimes(1)
    expect(window.location.search).toBe("?settings=subscription")
  })

  it("says who pays for a branch instead of offering it a plan", () => {
    state.data.MySubscription = { mySubscription: null }
    state.data.MyBranches = {
      myBranches: [],
      myBrand: {
        name: "James Town Coffee",
        payingBranchName: "Osu",
        paysHere: false,
      },
    }
    render(<SubscriptionPanel canManage />)
    expect(
      screen.getByText("James Town Coffee pays for this branch.")
    ).toBeTruthy()
    expect(screen.queryByText("No plan yet")).toBeNull()
  })

  it("shows what each branch adds to a brand's price", () => {
    state.data.MySubscription = {
      mySubscription: subscription({ price: 90_000, branchCount: 3 }),
    }
    render(<SubscriptionPanel canManage />)
    expect(screen.getByText(/^3 branches at .*300/)).toBeTruthy()
  })
})

describe("wording", () => {
  it("never promises a charge that won't happen", () => {
    expect(statusSentence(subscription())).toContain("send you a payment link")
    expect(statusSentence(subscription({ price: 0 }))).toContain(
      "Nothing to pay"
    )
    expect(statusSentence(subscription({ billedByOvaal: false }))).toContain(
      "through Paystack"
    )
  })

  it("fills in values and leaves unknown ones visible", () => {
    expect(fill("Pay {amount} by {date}", { amount: "GHS 1" })).toBe(
      "Pay GHS 1 by {date}"
    )
  })
})
