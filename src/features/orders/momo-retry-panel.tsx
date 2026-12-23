import { useEffect, useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation } from "@apollo/client/react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import {
  AT_PAUSED_MESSAGE,
  AtPausedNote,
  useAtPaused,
} from "@/features/orders/at-momo"
import { MomoOtpDialog, needsMomoOtp } from "@/features/orders/momo-otp-dialog"
import { MomoPhoneInput } from "@/features/orders/momo-phone-input"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"
import { track } from "@/lib/analytics"
import { usePlanAccess } from "@/lib/plan-access"

/** Must match MOMO_RETRY_WAIT_MS in the core payments service. */
export const MOMO_RETRY_WAIT_MS = 120_000

export const MOMO_ATTEMPT_FIELDS = gql`
  fragment MomoRetryAttemptFields on MomoPaymentAttempt {
    id
    reference
    status
    provider
    phoneLast4
    canRetryWithSavedNumber
    providerStatus
    displayText
    failureReason
    updatedAt
  }
`

const VERIFY_MOMO = gql`
  mutation VerifyOrderMomoPayment($reference: String!) {
    verifyMomoPayment(reference: $reference) {
      ...MomoRetryAttemptFields
      receiptDeliveryStatus
    }
  }
  ${MOMO_ATTEMPT_FIELDS}
`

const RETRY_MOMO = gql`
  mutation RetryOrderMomoPayment($input: RetryMomoPaymentInput!) {
    retryMomoPayment(input: $input) {
      ...MomoRetryAttemptFields
      receiptDeliveryStatus
    }
  }
  ${MOMO_ATTEMPT_FIELDS}
`

type Provider = "MTN" | "VODAFONE" | "AIRTELTIGO"

export interface MomoRetryAttempt {
  id: string
  reference: string
  status: "PENDING" | "SUCCESS" | "FAILED"
  provider: Provider
  phoneLast4: string
  canRetryWithSavedNumber: boolean
  providerStatus: string | null
  displayText: string | null
  failureReason: string | null
  updatedAt: string
}

interface AttemptResult extends MomoRetryAttempt {
  receiptDeliveryStatus: string
}

const networks: { id: Provider; label: string }[] = [
  { id: "MTN", label: "MTN" },
  { id: "VODAFONE", label: "Telecel" },
  { id: "AIRTELTIGO", label: "AT" },
]

export type MomoNextStep = "otp" | "check" | "retry" | "none"

/** The single next step a cashier should take for an unpaid MoMo order. */
export function momoNextStep(
  attempt: MomoRetryAttempt | null | undefined,
  now: number
): { step: MomoNextStep; canResend: boolean } {
  if (!attempt) return { step: "none", canResend: false }
  if (needsMomoOtp(attempt)) return { step: "otp", canResend: false }
  if (attempt.status === "FAILED") return { step: "retry", canResend: false }
  const waited = now - new Date(attempt.updatedAt).getTime()
  return {
    step: "check",
    canResend: attempt.status === "PENDING" && waited >= MOMO_RETRY_WAIT_MS,
  }
}

function useNow(enabled: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    const timer = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(timer)
  }, [enabled])
  return now
}

function announce(attempt: AttemptResult) {
  if (attempt.status === "SUCCESS") {
    toast({
      title: "MoMo payment received",
      description:
        attempt.receiptDeliveryStatus === "FAILED"
          ? "Payment saved. Receipt delivery needs a retry."
          : "Payment saved. The order is paid.",
      status: "success",
    })
  } else if (attempt.status === "FAILED") {
    toast({
      title: "MoMo payment failed",
      description:
        attempt.failureReason ||
        attempt.displayText ||
        "The provider did not complete the charge.",
      status: "error",
    })
  } else if (!needsMomoOtp(attempt)) {
    toast({
      title: "Waiting for the customer",
      description:
        attempt.displayText ||
        "Ask the customer to approve the prompt on their phone.",
      status: "information",
    })
  }
}

/**
 * Shows the one next step for an order whose MoMo payment has not landed:
 * enter the texted code, check the pending charge, or charge again.
 */
