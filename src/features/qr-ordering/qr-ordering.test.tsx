// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { QrCodeIcon } from "@phosphor-icons/react"

import { SettingsDialog } from "@/components/settings/settings-layout"
import { minutesSince, requestDetail } from "./table-cards"
import { printSheetHtml, qrFileName } from "./qr-image"
import { QrOrderingSettings } from "./qr-ordering-settings"
import type {
  GuestOrderingSettings,
  OrderPoint,
  ServiceRequest,
} from "./operations"

const runtime = vi.hoisted(() => ({
  settings: null as GuestOrderingSettings | null,
  points: [] as OrderPoint[],
  mutate: vi.fn(),
  toast: vi.fn(),
}))

vi.mock("@apollo/client/react", () => ({
  useQuery: (document: {
    definitions: Array<{ name?: { value: string } }>
  }) => {
    const name = document.definitions[0]?.name?.value
    return {
      data:
        name === "GuestOrderingSettings"
          ? runtime.settings && { guestOrderingSettings: runtime.settings }
          : { orderPoints: runtime.points },
      loading: false,
      error: undefined,
      refetch: vi.fn(),
    }
  },
  useMutation: () => [runtime.mutate, { loading: false }],
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))

const settings: GuestOrderingSettings = {
  slug: "r-kitchen",
  tableOrderingEnabled: true,
  walkInOrderingEnabled: false,
  roomOrderingEnabled: false,
  roomChargeEnabled: false,
  tableCashEnabled: true,
  tipsEnabled: false,
  tipPercents: [5, 10, 15],
  suggestionsEnabled: false,
  roundReminderMinutes: 0,
  paystackConnected: false,
  paystackWebhookUrl: "https://api.example.com/webhooks/paystack/r-kitchen",
}

const point: OrderPoint = {
  id: "p1",
  kind: "TABLE",
  label: "Table 4",
  area: "Patio",
  active: true,
  url: "https://order.example.com/r/r-kitchen?t=abc",
  tokenRotatedAt: "2026-12-01T10:00:00Z",
  createdAt: "2026-12-01T10:00:00Z",
}

function request(overrides: Partial<ServiceRequest>): ServiceRequest {
  return {
    id: "s1",
    kind: "CALL_WAITER",
    status: "OPEN",
    orderPointId: "p1",
    pointLabel: "Table 4",
    tableSessionId: "t1",
    note: null,
    amountDue: null,
    cashTendered: null,
    changeDue: null,
    acknowledgedAt: null,
    resolvedAt: null,
    createdAt: "2026-12-07T10:00:00Z",
    ...overrides,
  }
}

function view() {
  return render(
    <SettingsDialog
      open
      label="Restaurant settings"
      items={[{ id: "qr", label: "QR ordering", icon: QrCodeIcon }]}
      section="qr"
      onSectionChange={() => undefined}
      onOpenChange={() => undefined}
    >
      <QrOrderingSettings restaurantName="Kitchen" />
    </SettingsDialog>
  )
}

describe("QR ordering settings", () => {
  beforeEach(() => {
    runtime.settings = settings
    runtime.points = [point]
    runtime.mutate.mockReset().mockResolvedValue({})
  })
  afterEach(cleanup)

  it("shows the switches, the webhook URL and a warning when Paystack is missing", () => {
    view()
    expect(
      screen.getByRole("switch", { name: "Table ordering" })
    ).toHaveProperty("ariaChecked", "true")
    expect(
      screen.getByRole("switch", { name: "Walk-in ordering" })
    ).toHaveProperty("ariaChecked", "false")
    expect(screen.getByLabelText("Paystack webhook URL")).toHaveProperty(
      "value",
      settings.paystackWebhookUrl
    )
    expect(screen.getByRole("note").textContent).toMatch(/connects Paystack/)
  })

  it("saves a switch with only the field that changed", () => {
    view()
    fireEvent.click(screen.getByRole("switch", { name: "Walk-in ordering" }))
    expect(runtime.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: { input: { walkInOrderingEnabled: true } },
      })
    )
  })

  it("offers charging to the room only once room ordering is on", () => {
    view()
    expect(screen.queryByRole("switch", { name: "Charge to room" })).toBeNull()
    cleanup()
    runtime.settings = { ...settings, roomOrderingEnabled: true }
    view()
    fireEvent.click(screen.getByRole("switch", { name: "Charge to room" }))
    expect(runtime.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: { input: { roomChargeEnabled: true } },
      })
    )
  })

  it("lets the restaurant choose the tips once tipping is on", () => {
    view()
    expect(screen.queryByLabelText("Suggested tips (%)")).toBeNull()
    cleanup()
    runtime.settings = { ...settings, tipsEnabled: true }
    view()
    const tips = screen.getByLabelText("Suggested tips (%)")
    const save = screen.getByRole("button", { name: "Save" })
    expect(tips).toHaveProperty("value", "5, 10, 15")
    expect(save).toHaveProperty("disabled", true)
    fireEvent.change(tips, { target: { value: "10, 80" } })
    expect(save).toHaveProperty("disabled", true)
    fireEvent.change(tips, { target: { value: "20%, 10" } })
    fireEvent.click(save)
    expect(runtime.mutate).toHaveBeenCalledWith({
      variables: { input: { tipPercents: [10, 20] } },
    })
  })

  it("lists each code and pauses one with its switch", () => {
    view()
    expect(screen.getByText("Table 4")).toBeTruthy()
    expect(screen.getByText(point.url)).toBeTruthy()
    fireEvent.click(
      screen.getByRole("switch", { name: "Table 4 accepts orders" })
    )
    expect(runtime.mutate).toHaveBeenCalledWith({
      variables: { ids: ["p1"], enabled: false },
    })
  })

  it("stops ordering at every table in an area at once", () => {
    runtime.points = [
      point,
      { ...point, id: "p2", label: "Table 5", orderingPaused: false },
      { ...point, id: "p3", label: "Table 6", area: null },
    ]
    view()
    fireEvent.click(
      screen.getByRole("switch", { name: "Phone ordering, Patio" })
    )
    expect(runtime.mutate).toHaveBeenCalledWith({
      variables: { ids: ["p1", "p2"], enabled: false },
    })
  })

  it("shows a paused table as off, and turns it back on", () => {
    runtime.points = [{ ...point, orderingPaused: true }]
    view()
    const toggle = screen.getByRole("switch", {
      name: "Table 4 accepts orders",
    })
    expect(toggle).toHaveProperty("ariaChecked", "false")
    fireEvent.click(toggle)
    expect(runtime.mutate).toHaveBeenCalledWith({
      variables: { ids: ["p1"], enabled: true },
    })
  })

  it("offers to move a printed code only when there is another table", () => {
    view()
    const name = "Move Table 4 code to another table"
    expect(screen.queryByRole("button", { name })).toBeNull()
    cleanup()
    runtime.points = [point, { ...point, id: "p2", label: "Table 5" }]
    view()
    fireEvent.click(screen.getByRole("button", { name }))
    expect(screen.getByRole("button", { name: "Swap codes" })).toHaveProperty(
      "disabled",
      true
    )
  })

  it("asks before making a new code, because the printed one stops working", () => {
    view()
    fireEvent.click(
      screen.getByRole("button", { name: "New code for Table 4" })
    )
    expect(runtime.mutate).not.toHaveBeenCalled()
    expect(
      screen.getByText(/printed code and any NFC tag will stop working/)
    ).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Make new code" }))
    expect(runtime.mutate).toHaveBeenCalledWith({ variables: { id: "p1" } })
  })

  it("adds a table code", () => {
    view()
    fireEvent.change(screen.getAllByLabelText("Name")[0], {
      target: { value: " Table 5 " },
    })
    fireEvent.click(screen.getByRole("button", { name: "Add" }))
    expect(runtime.mutate).toHaveBeenCalledWith({
      variables: { input: { kind: "TABLE", label: "Table 5", area: null } },
    })
  })
})

