// @vitest-environment jsdom
import { InMemoryCache } from "@apollo/client"
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { StarIcon } from "@phosphor-icons/react"
import { useState } from "react"
import type { ComponentProps } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SettingsDialog } from "@/components/settings/settings-layout"
import { MENU_MANAGEMENT_QUERY } from "@/features/menu/model"
import { PLAN_ACCESS } from "@/lib/plan-access"
import { CustomerPoints } from "./customer-points"
import { LoyaltySettings } from "./loyalty-settings"
import {
  CUSTOMER_POINTS,
  LOYALTY_PROGRAM,
  SAVE_LOYALTY_REWARD,
  TILL_MEMBER,
  UPDATE_LOYALTY_PROGRAM,
} from "./operations"
import type { LoyaltyReward } from "./operations"
import { TillPointsPanel, tillReward, useTillPoints } from "./till-points"

afterEach(cleanup)

const beer: LoyaltyReward = {
  id: "free-beer",
  name: "Free beer",
  points: 40,
  amountOff: null,
  menuItemId: "beer",
  itemName: "Beer",
  available: true,
}
const program = { enabled: true, spendPerPoint: 100, rewards: [beer] }
const programMock = (loyaltyProgram = program) => ({
  request: { query: LOYALTY_PROGRAM },
  result: { data: { loyaltyProgram } },
  maxUsageCount: 5,
})
const planMock = {
  request: { query: PLAN_ACCESS },
  result: {
    data: { myPlanAccess: { features: ["CUSTOMERS"], restricted: false } },
  },
}

describe("points at the till", () => {
  function Bag({ consent, online }: { consent: boolean; online: boolean }) {
    const till = useTillPoints("+233 24 123 4567", online)
    const [reward, setReward] = useState<LoyaltyReward | null>(null)
    const [joining, setJoining] = useState(false)
    return (
      <>
        <TillPointsPanel
          till={till}
          consent={consent}
          joining={joining}
          onJoining={setJoining}
          earns={50}
          reward={reward}
          onReward={setReward}
        />
        <output>{reward?.id ?? (joining ? "joining" : "none")}</output>
      </>
    )
  }
  const show = (points: number | null, consent = true, online = true) =>
    render(
      <MockedProvider
        mocks={[
          programMock(),
          planMock,
          {
            request: {
              query: TILL_MEMBER,
              variables: { search: "0241234567" },
            },
            result: {
              data: {
                customerLookup: [
                  { id: "other", phone: "0541234567", points: 900 },
                  { id: "ama", phone: "0241234567", points },
                ],
              },
            },
          },
        ]}
      >
        <Bag consent={consent} online={online} />
      </MockedProvider>
    )

  it("shows this customer's points and uses a reward in one tap", async () => {
    show(50)
    const use = await screen.findByRole("button", { name: "Use Free beer" })
    expect(screen.getByText("50")).toBeTruthy()
    fireEvent.click(use)
    expect(screen.getByRole("status").textContent).toBe("free-beer")
    fireEvent.click(screen.getByRole("button", { name: "Remove Free beer" }))
    expect(screen.getByRole("status").textContent).toBe("none")
  })

  it("offers to join, once they agree to save their number", async () => {
    show(null, false)
    const box = await screen.findByRole("checkbox")
    expect(box).toHaveProperty("disabled", true)
    cleanup()
    show(null)
    fireEvent.click(await screen.findByRole("checkbox"))
    expect(screen.getByRole("status").textContent).toBe("joining")
  })

  it("won't use a reward without that agreement", async () => {
    show(50, false)
    expect(
      await screen.findByRole("button", { name: "Use Free beer" })
    ).toHaveProperty("disabled", true)
  })

  it("says how far off the next reward is", async () => {
    show(30)
    expect(await screen.findByText("10 more for Free beer")).toBeTruthy()
  })

  it("shows nothing while the till is offline", async () => {
    show(50, true, false)
    await new Promise((done) => setTimeout(done, 20))
    expect(screen.queryByText(/points/i)).toBeNull()
  })

  it("drops the reward when its item leaves the bag", () => {
    const till = { program, points: 50 }
    expect(tillReward(till, "free-beer", ["beer"])).toBe(beer)
    expect(tillReward(till, "free-beer", ["rice"])).toBeNull()
    expect(
      tillReward({ program, points: 39 }, "free-beer", ["beer"])
    ).toBeNull()
  })
})

