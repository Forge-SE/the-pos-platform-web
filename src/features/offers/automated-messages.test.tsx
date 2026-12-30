// @vitest-environment jsdom
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { DISCOUNTS_QUERY } from "@/features/pricing/model"
import { AutomatedMessages } from "./automated-messages"
import {
  AUTOMATED_ESTIMATE,
  AUTOMATED_MESSAGES,
  SAVE_AUTOMATED_MESSAGE,
} from "./automated-operations"
import type { AutomatedMessage } from "./automated-operations"
import type { OfferTexts } from "./operations"

vi.mock("@/components/ui/toaster", () => ({ toast: vi.fn() }))
afterEach(cleanup)

const texts: OfferTexts = {
  blocked: null,
  pricePerText: 5,
  textsThisMonth: 0,
  costThisMonth: 0,
  from: 8,
  to: 20,
}
const missYou: AutomatedMessage = {
  journey: "MISS_YOU",
  enabled: false,
  message: "We miss you",
  voucherId: null,
  voucherWorks: true,
  days: 60,
  priceWentUp: false,
  results: { sent: 0, waiting: 0, notSent: 0, parts: 0, cost: 0, visited: 0 },
}
const input = {
  journey: "MISS_YOU",
  enabled: false,
  message: "We miss you",
  voucherId: null,
  days: 45,
}

function show(
  message: AutomatedMessage,
  mocks: object[] = [],
  over: Partial<OfferTexts> = {}
) {
  const all = [
    {
      request: { query: AUTOMATED_MESSAGES, variables: { visitDays: 14 } },
      result: { data: { automatedMessages: [message] } },
      maxUsageCount: 5,
    },
    {
      request: { query: DISCOUNTS_QUERY },
      result: { data: { discountCampaigns: [] } },
    },
    {
      request: {
        query: AUTOMATED_ESTIMATE,
        variables: { input: { ...input, days: 60 } },
      },
      result: { data: { automatedMessageEstimate: estimate(over) } },
    },
    ...mocks,
  ]
  render(
    <MockedProvider mocks={all as never}>
      <AutomatedMessages texts={{ ...texts, ...over }} visitDays={14} />
    </MockedProvider>
  )
}
const estimate = (over: Partial<OfferTexts> = {}) => ({
  example: "Mamas: We miss you",
  partsEach: 2,
  costEach: over.blocked ? null : 10,
  monthlyGuests: 30,
})
const open = async () =>
  fireEvent.click(await screen.findByRole("button", { name: /We miss you/ }))

it("shows the cost before turning one on, and agrees to that price", async () => {
  const saved = vi.fn(() => ({
    data: { saveAutomatedMessage: { journey: "MISS_YOU" } },
  }))
  show(missYou, [
    {
      request: { query: AUTOMATED_ESTIMATE, variables: { input } },
      result: { data: { automatedMessageEstimate: estimate() } },
    },
    {
      request: {
        query: SAVE_AUTOMATED_MESSAGE,
        variables: { input: { ...input, enabled: true, pricePerText: 5 } },
      },
      result: saved,
    },
  ])
  await open()
  fireEvent.change(await screen.findByLabelText("Days without a visit"), {
    target: { value: "45" },
  })
  expect(screen.queryByRole("button", { name: /per guest/ })).toBeNull()
  const on = await screen.findByRole("button", {
    name: /^Turn on, at .*0\.10 per guest/,
  })
  expect(screen.getByText("Mamas: We miss you")).toBeTruthy()
  expect(screen.getByText(/3\.00/)).toBeTruthy()
  fireEvent.click(on)
  await waitFor(() => expect(saved).toHaveBeenCalledOnce())
})

it("can be prepared, but not turned on, before the price is set", async () => {
  show(missYou, [], { blocked: "NO_PRICE", pricePerText: null })
  await open()
  await screen.findByText("Mamas: We miss you")
  const button = (name: string) =>
    screen.getByRole<HTMLButtonElement>("button", { name })
  expect(button("Turn on").disabled).toBe(true)
  expect(button("Save, but keep off").disabled).toBe(false)
})

it("says when one that is on has paused, and what it has done", async () => {
  show({
    ...missYou,
    enabled: true,
    priceWentUp: true,
    results: { ...missYou.results, sent: 40, cost: 200, visited: 9 },
  })
  expect(await screen.findByText("Paused")).toBeTruthy()
  expect(screen.getByText(/price of a text went up/)).toBeTruthy()
  expect(screen.getByText("40")).toBeTruthy()
  expect(screen.getByText("9")).toBeTruthy()
})
