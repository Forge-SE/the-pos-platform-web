import { useId, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { formatMoney } from "@/features/menu/model"
import { hasPermission } from "@/lib/permissions"
import { useRetryKey } from "@/lib/retry-key"
import type { ManualMomo } from "./payment-state-model"

const RECORD_MANUAL_MOMO = gql`
  mutation RecordManualMomoPayment($input: RecordManualMomoPaymentInput!) {
    recordManualMomoPayment(input: $input) {
      id
      receiptDeliveryStatus
    }
  }
`

const networks: { id: ManualMomo["network"]; label: string }[] = [
  { id: "MTN", label: "MTN" },
  { id: "VODAFONE", label: "Telecel" },
  { id: "AIRTELTIGO", label: "AT" },
]

/** Taking payments is not enough: a manager decides who may vouch for this one. */
export function canRecordManualMomo(
  profile: Parameters<typeof hasPermission>[0]
) {
  return (
    hasPermission(profile, "PAYMENTS_RECORD") &&
    hasPermission(profile, "PAYMENTS_RECORD_MANUAL")
  )
}

/**
 * MoMo a guest sent straight to the restaurant's own number. No provider can
 * confirm it, so staff say which network it came from and that it arrived.
 */
export function useManualMomo() {
  const [network, setNetwork] = useState<ManualMomo["network"] | null>(null)
  const [suffix, setSuffix] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const key = useRetryKey()
  const [mutate, { loading }] = useMutation<{
    recordManualMomoPayment: { receiptDeliveryStatus: string }
  }>(RECORD_MANUAL_MOMO)

  return {
    network,
    setNetwork,
    suffix,
    setSuffix,
    confirmed,
    setConfirmed,
    loading,
    reset() {
      setNetwork(null)
      setSuffix("")
      setConfirmed(false)
    },
    /** What is still missing, or null when it can be recorded. */
    problem() {
      if (!network) return "Choose the network the money came from."
      if (suffix && suffix.length !== 4)
        return "Enter the last 4 characters of the transaction ID, or leave it empty."
      return null
    },
    async record(orderId: string, amount: number) {
      const input = {
        orderId,
        amount,
        network,
        transactionIdSuffix: suffix || null,
        receiptChannel: "PRINT",
      }
      // The same details reuse the key, so a retry after a lost response
      // finds the first payment instead of adding another.
      const result = await mutate({
        variables: { input: { ...input, idempotencyKey: key.keyFor(input) } },
      })
      key.reset()
      return result.data?.recordManualMomoPayment
    },
  }
}

export function ManualMomoFields({
  manual,
  amount,
  disabled = false,
}: {
  manual: ReturnType<typeof useManualMomo>
  amount: number
  disabled?: boolean
}) {
  const { t } = useLanguage()
  const id = useId()
  return (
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
            variant={manual.network === entry.id ? "default" : "outline"}
            aria-pressed={manual.network === entry.id}
            disabled={disabled}
            onClick={() => manual.setNetwork(entry.id)}
          >
            {entry.label}
          </Button>
        ))}
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-suffix`}>
          {t("Last 4 characters of the transaction ID (optional)")}
        </Label>
        <Input
          id={`${id}-suffix`}
          className="h-11"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={manual.suffix}
          disabled={disabled}
          // Keeps the end, so pasting the whole ID leaves its last 4.
          onChange={(event) =>
            manual.setSuffix(
              event.target.value
                .replace(/[^a-z0-9]/gi, "")
                .slice(-4)
                .toUpperCase()
            )
          }
        />
      </div>
      <Label
        htmlFor={`${id}-confirmed`}
        className="flex min-h-11 items-center gap-3 leading-6"
      >
        <Checkbox
          id={`${id}-confirmed`}
          checked={manual.confirmed}
          disabled={disabled}
          onCheckedChange={manual.setConfirmed}
        />
        <span>
          {formatMoney(amount)} {t("has arrived on the restaurant’s number.")}
        </span>
      </Label>
      <p className="text-xs leading-5 text-muted-foreground">
        {t(
          "The order will show as Paid (manual), because no provider confirms it."
        )}
      </p>
    </div>
  )
}
