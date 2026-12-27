import { useRef, useState } from "react"
import type { FormEvent } from "react"
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "@/components/ui/toaster"
import { cedisToPesewas, mutationMessage } from "@/features/menu/model"
import {
  AT_PAUSED_MESSAGE,
  AtPausedNote,
  useAtPaused,
} from "@/features/orders/at-momo"
import { MomoPhoneInput } from "@/features/orders/momo-phone-input"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import { usePlanAccess } from "@/lib/plan-access"
import { useRetryKey } from "@/lib/retry-key"
import { ChargeWaiting } from "./charge-table"
import { formatPesewas } from "./labels"
import {
  CHARGE_TABLE,
  FLOOR_TABLES,
  OPEN_TABLE_SESSIONS,
  SERVICE_REQUESTS,
  SETTLE_TABLE,
  TABLE_CHARGES,
  TABLE_VISIT_ORDERS,
} from "./operations"
import type { ChargeTableInput, TableCharge } from "./operations"

type Method = "CASH" | "TRANSFER" | "MOMO" | "CARD" | "QR"
type Network = NonNullable<ChargeTableInput["network"]>

const METHODS: { id: Method; label: string }[] = [
  { id: "CASH", label: "Cash" },
  { id: "TRANSFER", label: "Transfer" },
  { id: "MOMO", label: "MoMo prompt" },
  { id: "CARD", label: "Card" },
  { id: "QR", label: "QR code" },
]

const NETWORKS: { id: Network; label: string }[] = [
  { id: "MTN", label: "MTN" },
  { id: "VODAFONE", label: "Telecel" },
  { id: "AIRTELTIGO", label: "AT" },
]

const SUBMIT: Record<Method, string> = {
  CASH: "Take payment",
  TRANSFER: "Take payment",
  MOMO: "Send prompt",
  CARD: "Get card payment page",
  QR: "Show QR code",
}

interface Tab {
  sessionId: string
  label: string
  remaining: number
}