describe("points settings", () => {
  const show = (mocks: ComponentProps<typeof MockedProvider>["mocks"]) =>
    render(
      <MockedProvider cache={new InMemoryCache()} mocks={mocks}>
        <SettingsDialog
          open
          label="Restaurant settings"
          items={[{ id: "loyalty", label: "Loyalty points", icon: StarIcon }]}
          section="loyalty"
          onSectionChange={vi.fn()}
          onOpenChange={vi.fn()}
        >
          <LoyaltySettings />
        </SettingsDialog>
      </MockedProvider>
    )

  it("changes how much earns a point", async () => {
    show([
      programMock(),
      {
        request: {
          query: UPDATE_LOYALTY_PROGRAM,
          variables: { enabled: true, spendPerPoint: 250 },
        },
        result: {
          data: { updateLoyaltyProgram: { ...program, spendPerPoint: 250 } },
        },
      },
    ])
    const rate = await screen.findByLabelText("Spend for one point (GHS)")
    fireEvent.change(rate, { target: { value: "2.50" } })
    expect(screen.getByText("A GHS 100 order earns 40 points.")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText(/after spending about GHS 100/)).toBeTruthy()
  })

  it("adds a reward, after saying what is missing", async () => {
    show([
      programMock(),
      {
        request: { query: MENU_MANAGEMENT_QUERY },
        result: { data: { menuCategories: [], menuItems: [] } },
      },
      {
        request: {
          query: SAVE_LOYALTY_REWARD,
          variables: {
            input: { name: "GHS 10 off", points: 60, amountOff: 1000 },
          },
        },
        result: {
          data: {
            saveLoyaltyReward: {
              ...program,
              rewards: [
                beer,
                {
                  ...beer,
                  id: "ten",
                  name: "GHS 10 off",
                  points: 60,
                  amountOff: 1000,
                  menuItemId: null,
                  itemName: null,
                },
              ],
            },
          },
        },
      },
    ])
    fireEvent.click(await screen.findByRole("button", { name: "Add reward" }))
    fireEvent.click(screen.getByRole("radio", { name: "Money off" }))
    fireEvent.change(screen.getByLabelText("Reward name"), {
      target: { value: "GHS 10 off" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Save reward" }))
    expect(screen.getByRole("alert").textContent).toMatch(/points it costs/)
    fireEvent.change(screen.getByLabelText("Points it costs"), {
      target: { value: "60" },
    })
    fireEvent.change(screen.getByLabelText("Money off (GHS)"), {
      target: { value: "10" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Save reward" }))
    expect(
      await screen.findByRole("button", { name: "Change GHS 10 off" })
    ).toBeTruthy()
  })
})

describe("a customer's points", () => {
  it("explains each change", async () => {
    render(
      <MockedProvider
        mocks={[
          {
            request: { query: CUSTOMER_POINTS, variables: { customerId: "c" } },
            result: {
              data: {
                customerPoints: {
                  joinedAt: "2026-12-29T10:00:00Z",
                  points: 10,
                  entries: [
                    {
                      id: "2",
                      kind: "REDEEM",
                      points: -40,
                      rewardName: "Free beer",
                      ticketNumber: "A2",
                      createdAt: "2026-12-29T11:00:00Z",
                    },
                    {
                      id: "1",
                      kind: "EARN",
                      points: 50,
                      rewardName: null,
                      ticketNumber: "A1",
                      createdAt: "2026-12-29T10:00:00Z",
                    },
                  ],
                },
              },
            },
          },
        ]}
      >
        <CustomerPoints customerId="c" />
      </MockedProvider>
    )
    expect(await screen.findByText("Used: Free beer")).toBeTruthy()
    expect(screen.getByText("+50")).toBeTruthy()
    expect(screen.getByText("-40")).toBeTruthy()
  })
})
