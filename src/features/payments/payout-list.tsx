import { useId, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import type { StatusTone } from "@/components/ui/status-badge"
import { toast } from "@/components/ui/toaster"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import { PAYOUTS, SET_DESTINATION, formatDay } from "./model"
import { PayoutShell } from "./payout-shell"
import { usePayoutSync } from "./use-payouts"

/** The most the API keeps. */
const DAYS = 60

const settlementStates: Partial<
  Record<string, { label: string; tone: StatusTone }>
> = {
  success: { label: "Paid out", tone: "success" },
  processing: { label: "On its way", tone: "progress" },
  pending: { label: "Expected", tone: "info" },
  failed: { label: "Failed", tone: "destructive" },
}

function Destination({
  value,
  onSaved,
}: {
  value: string | null
  onSaved: () => void
}) {
  const { t } = useLanguage()
  const id = useId()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const [save, { loading }] = useMutation(SET_DESTINATION)

  async function submit() {
    try {
      await save({ variables: { destination: draft } })
      setEditing(false)
      onSaved()
    } catch (error) {
      toast({
        title: t("Couldn’t save where payouts go"),
        description: mutationMessage(error, t("Try again in a moment.")),
        status: "error",
      })
    }
  }

  return (
    <section className="rounded-lg border border-border/70 bg-card p-4">
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <label htmlFor={id} className="text-sm font-medium">
            {t("Bank or wallet payouts go to")}
          </label>
          <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
            {t(
              "Copy it from your Paystack settings. Use only the last 4 digits, for example GCB Bank ending 1234."
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Input
              id={id}
              aria-describedby={`${id}-hint`}
              className="min-w-0 flex-1 basis-56"
              maxLength={80}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button type="submit" disabled={loading}>
              {t("Save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(false)}
            >
              {t("Cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">
              {t("Bank or wallet payouts go to")}
            </p>
            <p className="mt-1 font-medium break-words">
              {value ?? t("Not added yet")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "Paystack doesn’t share this with Ovaal, so this is what you wrote. Changing it here doesn’t change it on Paystack."
              )}
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setDraft(value ?? "")
              setEditing(true)
            }}
          >
            {t(value ? "Edit" : "Add")}
          </Button>
        </div>
      )}
    </section>
  )
}

export function PayoutList() {
  const { t, locale } = useLanguage()
  const { data, loading, error, refetch } = useQuery(PAYOUTS, {
    variables: { days: DAYS },
    fetchPolicy: "cache-and-network",
  })
  const again = () => void refetch().catch(() => {})
  const payouts = usePayoutSync(again)
  const destination = payouts.status.data?.payoutStatus.destination ?? null
  const expected = data?.payouts.expected ?? []

  return (
    <PayoutShell
      payouts={payouts}
      loading={loading && !data}
      error={Boolean(error) && !data}
      onRetry={again}
    >
      <Destination
        value={destination}
        onSaved={() => void payouts.status.refetch().catch(() => {})}
      />
      {expected.length > 0 && (
        <section className="rounded-lg border border-border/70 bg-card p-4">
          <h2 className="font-semibold">{t("Still to come")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              "Paystack pays out on the next working day. Its fees come off these amounts, and public holidays can add a day."
            )}
          </p>
          <ul className="mt-3 divide-y divide-border/70">
            {expected.map((line) => (
              <li
                key={line.date}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <span>
                  {t("Expected")} {formatDay(line.date, locale)}
                  <span className="block text-xs text-muted-foreground">
                    {t("Payments")}: {line.paymentCount}
                  </span>
                </span>
                <span className="font-medium tabular-nums">
                  {formatMoney(line.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="content-region overflow-hidden rounded-md">
        <DataTable
          ariaLabel="Payouts"
          rows={data?.payouts.settlements ?? []}
          getRowId={(row) => row.id}
          emptyState="No payouts in the last 60 days."
          columns={[
            {
              id: "date",
              header: "Date",
              mobileRole: "identity",
              cell: (row) => (
                <span className="font-medium">
                  {formatDay(row.date, locale)}
                </span>
              ),
            },
            {
              id: "status",
              header: "Status",
              mobileRole: "status",
              cell: (row) => {
                const state = settlementStates[row.status]
                return (
                  <StatusBadge tone={state?.tone ?? "neutral"}>
                    {state?.label ?? row.status}
                  </StatusBadge>
                )
              },
            },
            {
              id: "payments",
              header: "Payments",
              mobileRole: "meta",
              cell: (row) => (
                <span className="tabular-nums">{row.paymentCount}</span>
              ),
            },
            {
              id: "collected",
              header: "Customers paid",
              mobileRole: "detail",
              cell: (row) => (
                <span className="tabular-nums">
                  {formatMoney(row.collected)}
                </span>
              ),
            },
            {
              id: "fees",
              header: "Fees",
              mobileRole: "detail",
              cell: (row) => (
                <span className="tabular-nums">{formatMoney(row.fees)}</span>
              ),
            },
            {
              id: "to",
              header: "Paid into",
              mobileRole: "meta",
              cell: () => destination ?? t("Not added yet"),
            },
            {
              id: "paid",
              header: "Payout",
              mobileRole: "amount",
              cell: (row) => {
                const other = row.collected - row.fees - row.paidOut
                return (
                  <span className="tabular-nums">
                    <span className="font-medium">
                      {formatMoney(row.paidOut)}
                    </span>
                    {other !== 0 && (
                      <span className="block text-xs text-muted-foreground">
                        {t("Other deductions")}: {formatMoney(other)}
                      </span>
                    )}
                  </span>
                )
              },
            },
          ]}
        />
      </div>
    </PayoutShell>
  )
}