/** Takes payment for what is left on a tab, or part of it. Hidden from staff who can't take payments. */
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
  const [part, setPart] = useState<string | null>(null)
  const [network, setNetwork] = useState<Network>("MTN")
  const [phone, setPhone] = useState("")
  const [charge, setCharge] = useState<TableCharge | null>(null)
  const [settle, { loading: settling }] = useMutation(SETTLE_TABLE)
  const [startCharge, { loading: charging }] = useMutation(CHARGE_TABLE)
  const { has } = usePlanAccess()
  const atPaused = useAtPaused()
  const byPhone = has("TILL_MOMO")
  const waiting =
    useQuery(TABLE_CHARGES, {
      variables: { sessionId },
      skip: !byPhone,
      fetchPolicy: "network-only",
    }).data?.tableCharges ?? []
  const loading = settling || charging
  const submitting = useRef(false)
  const key = useRetryKey()
  // Null while the part typed in is not an amount that can be paid.
  const typed = part === null ? due : cedisToPesewas(part)
  const amount = typed !== null && typed > 0 && typed <= due ? typed : null
  const received = tender.trim() ? cedisToPesewas(tender) : amount
  const change = received === null || amount === null ? 0 : received - amount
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
          TABLE_CHARGES,
        ],
        onQueryUpdated: (query) =>
          query.refetch().catch(() => undefined) as never,
      })
      .catch(() => undefined)

  function paid(done: TableCharge) {
    toast({
      title: `${label}: ${t("paid")}`,
      description: `${t("Total")} ${formatPesewas(done.amount)}`,
      status: "success",
    })
    void reload()
    onClose()
  }

  async function chargeByPhone(by: ChargeTableInput["method"], owed: number) {
    if (by === "MOMO" && !phone) {
      setError(t("Enter the guest’s MoMo number."))
      return
    }
    if (by === "MOMO" && network === "AIRTELTIGO" && atPaused) {
      setError(t(AT_PAUSED_MESSAGE))
      return
    }
    submitting.current = true
    setError(null)
    const input = {
      sessionId,
      method: by,
      amount: owed,
      ...(by === "MOMO" ? { phone, network } : {}),
    }
    try {
      const { data } = await startCharge({
        variables: { input: { ...input, idempotencyKey: key.keyFor(input) } },
      })
      if (!data) throw new Error("No payment was returned.")
      // The next one is a new payment, even for the same amount.
      key.reset()
      if (data.chargeTable.status === "SUCCESS") paid(data.chargeTable)
      else setCharge(data.chargeTable)
    } catch (caught) {
      setError(mutationMessage(caught, "The payment could not be started."))
      void reload()
    } finally {
      submitting.current = false
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    if (amount === null) {
      setError(`${t("Enter an amount up to")} ${formatPesewas(due)}.`)
      return
    }
    if (method !== "CASH" && method !== "TRANSFER") {
      await chargeByPhone(method, amount)
      return
    }
    if (method === "CASH" && (received === null || received < amount)) {
      setError(`${t("Enter at least")} ${formatPesewas(amount)}.`)
      return
    }
    submitting.current = true
    setError(null)
    const input = {
      sessionId,
      method,
      expectedAmount: due,
      ...(amount < due ? { amount } : {}),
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
      {charge ? (
        <ChargeWaiting
          key={charge.id}
          charge={charge}
          onChange={setCharge}
          onPaid={paid}
          onBack={() => {
            setCharge(null)
            void reload()
          }}
        />
      ) : changed ? (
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
          {waiting.map((pending) => (
            <div
              key={pending.id}
              className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
            >
              <span>
                {t("Waiting for")} {formatPesewas(pending.amount)}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCharge(pending)}
              >
                {t("Open")}
              </Button>
            </div>
          ))}
          <div className="space-y-2">
            <div
              role="group"
              aria-label={t("How much")}
              className="grid grid-cols-2 gap-2"
            >
              {[null, ""].map((value) => {
                const chosen = (part === null) === (value === null)
                return (
                  <Button
                    key={String(value)}
                    type="button"
                    className="h-11"
                    variant={chosen ? "default" : "outline"}
                    aria-pressed={chosen}
                    disabled={loading}
                    onClick={() => {
                      if (chosen) return
                      setPart(value)
                      setArrived(false)
                      setError(null)
                    }}
                  >
                    {t(value === null ? "All of it" : "Part of it")}
                  </Button>
                )
              })}
            </div>
            {part !== null && (
              <>
                <Label htmlFor="table-part">{t("Amount to pay (GHS)")}</Label>
                <Input
                  id="table-part"
                  inputMode="decimal"
                  className="h-11"
                  value={part}
                  disabled={loading}
                  onChange={(event) => {
                    setPart(event.target.value)
                    setArrived(false)
                  }}
                />
              </>
            )}
          </div>
          <div
            role="group"
            aria-label={t("Payment method")}
            className="grid grid-cols-2 gap-2"
          >
            {METHODS.filter(
              ({ id }) => byPhone || id === "CASH" || id === "TRANSFER"
            ).map(({ id, label: name }) => (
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
                placeholder={((amount ?? 0) / 100).toFixed(2)}
                disabled={loading}
                onChange={(event) => setTender(event.target.value)}
              />
              <p className="text-sm text-muted-foreground tabular-nums">
                {change > 0
                  ? `${t("Change due")} ${formatPesewas(change)}`
                  : t("Leave empty if they paid the exact amount.")}
              </p>
            </div>
          ) : method === "MOMO" ? (
            <div className="space-y-3">
              <div
                role="group"
                aria-label={t("MoMo network")}
                className="grid grid-cols-3 gap-2"
              >
                {NETWORKS.map(({ id, label: name }) => (
                  <Button
                    key={id}
                    type="button"
                    className="h-11"
                    variant={network === id ? "default" : "outline"}
                    aria-pressed={network === id}
                    disabled={loading || (id === "AIRTELTIGO" && atPaused)}
                    onClick={() => setNetwork(id)}
                  >
                    {name}
                  </Button>
                ))}
              </div>
              <AtPausedNote />
              <MomoPhoneInput value={phone} onChange={setPhone} />
            </div>
          ) : method !== "TRANSFER" ? (
            <p className="text-sm text-muted-foreground">
              {t(
                method === "CARD"
                  ? "The guest types their card details on their own phone, or on this one."
                  : "The guest scans a code on this phone, then pays by MoMo or card."
              )}
            </p>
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
              {formatPesewas(amount ?? 0)} {t("has arrived in the account.")}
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
              : `${t(SUBMIT[method])}${amount === null ? "" : ` · ${formatPesewas(amount)}`}`}
          </Button>
        </form>
      )}
    </PricingDialog>
  )
}
