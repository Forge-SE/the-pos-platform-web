import { useQuery } from "@apollo/client/react"
import { WarningCircleIcon } from "@phosphor-icons/react"

import { EmptyState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatMoney } from "@/features/menu/model"
import { RECONCILIATION, formatDay } from "./model"
import type { Mismatch, MismatchKind, ReconciliationDay } from "./model"
import { PayoutShell } from "./payout-shell"
import { usePayoutSync } from "./use-payouts"

const DAYS = 30

const mismatchLabels: Record<MismatchKind, string> = {
  NOT_SETTLED: "Paid, but not in any payout yet",
  PAYOUT_FAILED: "The payout holding this payment failed",
  AMOUNT_DIFFERS: "The payout has a different amount",
  NO_ORDER: "In a payout, but not on any order",
}

function MismatchLine({ mismatch }: { mismatch: Mismatch }) {
  const { t } = useLanguage()
  return (
    <li className="flex gap-3 py-3 text-sm">
      <WarningCircleIcon
        aria-hidden
        className="mt-0.5 size-4 shrink-0 text-destructive"
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{t(mismatchLabels[mismatch.kind])}</p>
        <p className="mt-0.5 text-xs break-all text-muted-foreground">
          {mismatch.tickets.length > 0 &&
            `${t("Order")} ${mismatch.tickets.join(", ")} · `}
          {mismatch.reference}
        </p>
      </div>
      <div className="shrink-0 text-right text-xs tabular-nums">
        {mismatch.kind !== "NO_ORDER" && (
          <p>
            {t("Orders")} {formatMoney(mismatch.orderAmount)}
          </p>
        )}
        {(mismatch.kind === "NO_ORDER" ||
          mismatch.kind === "AMOUNT_DIFFERS") && (
          <p>
            {t("Payout")} {formatMoney(mismatch.settledAmount)}
          </p>
        )}
      </div>
    </li>
  )
}

function Day({ day }: { day: ReconciliationDay }) {
  const { t, locale } = useLanguage()
  const count = day.mismatches.length
  const figures: Array<[string, number]> = [
    ["Paid on orders", day.paidAmount],
    ["Settled", day.settledAmount],
    ["Still to come", day.waitingAmount],
    ["Fees", day.fees],
  ]
  return (
    <li className="rounded-lg border border-border/70 bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{formatDay(day.date, locale)}</h2>
        {count > 0 ? (
          <StatusBadge tone="destructive">{`${count} ${t("to check")}`}</StatusBadge>
        ) : day.waitingAmount > 0 ? (
          <StatusBadge tone="info">Awaiting payout</StatusBadge>
        ) : (
          <StatusBadge tone="success">Matches</StatusBadge>
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {figures.map(([label, amount]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{t(label)}</dt>
            <dd className="mt-0.5 font-medium tabular-nums">
              {formatMoney(amount)}
            </dd>
          </div>
        ))}
      </dl>
      {count > 0 && (
        <ul className="mt-3 divide-y divide-border/70 border-t border-border/70">
          {day.mismatches.map((mismatch) => (
            <MismatchLine
              key={`${mismatch.kind}:${mismatch.reference}`}
              mismatch={mismatch}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

export function DailyCheck() {
  const { t } = useLanguage()
  const { data, loading, error, refetch } = useQuery(RECONCILIATION, {
    variables: { days: DAYS },
    fetchPolicy: "cache-and-network",
  })
  const again = () => void refetch().catch(() => {})
  const payouts = usePayoutSync(again)
  const days = data?.paymentReconciliation ?? []

  return (
    <PayoutShell
      payouts={payouts}
      loading={loading && !data}
      error={Boolean(error) && !data}
      onRetry={again}
    >
      <p className="text-sm text-muted-foreground">
        {t(
          "MoMo and QR payments from the last 30 days, by the day customers paid, against what Paystack paid out for them. Cash, transfers and MoMo to your own number never go through Paystack."
        )}
      </p>
      {days.length === 0 ? (
        <EmptyState
          title="No MoMo or QR payments in the last 30 days."
          action={null}
        />
      ) : (
        <ul className="space-y-3">
          {days.map((day) => (
            <Day key={day.date} day={day} />
          ))}
        </ul>
      )}
    </PayoutShell>
  )
}
