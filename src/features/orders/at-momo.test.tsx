// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { AtNotice } from "@/features/guest/at-notice"
import { MomoOtpDialog } from "./momo-otp-dialog"
import { MomoRetryPanel } from "./momo-retry-panel"
import type { MomoRetryAttempt } from "./momo-retry-panel"
import { TakePaymentDialog } from "./take-payment-dialog"

const runtime = vi.hoisted(() => ({ paused: true, send: vi.fn() }))
vi.mock("@apollo/client/react", () => ({
  useMutation: () => [runtime.send, { loading: false }],
}))
vi.mock("@/lib/plan-access", () => ({
  usePlanAccess: () => ({ has: () => true }),
}))
vi.mock("@/lib/analytics/use-kill-switch", () => ({
  useKillSwitch: (flag: string) =>
    flag === "at-momo-disabled" && runtime.paused,
}))

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name })
const notice =
  "AT payments are temporarily unavailable, please use MTN, Telecel or cash."

beforeEach(() => {
  runtime.paused = true
  runtime.send.mockReset()
})
afterEach(cleanup)

function openMomo() {
  render(
    <TakePaymentDialog
      order={{ id: "o1", ticketNumber: "T1", total: 7500 }}
      onClose={() => undefined}
      onPaid={() => undefined}
    />
  )
  fireEvent.click(button("MoMo"))
}

it("turns AT off at the till and says what to use instead", () => {
  openMomo()
  expect(button("AT").disabled).toBe(true)
  expect(button("Telecel").disabled).toBe(false)
  expect(screen.getByText(notice)).toBeTruthy()
})

it("offers AT, without a notice, once it is switched back on", () => {
  runtime.paused = false
  openMomo()
  expect(button("AT").disabled).toBe(false)
  expect(screen.queryByText(notice)).toBeNull()
})

it("won't charge a saved AT number again while AT is off", async () => {
  const attempt: MomoRetryAttempt = {
    id: "a1",
    reference: "r1",
    status: "FAILED",
    provider: "AIRTELTIGO",
    phoneLast4: "4567",
    canRetryWithSavedNumber: true,
    providerStatus: "failed",
    displayText: null,
    failureReason: null,
    updatedAt: "2027-02-01T10:00:00.000Z",
  }
  render(
    <MomoRetryPanel
      order={{ id: "o1", ticketNumber: "T1", total: 7500 }}
      attempt={attempt}
    />
  )
  fireEvent.click(button("Try MoMo again"))
  fireEvent.click(button("Send MoMo prompt"))
  expect((await screen.findByRole("alert")).textContent).toContain(
    "AT payments are temporarily unavailable"
  )
  expect(runtime.send).not.toHaveBeenCalled()
})

it("tells staff what to do when an AT code never comes", () => {
  const { rerender } = render(
    <MomoOtpDialog reference="r1" network="AIRTELTIGO" onClose={vi.fn()} />
  )
  expect(screen.getByText(/AT codes don’t always arrive/)).toBeTruthy()
  rerender(<MomoOtpDialog reference="r1" network="MTN" onClose={vi.fn()} />)
  expect(screen.queryByText(/AT codes don’t always arrive/)).toBeNull()
})

it("only offers guests cash where the restaurant takes it", () => {
  const { container, rerender } = render(<AtNotice cashAllowed />)
  expect(container.textContent).toContain("MTN, Telecel or cash")
  rerender(<AtNotice cashAllowed={false} />)
  expect(container.textContent).toContain("MTN or Telecel.")
})
