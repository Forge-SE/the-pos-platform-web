// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { PaymentAlertSettings } from "./payment-alert-settings"

interface Settings {
  enabled: boolean
  minimumAmount: number
  recipients: Array<{ name: string; phone: string }>
}
const off: Settings = { enabled: false, minimumAmount: 0, recipients: [] }
interface Runtime {
  save: ReturnType<typeof vi.fn>
  toast: ReturnType<typeof vi.fn>
  settings: Settings | null
}
const runtime = vi.hoisted((): Runtime => ({
  save: vi.fn(),
  toast: vi.fn(),
  settings: null,
}))
vi.mock("@apollo/client/react", () => ({
  useQuery: () => ({ data: { paymentAlertSettings: runtime.settings } }),
  useMutation: () => [runtime.save, { loading: false }],
}))
vi.mock("@/components/ui/toaster", () => ({ toast: runtime.toast }))

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Save" }))

beforeEach(() => {
  runtime.settings = off
  runtime.save.mockReset().mockResolvedValue({})
  runtime.toast.mockReset()
})
afterEach(cleanup)

it("starts off, says texts cost money, and saves who to text in pesewas", async () => {
  render(<PaymentAlertSettings />)
  const toggle = screen.getByRole("switch", { name: "Payment texts" })
  expect(toggle.getAttribute("aria-checked")).toBe("false")
  expect(screen.getByText(/Texts cost money/)).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull()

  fireEvent.click(toggle)
  type("Name 1", "Kofi")
  type("Mobile number 1", "024 123 4567")
  type("Minimum payment (GHS)", "50.5")
  submit()
  await waitFor(() => expect(runtime.toast).toHaveBeenCalled())
  expect(runtime.save).toHaveBeenCalledWith({
    variables: {
      input: {
        enabled: true,
        minimumAmount: 5050,
        recipients: [{ name: "Kofi", phone: "024 123 4567" }],
      },
    },
  })
})

it("adds and removes people, up to five", () => {
  runtime.settings = {
    enabled: true,
    minimumAmount: 2000,
    recipients: ["A", "B", "C", "D"].map((name, index) => ({
      name,
      phone: `024123456${index}`,
    })),
  }
  render(<PaymentAlertSettings />)
  expect(
    screen.getByLabelText<HTMLInputElement>("Minimum payment (GHS)").value
  ).toBe("20.00")
  fireEvent.click(screen.getByRole("button", { name: "Add person" }))
  expect(screen.getByLabelText("Name 5")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Add person" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Remove 1" }))
  expect(screen.getByLabelText<HTMLInputElement>("Name 1").value).toBe("B")
})

it("explains a bad amount, and keeps what was typed when saving fails", async () => {
  runtime.settings = {
    ...off,
    enabled: true,
    recipients: [{ name: "Kofi", phone: "0241234567" }],
  }
  render(<PaymentAlertSettings />)
  type("Minimum payment (GHS)", "fifty")
  submit()
  expect((await screen.findByRole("alert")).textContent).toContain("cedis")
  expect(runtime.save).not.toHaveBeenCalled()

  runtime.save.mockRejectedValue(new Error("Add at least one person to text."))
  type("Minimum payment (GHS)", "50")
  submit()
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Add at least one person to text."
  )
  expect(
    screen.getByLabelText<HTMLInputElement>("Minimum payment (GHS)").value
  ).toBe("50")
})
