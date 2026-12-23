import { useEffect, useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { track } from "@/lib/analytics"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"

export const SUBMIT_MOMO_OTP = gql`
  mutation SubmitMomoOtp($reference: String!, $otp: String!) {
    submitMomoOtp(reference: $reference, otp: $otp) {
      id
      reference
      status
      providerStatus
      displayText
      failureReason
      receiptDeliveryStatus
    }
  }
`

export interface MomoOtpAttempt {
  reference: string
  status: string
  providerStatus: string | null
  displayText: string | null
  failureReason: string | null
  receiptDeliveryStatus?: string
}

/** Paystack pauses first-time numbers until the texted code is submitted. */
export function needsMomoOtp(
  attempt:
    { status?: string; providerStatus?: string | null } | null | undefined
) {
  return attempt?.status === "PENDING" && attempt.providerStatus === "send_otp"
}

export function MomoOtpDialog({
  reference,
  network,
  title = "Enter the customer’s one-time code",
  description,
  onClose,
  onDone,
}: {
  reference: string
  /** AT customers often never get the code, so staff are told what to do. */
  network?: "MTN" | "VODAFONE" | "AIRTELTIGO"
  title?: string
  description?: string | null
  onClose: () => void
  onDone?: (attempt: MomoOtpAttempt) => void
}) {
  const { t } = useLanguage()
  const [otp, setOtp] = useState("")
  const [error, setError] = useState<string | null>(null)
  const submitting = useRef(false)
  const [submit, { loading }] = useMutation<{ submitMomoOtp: MomoOtpAttempt }>(
    SUBMIT_MOMO_OTP
  )
  const code = otp.replace(/\D/g, "")

  useEffect(() => {
    track("momo_otp_prompted", {})
  }, [reference])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting.current || code.length < 4) return
    submitting.current = true
    setError(null)
    try {
      const result = await submit({ variables: { reference, otp: code } })
      const attempt = result.data?.submitMomoOtp
      if (!attempt) throw new Error("No payment status was returned.")
      track("momo_otp_submitted", {
        accepted: !needsMomoOtp(attempt),
        outcome: attempt.status,
      })
      if (needsMomoOtp(attempt)) {
        setOtp("")
        setError(
          attempt.displayText ||
            "That code wasn’t accepted. Ask the customer for the latest code."
        )
        return
      }
      if (attempt.status === "FAILED") {
        toast({
          title: "MoMo payment failed",
          description:
            attempt.failureReason ||
            attempt.displayText ||
            "The provider did not complete the charge.",
          status: "error",
        })
      } else if (attempt.status === "SUCCESS") {
        toast({
          title: "MoMo payment received",
          description:
            attempt.receiptDeliveryStatus === "FAILED"
              ? "Payment saved. Receipt delivery needs a retry; view the digital receipt from order history."
              : "Payment saved.",
          status: "success",
        })
      } else {
        toast({
          title: "Code accepted",
          description:
            attempt.displayText ||
            "The customer should now get a prompt to enter their MoMo PIN.",
          status: "success",
        })
      }
      onDone?.(attempt)
      onClose()
    } catch (caught) {
      setError(mutationMessage(caught, "Couldn’t submit the one-time code."))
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
      title={title}
      description={
        description ||
        "Paystack texted a one-time code to the customer’s MoMo number. Enter it to send the PIN prompt to their phone."
      }
    >
      <form onSubmit={(event) => void onSubmit(event)} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="momo-otp">One-time code</Label>
          <Input
            id="momo-otp"
            value={otp}
            onChange={(event) =>
              setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))
            }
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            disabled={loading}
            aria-invalid={Boolean(error)}
            className="text-center text-lg tracking-[0.3em] tabular-nums"
          />
        </div>
        {network === "AIRTELTIGO" && (
          <p className="text-sm">
            {t(
              "AT codes don’t always arrive. If this one doesn’t, choose Later, then use MTN, Telecel or cash."
            )}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" disabled={loading || code.length < 4}>
            {loading ? "Sending…" : "Send code"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={loading}
            onClick={onClose}
          >
            Later
          </Button>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          Choosing Later keeps the payment pending. You can enter the code from
          the shift’s payments list.
        </p>
      </form>
    </PricingDialog>
  )
}
