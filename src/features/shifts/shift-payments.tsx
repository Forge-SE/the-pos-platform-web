import { useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { WalletIcon } from "@phosphor-icons/react"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { EmptyState, ErrorState } from "@/components/content-state"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toaster"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"
import { MANUAL_MOMO_LABEL } from "@/features/orders/payment-state-model"
import {
  ManualMomoFields,
  canRecordManualMomo,
  useManualMomo,
} from "@/features/orders/manual-momo"
import { ReceiptDialog } from "@/features/orders/receipt-dialog"
import { MomoOtpDialog, needsMomoOtp } from "@/features/orders/momo-otp-dialog"
import { StaffTotals } from "./staff-totals"
import type { StaffTotal } from "./staff-totals"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { useUrlState } from "@/lib/url-state"

export const SHIFT_CLOSURE_CHECK = gql`
  query ShiftClosureCheck($shiftId: ID!) {
    shiftClosureCheck(shiftId: $shiftId) {
      shiftId
      stockCountRequired
      activeOrderCount
      unpaidOrders {
        id
        ticketNumber
        total
        status
        createdAt
        diningType
        momoAttempt {
          id
          reference
          status
          amount
          providerStatus
          displayText
          failureReason
        }
      }
      electronicPayments {
        label
        count
        amount
        refundedAmount
      }
      electronicByStaff {
        staffId
        name
        label
        count
        amount
      }
      offlineVariances {
        id
        ticketNumber
        total
        offlineTotal
        offlineVariance
      }
      offlineVarianceTotal
    }
  }
`

const RECORD_RECEIVED = gql`
  mutation RecordReceivedShiftPayment($input: RecordReceivedPaymentInput!) {
    recordReceivedPayment(input: $input) {
      id
      orderId
      receiptDeliveryStatus
    }
  }
`
const VERIFY_MOMO = gql`
  mutation VerifyShiftMomoPayment($reference: String!) {
    verifyMomoPayment(reference: $reference) {
      id
      status
      displayText
      failureReason
      receiptDeliveryStatus
    }
  }
`

export interface UnpaidShiftOrder {
  id: string
  ticketNumber: string
  total: number
  status: string
  createdAt: string
  diningType: string
  momoAttempt: {
    id: string
    reference: string
    status: "PENDING" | "SUCCESS" | "FAILED"
    amount: number
    providerStatus: string | null
    displayText: string | null
    failureReason: string | null
  } | null
}
export interface OfflineVariance {
  id: string
  ticketNumber: string
  total: number
  offlineTotal: number | null
  offlineVariance: number
}

export interface ElectronicPayment {
  label: string
  count: number
  amount: number
  refundedAmount: number
}

export interface ClosureCheck {
  shiftId: string
  /** The restaurant counts stock every shift: closing needs a full count. */
  stockCountRequired?: boolean
  activeOrderCount: number
  unpaidOrders: UnpaidShiftOrder[]
  electronicPayments?: ElectronicPayment[]
  electronicByStaff?: StaffTotal[]
  offlineVariances?: OfflineVariance[]
  offlineVarianceTotal?: number
}

function signedMoney(amount: number) {
  return `${amount > 0 ? "+" : amount < 0 ? "−" : ""}${formatMoney(Math.abs(amount))}`
}

/**
 * Offline cash sales the till priced differently from the server. The cash
 * is already counted as charged, so these explain the takings; they are not
 * something to collect.
 */
export function OfflineVariances({ check }: { check: ClosureCheck }) {
  const rows = check.offlineVariances ?? []
  if (rows.length === 0) return null
  const total = check.offlineVarianceTotal ?? 0
  return (
    <section
      aria-label="Offline price differences"
      className="mb-4 rounded-lg border bg-secondary/40 p-3.5 text-sm"
    >
      <p className="font-medium">
        Offline price differences:{" "}
        <span className="tabular-nums">{signedMoney(total)}</span>
      </p>
      <p className="mt-1 text-muted-foreground">
        These cash sales were made offline at the till’s saved prices. The
        drawer is expected to hold what was charged.
      </p>
      <ul className="mt-2 flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.id} className="flex justify-between gap-4 tabular-nums">
            <span>Ticket {row.ticketNumber}</span>
            <span>
              charged{" "}
              {formatMoney(row.offlineTotal ?? row.total + row.offlineVariance)}
              , price {formatMoney(row.total)} (
              {signedMoney(row.offlineVariance)})
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

const electronicLabels: Record<string, string> = {
  MOMO: "MoMo",
  MOMO_MANUAL: MANUAL_MOMO_LABEL,
  TRANSFER: "Bank transfer",
  PLATFORM: "Delivery app",
  CARD: "Card",
}

/** What the shift took outside the drawer. Cash is left out: it is counted blind. */
export function ElectronicPayments({ check }: { check: ClosureCheck }) {
  const payments = check.electronicPayments ?? []
  // Billed by the hotel later, so there is no message or drawer to check it against.
  const rows = payments.filter((row) => row.label !== "ROOM")
  const room = payments.find((row) => row.label === "ROOM")
  return (
    <>
      {rows.length > 0 && <PhoneAndBank check={check} rows={rows} />}
      {room && <ChargedToRooms total={room} />}
    </>
  )
}

function ChargedToRooms({ total }: { total: ElectronicPayment }) {
  const { t } = useLanguage()
  return (
    <section
      aria-label={t("Charged to rooms")}
      className="mb-4 rounded-lg border bg-secondary/40 p-3.5 text-sm"
    >
      <p className="flex justify-between gap-4 font-medium tabular-nums">
        <span>
          {t("Charged to rooms")} ({total.count})
        </span>
        <span>{formatMoney(total.amount - total.refundedAmount)}</span>
      </p>
      <p className="mt-1 text-muted-foreground">
        {t("Not received yet. The hotel bills these to the guests.")}
      </p>
    </section>
  )
}

function PhoneAndBank({
  check,
  rows,
}: {
  check: ClosureCheck
  rows: ElectronicPayment[]
}) {
  const { t } = useLanguage()
  return (
    <section
      aria-label={t("Not in the drawer")}
      className="mb-4 rounded-lg border bg-secondary/40 p-3.5 text-sm"
    >
      <p className="font-medium">{t("Not in the drawer")}</p>
      <p className="mt-1 text-muted-foreground">
        {t(
          "Check these against your MoMo and bank messages. Don’t count them as cash."
        )}
      </p>
      <dl className="mt-2 flex flex-col gap-1">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex justify-between gap-4 tabular-nums"
          >
            <dt>
              {t(electronicLabels[row.label] ?? row.label)} ({row.count})
            </dt>
            <dd className="text-right font-medium">
              {formatMoney(row.amount)}
              {row.refundedAmount > 0 && (
                <span className="block text-xs font-normal text-muted-foreground">
                  −{formatMoney(row.refundedAmount)} {t("refunded")}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <StaffTotals
        rows={(check.electronicByStaff ?? []).filter(
          (row) => row.label !== "ROOM"
        )}
        labels={electronicLabels}
        compact
      />
    </section>
  )
}

export function ShiftPayments({
  check,
  loading,
  error,
  canRecord,
  onRefresh,
}: {
  check?: ClosureCheck
  loading: boolean
  error: boolean
  canRecord: boolean
  onRefresh: () => Promise<unknown>
}) {
  const [selectedId, setSelectedId] = useUrlState("reconcileOrder")
  const [receiptId, setReceiptId] = useUrlState("shiftReceipt")
  const { t } = useLanguage()
  const canManual = canRecord && canRecordManualMomo(getAccessTokenProfile())
  const [checkingId, setCheckingId] = useState<string | null>(null)
  const [otpOrder, setOtpOrder] = useState<UnpaidShiftOrder | null>(null)
  const checking = useRef(false)
  const [verify] = useMutation<{
    verifyMomoPayment: {
      status: string
      displayText: string | null
      failureReason: string | null
      receiptDeliveryStatus: string
    }
  }>(VERIFY_MOMO)
  const selected = check?.unpaidOrders.find((order) => order.id === selectedId)
  const selectedMethods = selected ? receivedMethods(selected, canManual) : []

  async function refresh() {
    try {
      await onRefresh()
    } catch {
      toast({
        title: "Couldn’t refresh payment status",
        description: "Try again before closing the shift.",
        status: "error",
      })
    }
  }
  async function verifyPayment(order: UnpaidShiftOrder) {
    if (!order.momoAttempt || checking.current) return
    checking.current = true
    setCheckingId(order.id)
    try {
      const result = await verify({
        variables: { reference: order.momoAttempt.reference },
      })
      const attempt = result.data?.verifyMomoPayment
      if (!attempt) throw new Error("No payment status was returned.")
      const paid = attempt.status === "SUCCESS"
      toast({
        title: paid ? "MoMo payment verified" : "MoMo payment not confirmed",
        description: paid
          ? attempt.receiptDeliveryStatus === "FAILED"
            ? "Payment saved. Receipt delivery needs a retry."
            : "Payment saved. The customer was not charged again."
          : attempt.failureReason ||
            attempt.displayText ||
            "No payment has been recorded. Check again after the provider confirms it.",
        status: paid ? "success" : "error",
      })
      if (paid && attempt.receiptDeliveryStatus === "FAILED")
        setReceiptId(order.id)
    } catch (caught) {
      toast({
        title: "Couldn’t verify MoMo payment",
        description: mutationMessage(
          caught,
          "Try checking the existing payment again."
        ),
        status: "error",
      })
    } finally {
      await refresh()
      checking.current = false
      setCheckingId(null)
    }
  }

  return (
    <section
      className="content-region rounded-xl border border-border/70 bg-card p-5"
      aria-labelledby="shift-payments-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="shift-payments-title"
            className="text-lg font-semibold tracking-[-0.025em]"
          >
            Payments needing attention
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Resolve completed orders before closing. Receipt failures do not
            block closing.
          </p>
        </div>
        <Button
          variant="outline"
          size="lg"
          disabled={loading || Boolean(checkingId)}
          onClick={() => void refresh()}
        >
          {loading ? "Checking…" : "Refresh payments"}
        </Button>
      </div>
      <div className="content-region mt-4">
        {error ? (
          <ErrorState
            title="Couldn’t check shift payments."
            onRetry={onRefresh}
          />
        ) : !check ? (
          <LoadingState label="shift payments" />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground" role="status">
              <span className="font-medium text-foreground tabular-nums">
                {check.unpaidOrders.length}
              </span>{" "}
              completed{" "}
              {check.unpaidOrders.length === 1 ? "order needs" : "orders need"}{" "}
              payment recorded.
              {check.activeOrderCount > 0 &&
                ` ${check.activeOrderCount} active ${check.activeOrderCount === 1 ? "order must" : "orders must"} also be completed or voided.`}
            </p>
            <ElectronicPayments check={check} />
            <OfflineVariances check={check} />
            {check.unpaidOrders.length === 0 ? (
              <EmptyState
                icon={<WalletIcon className="size-7" />}
                title="Completed-order payments are up to date"
                description={
                  check.activeOrderCount
                    ? "Finish or void the remaining active orders, then count the cash drawer."
                    : "Count the cash drawer to close the shift."
                }
                action={
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() =>
                      document.getElementById("counted-cash")?.focus()
                    }
                  >
                    Count cash
                  </Button>
                }
              />
            ) : (
              <div className="max-h-[32rem] [scrollbar-width:thin] overflow-y-auto">
                <ul className="divide-y divide-border/60">
                  {check.unpaidOrders.map((order) => (
                    <li
                      key={order.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">
                          Order {order.ticketNumber}{" "}
                          <span className="ml-2 tabular-nums">
                            {formatMoney(order.total)}
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {new Date(order.createdAt).toLocaleString("en-GH")} ·{" "}
                          {order.diningType.toLowerCase().replaceAll("_", " ")}
                        </p>
                        <Badge variant="secondary" className="mt-2">
                          {order.momoAttempt
                            ? `MoMo ${order.momoAttempt.status === "SUCCESS" ? "needs sync" : order.momoAttempt.status.toLowerCase()}`
                            : "No payment recorded"}
                        </Badge>
                      </div>
                      {canRecord ? (
                        order.momoAttempt && needsMomoOtp(order.momoAttempt) ? (
                          <Button
                            variant="outline"
                            size="lg"
                            disabled={Boolean(checkingId) || loading}
                            onClick={() => setOtpOrder(order)}
                          >
                            Enter one-time code
                          </Button>
                        ) : order.momoAttempt ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="outline"
                              size="lg"
                              disabled={Boolean(checkingId) || loading}
                              onClick={() => void verifyPayment(order)}
                            >
                              {checkingId === order.id
                                ? "Checking…"
                                : "Check MoMo payment"}
                            </Button>
                            {receivedMethods(order, canManual).length > 0 && (
                              <Button
                                variant="outline"
                                size="lg"
                                disabled={Boolean(checkingId) || loading}
                                onClick={() => setSelectedId(order.id)}
                              >
                                {t("MoMo to our number")}
                              </Button>
                            )}
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="lg"
                            disabled={Boolean(checkingId) || loading}
                            onClick={() => setSelectedId(order.id)}
                          >
                            Record received payment
                          </Button>
                        )
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Ask a cashier with payment access to resolve this
                          order.
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
      {selected && canRecord && selectedMethods.length > 0 && (
        <ReceivedPaymentDialog
          key={selected.id}
          order={selected}
          methods={selectedMethods}
          onClose={() => setSelectedId(null)}
          onSaved={async (receiptFailed) => {
            setSelectedId(null)
            if (receiptFailed) setReceiptId(selected.id)
            await refresh()
          }}
          onRefresh={refresh}
        />
      )}
      {otpOrder?.momoAttempt && canRecord && (
        <MomoOtpDialog
          key={otpOrder.momoAttempt.reference}
          reference={otpOrder.momoAttempt.reference}
          title={`Order ${otpOrder.ticketNumber}: enter the one-time code`}
          onClose={() => {
            setOtpOrder(null)
            void refresh()
          }}
        />
      )}
      <ReceiptDialog
        orderId={receiptId}
        open={Boolean(receiptId)}
        onOpenChange={(open) => {
          if (!open) setReceiptId(null)
        }}
      />
    </section>
  )
}

type ReceivedMethod = "CASH" | "TRANSFER" | "MOMO_MANUAL"

const receivedLabels: Record<ReceivedMethod, string> = {
  CASH: "Cash",
  TRANSFER: "Bank transfer",
  MOMO_MANUAL: "MoMo to our number",
}

/**
 * After a prompt failed, a guest may have sent the money straight to the
 * restaurant instead. Until then the prompt has to be checked first.
 */
function receivedMethods(
  order: UnpaidShiftOrder,
  canManual: boolean
): ReceivedMethod[] {
  if (!order.momoAttempt)
    return canManual
      ? ["CASH", "TRANSFER", "MOMO_MANUAL"]
      : ["CASH", "TRANSFER"]
  return canManual && order.momoAttempt.status === "FAILED"
    ? ["MOMO_MANUAL"]
    : []
}

function ReceivedPaymentDialog({
  order,
  methods,
  onClose,
  onSaved,
  onRefresh,
}: {
  order: UnpaidShiftOrder
  methods: ReceivedMethod[]
  onClose: () => void
  onSaved: (receiptFailed: boolean) => Promise<void>
  onRefresh: () => Promise<void>
}) {
  const [method, setMethod] = useState<ReceivedMethod>(methods[0])
  const [reference, setReference] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const request = useRef<{ signature: string; key: string } | null>(null)
  const submitting = useRef(false)
  const [record, { loading: recording }] = useMutation<{
    recordReceivedPayment: { receiptDeliveryStatus: string }
  }>(RECORD_RECEIVED)
  const { t } = useLanguage()
  const manual = useManualMomo()
  const byHand = method === "MOMO_MANUAL"
  const loading = recording || manual.loading
  const ready = byHand ? manual.confirmed : confirmed
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting.current || !ready) return
    const problem = byHand ? manual.problem() : null
    if (problem) {
      setError(t(problem))
      return
    }
    if (method === "TRANSFER" && !reference.trim()) {
      setError("Enter the bank transfer reference.")
      return
    }
    const signature = JSON.stringify({
      orderId: order.id,
      method,
      reference: reference.trim() || null,
    })
    if (request.current?.signature !== signature)
      request.current = { signature, key: crypto.randomUUID() }
    submitting.current = true
    setError(null)
    try {
      const payment = byHand
        ? await manual.record(order.id, order.total)
        : (
            await record({
              variables: {
                input: {
                  idempotencyKey: request.current.key,
                  orderId: order.id,
                  method,
                  reference: reference.trim() || null,
                  confirmed: true,
                },
              },
            })
          ).data?.recordReceivedPayment
      if (!payment)
        throw new Error(
          "The payment could not be confirmed. Refresh its status before retrying."
        )
      const receiptFailed = payment.receiptDeliveryStatus === "FAILED"
      toast({
        title: "Received payment recorded",
        description: receiptFailed
          ? "Payment saved. Receipt delivery needs a retry."
          : "The order is paid. No new charge was made.",
        status: "success",
      })
      await onSaved(receiptFailed)
    } catch (caught) {
      setError(mutationMessage(caught, "Couldn’t record this payment."))
      await onRefresh()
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
      title="Record received payment"
      description={`Order ${order.ticketNumber} · ${formatMoney(order.total)}. This records money already received; it does not charge the customer.`}
    >
      <form onSubmit={(event) => void submit(event)} className="space-y-5">
        <fieldset disabled={loading} className="space-y-2">
          <legend className="mb-2 text-sm font-medium">
            Received payment method
          </legend>
          <div className="flex flex-wrap gap-2">
            {methods.map((value) => (
              <Button
                key={value}
                type="button"
                size="lg"
                variant={method === value ? "default" : "outline"}
                aria-pressed={method === value}
                onClick={() => {
                  setMethod(value)
                  setConfirmed(false)
                  manual.setConfirmed(false)
                  setError(null)
                }}
              >
                {t(receivedLabels[value])}
              </Button>
            ))}
          </div>
        </fieldset>
        {method === "TRANSFER" && (
          <div className="space-y-2">
            <Label htmlFor="received-payment-reference">
              Bank transfer reference
            </Label>
            <Input
              id="received-payment-reference"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              disabled={loading}
              required
              maxLength={160}
            />
          </div>
        )}
        {byHand && (
          <ManualMomoFields
            manual={manual}
            amount={order.total}
            disabled={loading}
          />
        )}
        {!byHand && (
          <Label
            htmlFor="received-payment-confirmed"
            className="flex min-h-11 items-center gap-3 leading-6"
          >
            <Checkbox
              id="received-payment-confirmed"
              checked={confirmed}
              onCheckedChange={setConfirmed}
              disabled={loading}
            />
            I confirm {formatMoney(order.total)} was already received by{" "}
            {method === "CASH" ? "cash" : "bank transfer"}.
          </Label>
        )}
        <p className="text-xs leading-5 text-muted-foreground">
          {byHand
            ? "Only record money you can see on the restaurant’s number."
            : "Do not use this for MoMo payments or money that has not been received."}{" "}
          The confirmation is saved in the audit trail.
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            size="lg"
            disabled={
              loading || !ready || (method === "TRANSFER" && !reference.trim())
            }
          >
            {loading ? "Recording…" : "Confirm received payment"}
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
