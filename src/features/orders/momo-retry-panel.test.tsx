// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import {
  MOMO_RETRY_WAIT_MS,
  MomoRetryPanel,
  momoNextStep,
} from "./momo-retry-panel"
import type { MomoRetryAttempt } from "./momo-retry-panel"

const actions = vi.hoisted(() => ({
  verify: vi.fn(),
  retry: vi.fn(),
  submitOtp: vi.fn(),
  toast: vi.fn(),
}))
vi.mock("@apollo/client/react", () => ({
  useMutation: (document: {
    definitions: Array<{ kind: string; name?: { value: string } }>
  }) => {
    const name = document.definitions.find(
      (definition) => definition.kind === "OperationDefinition"
    )?.name?.value
    return [
      name === "RetryOrderMomoPayment"
        ? actions.retry
        : name === "SubmitMomoOtp"
          ? actions.submitOtp
          : actions.verify,
      { loading: false },
    ]
  },
}))
vi.mock("@/lib/plan-access", async (original) => ({
  ...(await original()),
  usePlanAccess: () => ({ has: () => true, restricted: false }),
}))
vi.mock("@/components/ui/toaster", () => ({ toast: actions.toast }))
vi.mock("@/features/orders/momo-phone-input", () => ({
  MomoPhoneInput: ({
    value,
    onChange,
  }: {
    value: string
    onChange: (value: string) => void
  }) => (
    <input
      aria-label="MoMo wallet number"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}))
vi.mock("@/features/pricing/modals/pricing-dialog", () => ({
  PricingDialog: ({
    children,
    title,
  }: {
    children: React.ReactNode
    title: string
  }) => (
    <div role="dialog" aria-label={title}>
      {children}
    </div>
  ),
}))

const order = { id: "order-1", ticketNumber: "T0042", total: 4500 }
const now = Date.parse("2026-11-28T12:00:00Z")
function attempt(overrides: Partial<MomoRetryAttempt> = {}): MomoRetryAttempt {
  return {
    id: "attempt-1",
    reference: "pos-1",
    status: "PENDING",
    provider: "MTN",
    phoneLast4: "4567",
    canRetryWithSavedNumber: true,
    providerStatus: "pay_offline",
    displayText: null,
    failureReason: null,
    updatedAt: new Date(now - 10_000).toISOString(),
    ...overrides,
  }
}
const started = (overrides: Partial<MomoRetryAttempt> = {}) => ({
  data: {
    retryMomoPayment: {
      ...attempt({ id: "attempt-2", reference: "pos-2", ...overrides }),
      receiptDeliveryStatus: "NOT_REQUESTED",
    },
  },
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(now)
  actions.retry.mockReset().mockResolvedValue(started())
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("momoNextStep", () => {
  it("offers the code step while Paystack waits for an OTP", () => {
    expect(
      momoNextStep(attempt({ providerStatus: "send_otp" }), now).step
    ).toBe("otp")
  })
  it("only offers a resend after the prompt has had time to be approved", () => {
    expect(momoNextStep(attempt(), now)).toEqual({
      step: "check",
      canResend: false,
    })
    expect(
      momoNextStep(
        attempt({
          updatedAt: new Date(now - MOMO_RETRY_WAIT_MS).toISOString(),
        }),
        now
      )
    ).toEqual({ step: "check", canResend: true })
  })
  it("offers a retry for a failed charge", () => {
    expect(momoNextStep(attempt({ status: "FAILED" }), now).step).toBe("retry")
  })
})

describe("MomoRetryPanel", () => {
  it("checks a fresh PIN prompt instead of charging again", async () => {
    actions.verify.mockResolvedValue({
      data: {
        verifyMomoPayment: {
          ...attempt(),
          receiptDeliveryStatus: "NOT_REQUESTED",
        },
      },
    })
    render(<MomoRetryPanel order={order} attempt={attempt()} />)
    expect(screen.queryByRole("button", { name: "Resend prompt" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Check payment" }))
    await waitFor(() =>
      expect(actions.verify).toHaveBeenCalledWith({
        variables: { reference: "pos-1" },
      })
    )
    expect(actions.retry).not.toHaveBeenCalled()
  })

  it("retries a failed charge with the saved number in one tap", async () => {
    const onChanged = vi.fn()
    render(
      <MomoRetryPanel
        order={order}
        attempt={attempt({ status: "FAILED", failureReason: "Declined" })}
        onChanged={onChanged}
      />
    )
    fireEvent.click(screen.getByRole("button", { name: "Try MoMo again" }))
    expect(screen.getByText("4567")).toBeDefined()
    fireEvent.click(screen.getByRole("button", { name: "Send MoMo prompt" }))
    await waitFor(() => expect(actions.retry).toHaveBeenCalledOnce())
    expect(actions.retry.mock.calls[0][0]).toMatchObject({
      variables: {
        input: {
          orderId: "order-1",
          provider: "MTN",
          phone: null,
          idempotencyKey: expect.any(String),
        },
      },
    })
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
  })

  it("sends a different number and network when the cashier changes them", async () => {
    render(
      <MomoRetryPanel order={order} attempt={attempt({ status: "FAILED" })} />
    )
    fireEvent.click(screen.getByRole("button", { name: "Try MoMo again" }))
    fireEvent.click(screen.getByRole("button", { name: "Telecel" }))
    fireEvent.click(
      screen.getByRole("button", { name: "Use a different number" })
    )
    fireEvent.change(screen.getByLabelText("MoMo wallet number"), {
      target: { value: "+233201234567" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Send MoMo prompt" }))
    await waitFor(() => expect(actions.retry).toHaveBeenCalledOnce())
    expect(actions.retry.mock.calls[0][0]).toMatchObject({
      variables: {
        input: { provider: "VODAFONE", phone: "+233201234567" },
      },
    })
  })

  it("asks for a number when none was saved", () => {
    render(
      <MomoRetryPanel
        order={order}
        attempt={attempt({ status: "FAILED", canRetryWithSavedNumber: false })}
      />
    )
    fireEvent.click(screen.getByRole("button", { name: "Try MoMo again" }))
    expect(screen.getByLabelText("MoMo wallet number")).toBeDefined()
    fireEvent.click(screen.getByRole("button", { name: "Send MoMo prompt" }))
    expect(screen.getByRole("alert").textContent).toContain("MoMo number")
    expect(actions.retry).not.toHaveBeenCalled()
  })

  it("reuses the idempotency key when a failed retry is resubmitted", async () => {
    actions.retry.mockRejectedValueOnce(new Error("Network failure"))
    render(
      <MomoRetryPanel order={order} attempt={attempt({ status: "FAILED" })} />
    )
    fireEvent.click(screen.getByRole("button", { name: "Try MoMo again" }))
    const submit = screen.getByRole("button", { name: "Send MoMo prompt" })
    fireEvent.click(submit)
    await waitFor(() => expect(screen.getByRole("alert")).toBeDefined())
    fireEvent.click(submit)
    await waitFor(() => expect(actions.retry).toHaveBeenCalledTimes(2))
    expect(actions.retry.mock.calls[0][0]).toEqual(
      actions.retry.mock.calls[1][0]
    )
  })

  it("moves straight to the code step when the new charge needs an OTP", async () => {
    actions.retry.mockResolvedValue(started({ providerStatus: "send_otp" }))
    render(
      <MomoRetryPanel order={order} attempt={attempt({ status: "FAILED" })} />
    )
    fireEvent.click(screen.getByRole("button", { name: "Try MoMo again" }))
    fireEvent.click(screen.getByRole("button", { name: "Send MoMo prompt" }))
    await waitFor(() =>
      expect(screen.getByLabelText("One-time code")).toBeDefined()
    )
  })

  it("renders nothing without a MoMo attempt", () => {
    const { container } = render(
      <MomoRetryPanel order={order} attempt={null} />
    )
    expect(container.innerHTML).toBe("")
  })
})
