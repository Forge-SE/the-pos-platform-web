// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { DISCOUNTS_QUERY } from "@/features/pricing/model"
import { OffersPage } from "./offers-page"
import { ESTIMATE, OFFERS, SAVE_CAMPAIGN, SEND_CAMPAIGN } from "./operations"
import type { CampaignInput, OfferTexts } from "./operations"

const runtime = vi.hoisted(() => ({ profile: {} }))
vi.mock("@/lib/auth-token", async (original) => ({
  ...(await original<object>()),
  getAccessTokenProfile: () => runtime.profile,
}))
vi.mock("@tanstack/react-router", () => ({
  Navigate: ({ to }: { to: string }) => <p>Went to {to}</p>,
}))
vi.mock("@/components/ui/toaster", () => ({ toast: vi.fn() }))

const none = {
  minVisits: null,
  maxVisits: null,
  minSpent: null,
  visitedWithinDays: null,
  notVisitedForDays: null,
  menuItemIds: null,
  diets: null,
  birthdayThisMonth: null,
}
const texts: OfferTexts = {
  blocked: null,
  pricePerText: 5,
  textsThisMonth: 12,
  costThisMonth: 60,
  from: 8,
  to: 20,
}
const sent = {
  id: "c1",
  segmentName: "Regulars",
  rules: { ...none, minVisits: 5 },
  message: "Come by",
  voucherId: null,
  voucherCode: "BACK10",
  status: "SENT",
  createdAt: "2026-12-20T12:00:00.000Z",
  sentAt: "2026-12-20T12:00:00.000Z",
  results: {
    sent: 40,
    waiting: 2,
    notSent: 3,
    parts: 40,
    cost: 200,
    visited: 9,
  },
}
const lapsed = (days: number): CampaignInput => ({
  segmentName: "Not seen lately",
  rules: { minVisits: 1, notVisitedForDays: days },
  message: "We miss you",
  voucherId: null,
})
const estimated = (days: number, cost: number | null) => ({
  request: { query: ESTIMATE, variables: { input: lapsed(days) } },
  result: {
    data: {
      smsCampaignEstimate: {
        guests: 3,
        parts: 6,
        pricePerText: cost === null ? null : 5,
        cost,
        example: "Mamas: We miss you",
        partsEach: 2,
      },
    },
  },
})

function show(over: Partial<OfferTexts> = {}, mocks: object[] = []) {
  const page = {
    request: { query: OFFERS, variables: { visitDays: 14 } },
    result: {
      data: {
        offerTexts: { ...texts, ...over },
        guestSegments: [
          {
            id: "LAPSED",
            name: "Not seen lately",
            readyMade: true,
            rules: { ...none, minVisits: 1, notVisitedForDays: 60 },
            guests: 3,
          },
        ],
        smsCampaigns: [sent],
      },
    },
    maxUsageCount: 5,
  }
  const discounts = {
    request: { query: DISCOUNTS_QUERY },
    result: { data: { discountCampaigns: [] } },
  }
  render(
    <MockedProvider mocks={[page, discounts, ...mocks] as never}>
      <OffersPage />
    </MockedProvider>
  )
}
const write = async () => {
  fireEvent.click(
    await screen.findByRole("button", { name: "Text Not seen lately" })
  )
  fireEvent.change(await screen.findByLabelText("Message"), {
    target: { value: "We miss you" },
  })
}

beforeEach(() => {
  runtime.profile = {
    sub: "u",
    restaurantId: "r",
    name: "Efua",
    role: "OWNER",
  }
})
afterEach(cleanup)

it("shows what was sent, who came back and what it cost", async () => {
  show()
  expect(await screen.findByText("Came back")).toBeTruthy()
  expect(screen.getByText("40")).toBeTruthy()
  expect(screen.getByText("9")).toBeTruthy()
  expect(screen.getByText(/This month: 12 texts/)).toBeTruthy()
  expect(screen.getByRole("button", { name: "Stop the rest" })).toBeTruthy()
})

it("sends only for the cost shown, and only saves one draft when tried again", async () => {
  const saved = vi.fn((_variables: object) => ({
    data: { saveSmsCampaign: { id: "new" } },
  }))
  const send = vi.fn(() => ({
    data: { sendSmsCampaign: { id: "new" } },
  }))
  const save = (id: string | null) => ({
    request: { query: SAVE_CAMPAIGN, variables: { id, input: lapsed(60) } },
    result: () => saved({ id }),
  })
  const request = {
    query: SEND_CAMPAIGN,
    variables: { id: "new", maxCost: 30 },
  }
  show({}, [
    estimated(60, 30),
    save(null),
    { request, error: new Error("No connection") },
    save("new"),
    { request, result: send },
  ])
  await write()
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled
  ).toBe(true)
  const button = await screen.findByRole("button", {
    name: /^Send for .*0\.30/,
  })
  expect(screen.getByText("Mamas: We miss you")).toBeTruthy()
  fireEvent.click(button)
  expect((await screen.findByRole("alert")).textContent).toBe("No connection")
  fireEvent.click(screen.getByRole("button", { name: /^Send for/ }))
  await waitFor(() => expect(send).toHaveBeenCalledOnce())
  expect(saved.mock.calls).toEqual([[{ id: null }], [{ id: "new" }]])
})

it("asks for the cost again when the group changes", async () => {
  show({}, [estimated(60, 30), estimated(90, 10)])
  await write()
  await screen.findByRole("button", { name: /^Send for .*0\.30/ })
  fireEvent.change(screen.getByLabelText("Days without a visit"), {
    target: { value: "90" },
  })
  expect(screen.queryByRole("button", { name: /^Send for/ })).toBeNull()
  await screen.findByRole("button", { name: /^Send for .*0\.10/ })
})

it("lets offers be prepared but not sent before the price is set", async () => {
  show({ blocked: "NO_PRICE", pricePerText: null }, [estimated(60, null)])
  expect(await screen.findByText(/price of a text isn't set/)).toBeTruthy()
  await write()
  await screen.findByText("Mamas: We miss you")
  const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>("button", { name })
  expect(button("Send").disabled).toBe(true)
  expect(button("Save draft").disabled).toBe(false)
})

it("is only for people who may send offers", () => {
  runtime.profile = { ...runtime.profile, role: "MANAGER", permissions: [] }
  show()
  expect(screen.getByText("Went to /overview")).toBeTruthy()
})
