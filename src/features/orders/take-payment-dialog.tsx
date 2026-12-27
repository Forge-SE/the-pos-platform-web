import { useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { QrCodeIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toaster"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
} from "@/features/menu/model"
import {
  AT_PAUSED_MESSAGE,
  AtPausedNote,
  useAtPaused,
} from "@/features/orders/at-momo"
import { MomoOtpDialog, needsMomoOtp } from "@/features/orders/momo-otp-dialog"
import { MomoPhoneInput } from "@/features/orders/momo-phone-input"
import {
  ManualMomoFields,
  canRecordManualMomo,
  useManualMomo,
} from "@/features/orders/manual-momo"
import { ReceiptDialog } from "@/features/orders/receipt-dialog"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"
import { uiAction } from "@/lib/analytics/ui-actions"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { usePlanAccess } from "@/lib/plan-access"
import { useRetryKey } from "@/lib/retry-key"

const RECORD_PAYMENT = gql`
  mutation RecordQueuePayment($input: RecordPaymentInput!) {
    recordPayment(input: $input) {
      id
      changeDue
      receiptDeliveryStatus
    }
  }
`

const LEFT_TO_PAY = gql`
  query OrderLeftToPay($id: ID!) {
    order(id: $id) {
      id
      remaining
    }
  }
`

const INITIATE_MOMO = gql`
  mutation InitiateQueueMomo($input: InitiateMomoPaymentInput!) {
    initiateMomoPayment(input: $input) {
      id
      reference
      status
      providerStatus
      displayText
      failureReason
    }
  }
`

type Method = "CASH" | "TRANSFER" | "MOMO" | "MOMO_MANUAL"
type Network = "MTN" | "VODAFONE" | "AIRTELTIGO"

const methods: { id: Method; label: string }[] = [
  { id: "CASH", label: "Cash" },
  { id: "TRANSFER", label: "Transfer" },
  { id: "MOMO", label: "MoMo" },
  { id: "MOMO_MANUAL", label: "MoMo to our number" },
]
const networks: { id: Network; label: string }[] = [
  { id: "MTN", label: "MTN" },
  { id: "VODAFONE", label: "Telecel" },
  { id: "AIRTELTIGO", label: "AT" },
]

interface MomoResult {
  reference: string
  status: string
  providerStatus: string | null
  displayText: string | null
  failureReason: string | null
}

/**
 * Takes payment for an order that is already in the queue. Asks what is left
 * first: a guest may have paid part of it from their phone.
 */
export function TakeOrderPayment({
  order,
  onClose,
  onPaid,
}: {
  order: { id: string; ticketNumber: string }
  onClose: () => void
  onPaid: () => void
}) {
  const { t } = useLanguage()
  const { data, error, refetch } = useQuery<{
    order: { id: string; remaining: number } | null
  }>(LEFT_TO_PAY, {
    variables: { id: order.id },
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
  })
  const [billOpen, setBillOpen] = useState(false)
  const remaining = data?.order?.remaining
  if (billOpen)
    return (
      <ReceiptDialog
        orderId={order.id}
        open
        onOpenChange={(open) => {
          if (open) return
          setBillOpen(false)
          // They may have paid while the code was on screen.
          void refetch().catch(() => undefined)
        }}
      />
    )
  if (remaining)
    return (
      <TakePaymentDialog
        key={remaining}
        order={{ ...order, total: remaining }}
        onShowBill={() => setBillOpen(true)}
        onClose={onClose}
        onPaid={onPaid}
      />
    )
  return (
    <PricingDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${t("Take payment")} · ${order.ticketNumber}`}
      description={t(
        error
          ? "Could not load what is left to pay."
          : remaining === 0
            ? "This order is already paid."
            : "Loading…"
      )}
    >
      {error && (
        <Button
          type="button"
          className="h-11 w-full"
          onClick={() => void refetch().catch(() => undefined)}
        >
          {t("Try again")}
        </Button>
      )}
    </PricingDialog>
  )
}

/** `total` is what is left to pay. */
export function TakePaymentDialog({
  order,
  onClose,
  onPaid,
  onShowBill,
}: {
  order: { id: string; ticketNumber: string; total: number }
  onClose: () => void
  onPaid: () => void
  onShowBill?: () => void
}) {
  const { t } = useLanguage()
  const { has } = usePlanAccess()
  const atPaused = useAtPaused()
  const [method, setMethod] = useState<Method>("CASH")
  const [tender, setTender] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [network, setNetwork] = useState<Network>("MTN")
  const [phone, setPhone] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [otpReference, setOtpReference] = useState<string | null>(null)
  const submitting = useRef(false)
  const key = useRetryKey()
  const [record, { loading: recording }] = useMutation<{
    recordPayment: { changeDue: number | null; receiptDeliveryStatus: string }
  }>(RECORD_PAYMENT)
  const [charge, { loading: charging }] = useMutation<{
    initiateMomoPayment: MomoResult
  }>(INITIATE_MOMO)
  const manual = useManualMomo()
  const loading = recording || charging || manual.loading
  const offered = methods.filter(
    ({ id }) =>
      (id !== "MOMO" || has("TILL_MOMO")) &&
      (id !== "MOMO_MANUAL" || canRecordManualMomo(getAccessTokenProfile()))
  )

  const received = tender.trim() ? cedisToPesewas(tender) : order.total
  const change = received === null ? 0 : received - order.total

  async function payByMomo() {
    if (!phone) {
      setError("Enter the customer’s MoMo number.")
      return
    }
    if (network === "AIRTELTIGO" && atPaused) {
      setError(t(AT_PAUSED_MESSAGE))
      return
    }
    const input = {
      orderId: order.id,
      phone,
      provider: network,
      amount: order.total,
      receiptChannel: "SMS",
    }
    const result = await charge({
      variables: { input: { ...input, idempotencyKey: key.keyFor(input) } },
    })
    const attempt = result.data?.initiateMomoPayment
    if (!attempt) throw new Error("No payment status was returned.")
    if (needsMomoOtp(attempt)) {
      setOtpReference(attempt.reference)
      return
    }
    const failed = attempt.status === "FAILED"
    toast({
      title: failed ? "MoMo payment failed" : "MoMo prompt sent",
      description:
        (failed && attempt.failureReason) ||
        attempt.displayText ||
        "Ask the customer to approve the prompt on their phone.",
      status: failed ? "error" : "information",
    })
    onPaid()
    onClose()
  }

  async function payManually() {
    const problem = manual.problem()
    if (problem) {
      setError(t(problem))
      return
    }
    await manual.record(order.id, order.total)
    toast({
      title: `Order ${order.ticketNumber}: ${t("Paid (manual)")}`,
      description: `Total ${formatMoney(order.total)}.`,
      status: "success",
    })
    onPaid()
    onClose()
  }

  async function payNow() {
    if (method === "CASH" && (received === null || received < order.total)) {
      setError(`Enter at least ${formatMoney(order.total)}.`)
      return
    }
    const input = {
      orderId: order.id,
      method,
      amount: method === "CASH" ? received : order.total,
      receiptChannel: "PRINT",
    }
    const { data } = await record({
      variables: { input: { ...input, idempotencyKey: key.keyFor(input) } },
    })
    // The API's figure, in case a guest paid part of it a moment ago.
    const toGive = data?.recordPayment.changeDue ?? change
    toast({
      title: `Order ${order.ticketNumber} is paid`,
      description:
        method === "CASH" && toGive > 0
          ? `Change due ${formatMoney(toGive)}.`
          : `Total ${formatMoney(order.total)}.`,
      status: "success",
    })
    onPaid()
    onClose()
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setError(null)
    try {
      await (method === "MOMO"
        ? payByMomo()
        : method === "MOMO_MANUAL"
          ? payManually()
          : payNow())
    } catch (caught) {
      setError(mutationMessage(caught, "The payment could not be saved."))
    } finally {
      submitting.current = false
    }
  }

  if (otpReference)
    return (
      <MomoOtpDialog
        key={otpReference}
        reference={otpReference}
        network={network}
        title={`Order ${order.ticketNumber}: enter the one-time code`}
        onClose={() => {
          onPaid()
          onClose()
        }}
      />
    )

  return (
    <PricingDialog
      open
      onOpenChange={(open) => {
        if (!open && !loading) onClose()
      }}
      title={`${t("Take payment")} · ${order.ticketNumber}`}
      description={`${t("Left to pay")}: ${formatMoney(order.total)}`}
    >
      <form onSubmit={(event) => void submit(event)} className="space-y-5">
        <div
          role="group"
          aria-label={t("Payment method")}
          className={
            offered.length > 3
              ? "grid grid-cols-2 gap-2"
              : "grid auto-cols-fr grid-flow-col gap-2"
          }
        >
          {offered.map(({ id, label }) => (
            <Button
              key={id}
              type="button"
              className="h-11"
              variant={method === id ? "default" : "outline"}
              aria-pressed={method === id}
              disabled={loading}
              onClick={() => {
                setMethod(id)
                setConfirmed(false)
                manual.setConfirmed(false)
                setError(null)
              }}
              {...uiAction("payment_method_selected", { payment_method: id })}
            >
              {t(label)}
            </Button>
          ))}
        </div>
        {method === "CASH" && (
          <div className="space-y-2">
            <Label htmlFor="queue-cash-received">Cash received (GHS)</Label>
            <Input
              id="queue-cash-received"
              inputMode="decimal"
              className="h-11"
              value={tender}
              placeholder={(order.total / 100).toFixed(2)}
              disabled={loading}
              onChange={(event) => setTender(event.target.value)}
            />
            <p className="text-sm text-muted-foreground tabular-nums">
              {change > 0
                ? `Change due ${formatMoney(change)}`
                : "Leave empty if they paid the exact amount."}
            </p>
          </div>
        )}
        {method === "TRANSFER" && (
          <Label
            htmlFor="queue-transfer-received"
            className="flex min-h-11 items-center gap-3 leading-6"
          >
            <Checkbox
              id="queue-transfer-received"
              checked={confirmed}
              disabled={loading}
              onCheckedChange={setConfirmed}
            />
            {formatMoney(order.total)} has arrived in the account.
          </Label>
        )}
        {method === "MOMO" && (
          <div className="space-y-3">
            <div
              role="group"
              aria-label={t("Network")}
              className="grid grid-cols-3 gap-2"
            >
              {networks.map((entry) => (
                <Button
                  key={entry.id}
                  type="button"
                  className="h-11"
                  variant={network === entry.id ? "default" : "outline"}
                  aria-pressed={network === entry.id}
                  disabled={loading || (entry.id === "AIRTELTIGO" && atPaused)}
                  onClick={() => setNetwork(entry.id)}
                >
                  {entry.label}
                </Button>
              ))}
            </div>
            <AtPausedNote />
            <MomoPhoneInput value={phone} onChange={setPhone} />
          </div>
        )}
        {method === "MOMO_MANUAL" && (
          <ManualMomoFields
            manual={manual}
            amount={order.total}
            disabled={loading}
          />
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button
          type="submit"
          className="h-11 w-full"
          disabled={
            loading ||
            (method === "TRANSFER" && !confirmed) ||
            (method === "MOMO_MANUAL" && !manual.confirmed)
          }
        >
          {loading
            ? "Saving…"
            : method === "MOMO"
              ? "Send MoMo prompt"
              : `${t("Take payment")} · ${formatMoney(order.total)}`}
        </Button>
        {onShowBill && (
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full"
            disabled={loading}
            onClick={onShowBill}
            {...uiAction("bill_opened")}
          >
            <QrCodeIcon aria-hidden="true" data-icon="inline-start" />
            {t("Show or print the bill")}
          </Button>
        )}
      </form>
    </PricingDialog>
  )
}
