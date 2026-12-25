import { gql } from "@apollo/client"
import { useMutation, useSubscription } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { toast } from "@/components/ui/toaster"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import {
  canCheckPayment,
  isPaid,
  paymentLabels,
  paymentTones,
  showsPayment,
} from "./payment-state-model"
import type {
  ManualMomo,
  MomoProof,
  PaymentState,
  PaymentStatus,
} from "./payment-state-model"

export const PAYMENT_STATE_FIELDS = gql`
  fragment OrderPaymentStateFields on Order {
    channel
    paymentStatus
    momoPayment {
      network
      transactionId
      reference
      amount
      paidAt
      payerPhone
    }
    manualMomoPayment {
      network
      transactionIdSuffix
      amount
      recordedAt
      recordedBy
    }
  }
`

const PAYMENT_CHANGED = gql`
  subscription OrderPaymentStateChanged {
    orderPaymentChanged {
      id
      ...OrderPaymentStateFields
    }
  }
  ${PAYMENT_STATE_FIELDS}
`

const CHECK_PAYMENT = gql`
  mutation CheckOrderPayment($orderId: ID!) {
    checkOrderPayment(orderId: $orderId) {
      id
      ...OrderPaymentStateFields
    }
  }
  ${PAYMENT_STATE_FIELDS}
`

/**
 * Keeps payment badges current. Apollo stores each update against its order,
 * so every list showing that order redraws by itself.
 */
export function useLivePayments(onChanged?: () => void) {
  useSubscription(PAYMENT_CHANGED, { onData: () => onChanged?.() })
}

export function PaymentBadge({
  order,
}: {
  order: { status: string; paymentStatus: PaymentStatus }
}) {
  if (!showsPayment(order)) return null
  return (
    <StatusBadge tone={paymentTones[order.paymentStatus]}>
      {paymentLabels[order.paymentStatus]}
    </StatusBadge>
  )
}

export const networkNames = {
  MTN: "MTN",
  VODAFONE: "Telecel",
  AIRTELTIGO: "AT",
}

/** What staff match against the MoMo alert: network, ID, amount, time, payer. */
export function MomoProofDetails({
  proof,
  className = "",
}: {
  proof: MomoProof | null | undefined
  className?: string
}) {
  const { t, locale } = useLanguage()
  if (!proof) return null
  return (
    <PaymentDetails
      label={t("Mobile money payment")}
      className={className}
      rows={[
        [t("Network"), proof.network ? networkNames[proof.network] : null],
        [
          t(proof.transactionId ? "Transaction ID" : "Reference"),
          proof.transactionId ?? proof.reference,
        ],
        [t("Amount"), formatMoney(proof.amount)],
        [t("Paid at"), formatPaidAt(proof.paidAt, locale)],
        [t("Paid from"), proof.payerPhone],
      ]}
    />
  )
}

/** Who vouched for a manual payment, and what to look for on the wallet. */
export function ManualMomoDetails({
  payment,
  className = "",
}: {
  payment: ManualMomo | null | undefined
  className?: string
}) {
  const { t, locale } = useLanguage()
  if (!payment) return null
  return (
    <PaymentDetails
      label={t("MoMo to our number")}
      className={className}
      rows={[
        [t("Network"), networkNames[payment.network]],
        [t("Transaction ID ends in"), payment.transactionIdSuffix],
        [t("Amount"), formatMoney(payment.amount)],
        [t("Recorded at"), formatPaidAt(payment.recordedAt, locale)],
        [t("Recorded by"), payment.recordedBy],
      ]}
    />
  )
}

function formatPaidAt(value: string, locale: string) {
  return new Date(value).toLocaleString(locale, {
    timeZone: "Africa/Accra",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

function PaymentDetails({
  label: title,
  rows,
  className,
}: {
  label: string
  rows: Array<[string, string | null]>
  className: string
}) {
  const shown = rows.filter((row): row is [string, string] => Boolean(row[1]))
  return (
    <dl
      aria-label={title}
      className={`grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs ${className}`}
    >
      {shown.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="ph-mask text-right font-medium break-all tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Asks the provider directly, for when a guest says they paid and nothing changed. */
export function CheckPaymentButton({
  order,
  onChecked,
  className,
}: {
  order: PaymentState & { id: string; status: string }
  onChecked?: () => void
  className?: string
}) {
  const { t } = useLanguage()
  const [check, { loading }] = useMutation<{
    checkOrderPayment: PaymentState
  }>(CHECK_PAYMENT)
  if (
    !canCheckPayment(order) ||
    !hasPermission(getAccessTokenProfile(), "PAYMENTS_RECORD")
  )
    return null

  async function run() {
    try {
      const result = await check({ variables: { orderId: order.id } })
      const status = result.data?.checkOrderPayment.paymentStatus
      if (status && isPaid(status))
        toast({ title: t("Payment received"), status: "success" })
      else if (status === "FAILED")
        toast({ title: t("The payment failed"), status: "error" })
      else
        toast({
          title: t("No payment yet"),
          description: t("The provider has not confirmed a payment."),
          status: "information",
        })
      onChecked?.()
    } catch (caught) {
      toast({
        title: t("Couldn’t check the payment"),
        description: mutationMessage(caught, t("Try again in a moment.")),
        status: "error",
      })
    }
  }

  return (
    <Button
      size="sm"
      variant="outline"
      className={className}
      disabled={loading}
      onClick={(event) => {
        event.stopPropagation()
        void run()
      }}
    >
      {t(loading ? "Checking…" : "Check payment")}
    </Button>
  )
}
