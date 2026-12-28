// @vitest-environment jsdom
import { InMemoryCache } from "@apollo/client"
import { MockedProvider } from "@apollo/client/testing/react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { QrCodeIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SettingsDialog } from "@/components/settings/settings-layout"
import {
  GUEST_ORDERING_SETTINGS,
  ORDER_POINTS,
  UPDATE_GUEST_ORDERING_SETTINGS,
} from "./operations"
import { QrOrderingSettings } from "./qr-ordering-settings"
import { parseTipPercents } from "./tip-settings"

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

afterEach(cleanup)

describe("tip settings", () => {
  it("reads up to three whole percentages", () => {
    expect(parseTipPercents("15, 5 10%")).toEqual([5, 10, 15])
    for (const text of ["", "5, 10, 15, 20", "0", "51", "2.5", "ten"])
      expect(parseTipPercents(text)).toBeNull()
  })

  it("shows the saved switch, and the tips to offer, without a reload", async () => {
    render(
      <MockedProvider
        cache={new InMemoryCache()}
        mocks={[
          {
            request: { query: GUEST_ORDERING_SETTINGS },
            result: { data: { guestOrderingSettings: settings } },
          },
          {
            request: { query: ORDER_POINTS },
            result: { data: { orderPoints: [] } },
          },
          {
            request: {
              query: UPDATE_GUEST_ORDERING_SETTINGS,
              variables: { input: { tipsEnabled: true } },
            },
            result: {
              data: {
                updateGuestOrderingSettings: { ...settings, tipsEnabled: true },
              },
            },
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
    fireEvent.click(await screen.findByRole("switch", { name: "Tips" }))
    expect(await screen.findByLabelText("Suggested tips (%)")).toHaveProperty(
      "value",
      "5, 10, 15"
    )
  })
})