describe("QR print sheet", () => {
  it("escapes labels and names the download after the restaurant and table", async () => {
    const html = printSheetHtml("Ama's <Kitchen>", [
      { label: "Table <4>", url: point.url, caption: "Scan to order" },
    ])
    expect(html).toContain("Table &lt;4&gt;")
    expect(html).toContain("Ama's &lt;Kitchen&gt;")
    expect(html).toContain("Powered by Ovaal")
    expect(qrFileName("Ama's Kitchen", "Table 4")).toBe(
      "ama-s-kitchen-table-4.png"
    )
  })
})

describe("floor requests", () => {
  it("tells staff how much cash to collect and what change to bring", () => {
    expect(
      requestDetail(
        request({
          kind: "CASH_PAYMENT",
          amountDue: 9000,
          cashTendered: 10000,
          changeDue: 1000,
        })
      )
    ).toBe("Collect GHS 90.00 · bring GHS 10.00 change")
    expect(
      requestDetail(request({ kind: "REQUEST_BILL", amountDue: 4550 }))
    ).toBe("Bill GHS 45.50")
    expect(requestDetail(request({ note: "Extra napkins" }))).toBe(
      "Extra napkins"
    )
  })

  it("says how long a guest has waited", () => {
    const at = Date.parse("2026-12-07T10:00:00Z")
    expect(minutesSince("2026-12-07T10:00:00Z", at + 20_000)).toBe("just now")
    expect(minutesSince("2026-12-07T10:00:00Z", at + 7 * 60_000)).toBe(
      "7 min ago"
    )
    expect(minutesSince("2026-12-07T10:00:00Z", at + 75 * 60_000)).toBe(
      "1 h 15 min ago"
    )
  })
})
