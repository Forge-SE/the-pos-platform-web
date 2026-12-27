import { useRef, useState } from "react"
import type { FormEvent } from "react"
import { useApolloClient, useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toaster"
import { cedisToPesewas, mutationMessage } from "@/features/menu/model"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import { useRetryKey } from "@/lib/retry-key"
import { formatPesewas } from "./labels"
import {
  FLOOR_TABLES,
  OPEN_TABLE_SESSIONS,
  SERVICE_REQUESTS,
  SETTLE_TABLE,
  TABLE_VISIT_ORDERS,
} from "./operations"

type Method = "CASH" | "TRANSFER"

const METHODS: { id: Method; label: string }[] = [
  { id: "CASH", label: "Cash" },
  { id: "TRANSFER", label: "Transfer" },
]

interface Tab {
  sessionId: string
  label: string
  remaining: number
}

/** Takes payment for everything left on a tab. Hidden from staff who can't take payments. */
export function SettleTable({ sessionId, label, remaining }: Tab) {
  const { t } = useLanguage()
  // The amount is fixed when the dialog opens, so staff never collect one figure and save another.
  const [due, setDue] = useState<number | null>(null)
  if (!hasPermission(getAccessTokenProfile(), "PAYMENTS_RECORD")) return null
  return (
    <>
      {remaining > 0 && (
        <Button type="button" size="sm" onClick={() => setDue(remaining)}>
          {t("Take payment")} · {formatPesewas(remaining)}
        </Button>
      )}
      {due !== null && (
        <SettleDialog
          key={due}
          sessionId={sessionId}
          label={label}
          due={due}
          now={remaining}
          onUpdate={() => setDue(remaining)}
          onClose={() => setDue(null)}
        />
      )}
    </>
  )
}

function SettleDialog({
  sessionId,
  label,
  due,
  now,
  onUpdate,
  onClose,
}: {
  sessionId: string
  label: string
  due: number
  now: number
  onUpdate: () => void
  onClose: () => void
}) {
  const { t } = useLanguage()
  const client = useApolloClient()
  const [method, setMethod] = useState<Method>("CASH")
  const [tender, setTender] = useState("")
  const [arrived, setArrived] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settle, { loading }] = useMutation(SETTLE_TABLE)
  const submitting = useRef(false)
  const key = useRetryKey()
  const received = tender.trim() ? cedisToPesewas(tender) : due
  const change = received === null ? 0 : received - due
  const changed = now !== due && !loading

  // Reloads what the payment changed. A failed reload is caught up by the next poll.
  const reload = () =>
    client
      .refetchQueries({
        include: [
          FLOOR_TABLES,
          OPEN_TABLE_SESSIONS,
          SERVICE_REQUESTS,
          TABLE_VISIT_ORDERS,
        ],
        onQueryUpdated: (query) =>
          query.refetch().catch(() => undefined) as never,
      })
      .catch(() => undefined)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    if (method === "CASH" && (received === null || received < due)) {
      setError(`${t("Enter at least")} ${formatPesewas(due)}.`)
      return
    }
    submitting.current = true
    setError(null)
    const input = {
      sessionId,
      method,
      expectedAmount: due,
      ...(method === "CASH" ? { cashReceived: received } : {}),
    }
    try {
      const { data } = await settle({
        variables: { input: { ...input, idempotencyKey: key.keyFor(input) } },
      })
      if (!data) throw new Error("No payment was returned.")
      const { changeDue } = data.settleTable
      toast({
        title: `${label}: ${t("paid")}`,
        description:
          changeDue > 0
            ? `${t("Change due")} ${formatPesewas(changeDue)}`
            : `${t("Total")} ${formatPesewas(data.settleTable.amount)}`,
        status: "success",
      })
      onClose()
    } catch (caught) {
      setError(mutationMessage(caught, "The payment could not be saved."))
    } finally {
      submitting.current = false
      // Also after a refusal, which usually means the bill on screen is old.
      void reload()
    }
  }

  return (
    <PricingDialog
      open
      onOpenChange={(open) => {
        if (!open && !loading) onClose()
      }}
      title={`${t("Take payment")} · ${label}`}
      description={`${t("Everything left on the tab")}: ${formatPesewas(due)}`}
    >
      {changed ? (
        <div className="space-y-4">
          <p role="alert" className="text-sm">
            {now > 0
              ? `${t("The bill changed. Left to pay now")}: ${formatPesewas(now)}`
              : t("This table is already paid.")}
          </p>
          <Button
            type="button"
            className="h-11 w-full"
            onClick={now > 0 ? onUpdate : onClose}
          >
            {t(now > 0 ? "Use the new amount" : "Close")}
          </Button>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="space-y-5">
          <div
            role="group"
            aria-label={t("Payment method")}
            className="grid grid-cols-2 gap-2"
          >
            {METHODS.map(({ id, label: name }) => (
              <Button
                key={id}
                type="button"
                className="h-11"
                variant={method === id ? "default" : "outline"}
                aria-pressed={method === id}
                disabled={loading}
                onClick={() => {
                  setMethod(id)
                  setArrived(false)
                  setError(null)
                }}
              >
                {t(name)}
              </Button>
            ))}
          </div>
          {method === "CASH" ? (
            <div className="space-y-2">
              <Label htmlFor="table-cash-received">
                {t("Cash received (GHS)")}
              </Label>
              <Input
                id="table-cash-received"
                inputMode="decimal"
                className="h-11"
                value={tender}
                placeholder={(due / 100).toFixed(2)}
                disabled={loading}
                onChange={(event) => setTender(event.target.value)}
              />
              <p className="text-sm text-muted-foreground tabular-nums">
                {change > 0
                  ? `${t("Change due")} ${formatPesewas(change)}`
                  : t("Leave empty if they paid the exact amount.")}
              </p>
            </div>
          ) : (
            <Label
              htmlFor="table-transfer-received"
              className="flex min-h-11 items-center gap-3 leading-6"
            >
              <Checkbox
                id="table-transfer-received"
                checked={arrived}
                disabled={loading}
                onCheckedChange={setArrived}
              />
              {formatPesewas(due)} {t("has arrived in the account.")}
            </Label>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            className="h-11 w-full"
            disabled={loading || (method === "TRANSFER" && !arrived)}
          >
            {loading
              ? t("Saving…")
              : `${t("Take payment")} · ${formatPesewas(due)}`}
          </Button>
        </form>
      )}
    </PricingDialog>
  )
}