export function MomoRetryPanel({
  order,
  attempt,
  compact = false,
  onChanged,
}: {
  order: { id: string; ticketNumber: string; total: number }
  attempt: MomoRetryAttempt | null | undefined
  compact?: boolean
  onChanged?: () => void
}) {
  const now = useNow(attempt?.status === "PENDING")
  const { step, canResend } = momoNextStep(attempt, now)
  const [otpReference, setOtpReference] = useState<string | null>(null)
  const [otpNetwork, setOtpNetwork] = useState(attempt?.provider)
  const [retrying, setRetrying] = useState(false)
  const busy = useRef(false)
  const { has } = usePlanAccess()
  const [verify, { loading: checking }] = useMutation<{
    verifyMomoPayment: AttemptResult
  }>(VERIFY_MOMO)

  if (!attempt || step === "none") return null

  async function check() {
    if (!attempt || busy.current) return
    busy.current = true
    try {
      const result = await verify({
        variables: { reference: attempt.reference },
      })
      const checked = result.data?.verifyMomoPayment
      if (!checked) throw new Error("No payment status was returned.")
      announce(checked)
      onChanged?.()
    } catch (caught) {
      toast({
        title: "Couldn’t check the MoMo payment",
        description: mutationMessage(caught, "Try again in a moment."),
        status: "error",
      })
    } finally {
      busy.current = false
    }
  }

  const size = compact ? "sm" : "lg"
  const label =
    step === "otp"
      ? "Waiting for the one-time code"
      : step === "retry"
        ? `MoMo failed${attempt.failureReason ? `: ${attempt.failureReason}` : ""}`
        : canResend
          ? "No response to the MoMo prompt yet"
          : "Waiting for the customer’s PIN"

  return (
    <div
      className={compact ? "space-y-2" : "space-y-3"}
      onClick={(event) => event.stopPropagation()}
    >
      <p
        key={step}
        className={`flex items-center gap-2 text-xs text-muted-foreground ${step === "retry" ? "motion-shake" : "motion-fade"}`}
      >
        {step !== "retry" && (
          <span
            aria-hidden="true"
            className="motion-attention size-2 shrink-0 rounded-full bg-amber-500"
          />
        )}
        {label}
      </p>
      <div className="flex flex-wrap gap-2">
        {step === "otp" && (
          <Button
            size={size}
            onClick={() => {
              setOtpNetwork(attempt.provider)
              setOtpReference(attempt.reference)
            }}
          >
            Enter code
          </Button>
        )}
        {step === "check" && (
          <Button
            size={size}
            variant={canResend ? "outline" : "default"}
            disabled={checking}
            onClick={() => void check()}
          >
            {checking ? "Checking…" : "Check payment"}
          </Button>
        )}
        {has("TILL_MOMO") &&
          (step === "retry" || step === "otp" || canResend) && (
            <Button
              size={size}
              variant={step === "retry" ? "default" : "outline"}
              disabled={checking}
              onClick={() => setRetrying(true)}
            >
              {step === "retry" ? "Try MoMo again" : "Resend prompt"}
            </Button>
          )}
      </div>
      {otpReference && (
        <MomoOtpDialog
          key={otpReference}
          reference={otpReference}
          network={otpNetwork}
          title={`Order ${order.ticketNumber}: enter the one-time code`}
          onClose={() => {
            setOtpReference(null)
            onChanged?.()
          }}
        />
      )}
      {retrying && (
        <RetryMomoDialog
          order={order}
          attempt={attempt}
          onClose={() => setRetrying(false)}
          onStarted={(next) => {
            setRetrying(false)
            if (needsMomoOtp(next)) {
              setOtpNetwork(next.provider)
              setOtpReference(next.reference)
            } else announce(next)
            onChanged?.()
          }}
        />
      )}
    </div>
  )
}

function RetryMomoDialog({
  order,
  attempt,
  onClose,
  onStarted,
}: {
  order: { id: string; ticketNumber: string; total: number }
  attempt: MomoRetryAttempt
  onClose: () => void
  onStarted: (attempt: AttemptResult) => void
}) {
  const [provider, setProvider] = useState<Provider>(attempt.provider)
  const atPaused = useAtPaused()
  const [useNewNumber, setUseNewNumber] = useState(
    !attempt.canRetryWithSavedNumber
  )
  const [phone, setPhone] = useState("")
  const [error, setError] = useState<string | null>(null)
  const request = useRef<{ signature: string; key: string } | null>(null)
  const submitting = useRef(false)
  const [retry, { loading }] = useMutation<{
    retryMomoPayment: AttemptResult
  }>(RETRY_MOMO)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    if (useNewNumber && !phone) {
      setError("Enter the customer’s MoMo number.")
      return
    }
    if (provider === "AIRTELTIGO" && atPaused) {
      setError(AT_PAUSED_MESSAGE)
      return
    }
    const input = {
      orderId: order.id,
      provider,
      phone: useNewNumber ? phone : null,
    }
    // Reuse the key for an identical resubmit so a flaky network can't double charge.
    const signature = JSON.stringify(input)
    if (request.current?.signature !== signature)
      request.current = { signature, key: crypto.randomUUID() }
    submitting.current = true
    setError(null)
    try {
      const result = await retry({
        variables: { input: { ...input, idempotencyKey: request.current.key } },
      })
      const next = result.data?.retryMomoPayment
      if (!next) throw new Error("No payment status was returned.")
      track("momo_retry_started", {
        order_id: order.id,
        changed_number: useNewNumber,
        changed_network: provider !== attempt.provider,
      })
      onStarted(next)
    } catch (caught) {
      setError(mutationMessage(caught, "Couldn’t start the MoMo payment."))
    } finally {
      submitting.current = false
    }
  }

  return (
    <PricingDialog
      open
      onOpenChange={(open) => {
        if (!open && !loading) onClose()
      }}
      title={`Charge order ${order.ticketNumber} again`}
      description={`Sends a new MoMo prompt for ${formatMoney(order.total)}. The earlier attempt is not charged.`}
    >
      <form onSubmit={(event) => void submit(event)} className="space-y-5">
        <fieldset disabled={loading} className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Network</legend>
          <div className="grid grid-cols-3 gap-2">
            {networks.map((entry) => (
              <Button
                key={entry.id}
                type="button"
                size="lg"
                variant={provider === entry.id ? "default" : "outline"}
                aria-pressed={provider === entry.id}
                disabled={entry.id === "AIRTELTIGO" && atPaused}
                onClick={() => setProvider(entry.id)}
              >
                {entry.label}
              </Button>
            ))}
          </div>
          <AtPausedNote />
        </fieldset>
        {useNewNumber ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">MoMo number</p>
            <MomoPhoneInput value={phone} onChange={setPhone} />
            {attempt.canRetryWithSavedNumber && (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() => {
                  setUseNewNumber(false)
                  setPhone("")
                }}
              >
                Use •••• {attempt.phoneLast4} instead
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2">
            <p className="text-sm">
              Number ending{" "}
              <span className="font-medium tabular-nums">
                {attempt.phoneLast4}
              </span>
            </p>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              onClick={() => setUseNewNumber(true)}
            >
              Use a different number
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" disabled={loading}>
            {loading ? "Sending…" : "Send MoMo prompt"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={loading}
            onClick={onClose}
          >
            Cancel
          </Button>
        </div>
      </form>
    </PricingDialog>
  )
}
