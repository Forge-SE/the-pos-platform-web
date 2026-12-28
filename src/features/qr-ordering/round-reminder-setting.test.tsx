// @vitest-environment jsdom
import { InMemoryCache } from "@apollo/client"
import { MockedProvider } from "@apollo/client/testing/react"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { QrCodeIcon } from "@phosphor-icons/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SettingsDialog } from "@/components/settings/settings-layout"
import {
  GUEST_ORDERING_SETTINGS,
  ORDER_POINTS,
  UPDATE_GUEST_ORDERING_SETTINGS,
} from "./operations"
import { QrOrderingSettings } from "./qr-ordering-settings"

const runtime = vi.hoisted(() => ({ toast: vi.fn(), allowed: true }))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))
vi.mock("@/lib/plan-access", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  usePlanAccess: () => ({ has: () => runtime.allowed }),
}))

const settings = {
  __typename: "GuestOrderingSettings",
  slug: "mamas",
  tableOrderingEnabled: true,
  walkInOrderingEnabled: false,
  roomOrderingEnabled: false,
  roomChargeEnabled: false,
  tableCashEnabled: true,
  tipsEnabled: false,
  tipPercents: [5, 10, 15],
  suggestionsEnabled: false,
  roundReminderMinutes: 0,
  paystackConnected: true,
  paystackWebhookUrl: null,
}

beforeEach(() => {
  runtime.toast.mockClear()
  runtime.allowed = true
})
afterEach(cleanup)

function open(saved: number, result: object = {}) {
  render(
    <MockedProvider
      cache={new InMemoryCache()}
      mocks={[
        {
          request: { query: GUEST_ORDERING_SETTINGS },
          result: {
            data: {
              guestOrderingSettings: {
                ...settings,
                roundReminderMinutes: saved,
              },
            },
          },
        },
        {
          request: { query: ORDER_POINTS },
          result: { data: { orderPoints: [] } },
        },
        {
          request: {
            query: UPDATE_GUEST_ORDERING_SETTINGS,
            variables: { input: { roundReminderMinutes: 20 } },
          },
          ...result,
        },
      ]}
    >
      <SettingsDialog
        open
        label="Restaurant settings"
        items={[{ id: "qr", label: "QR ordering", icon: QrCodeIcon }]}
        section="qr"
        onSectionChange={vi.fn()}
        onOpenChange={vi.fn()}
      >
        <QrOrderingSettings restaurantName="Mama's Kitchen" />
      </SettingsDialog>
    </MockedProvider>
  )
  return screen.findByRole("combobox", { name: "Another round reminder" })
}

async function choose(select: HTMLElement, name: string) {
  fireEvent.click(select)
  const option = await screen.findByRole("option", { name })
  fireEvent.pointerDown(option, { pointerType: "mouse" })
  fireEvent.click(option)
}

describe("another round reminder setting", () => {
  it("saves the delay and shows it without a reload", async () => {
    const select = await open(0, {
      result: {
        data: {
          updateGuestOrderingSettings: {
            ...settings,
            roundReminderMinutes: 20,
          },
        },
      },
    })
    expect(select.textContent).toContain("Off")
    await choose(select, "After 20 minutes")
    await waitFor(() => expect(select.textContent).toContain("20 minutes"))
    expect(runtime.toast).not.toHaveBeenCalled()
  })

  it("keeps the saved delay, even an unusual one, when saving fails", async () => {
    const select = await open(25, { error: new Error("offline") })
    expect(select.textContent).toContain("25 minutes")
    await choose(select, "After 20 minutes")
    await waitFor(() =>
      expect(runtime.toast).toHaveBeenCalledWith(
        expect.objectContaining({ status: "error" })
      )
    )
    expect(select.textContent).toContain("25 minutes")
  })

  it("can't be switched on without phone ordering in the plan", async () => {
    runtime.allowed = false
    const select = await open(20)
    expect(select.textContent).toContain("Off")
    expect(
      select.hasAttribute("disabled") ||
        select.getAttribute("aria-disabled") === "true"
    ).toBe(true)
  })
})
