import { useState } from "react"
import { useQuery } from "@apollo/client/react"

import { DateRangePicker } from "@/components/date-range-picker"
import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatMoney } from "@/features/menu/model"
import { networkNames } from "@/features/orders/payment-state"
import { POLL_INTERVAL } from "@/lib/polling"
import { useTablePagination } from "@/lib/table-state"
import { useUrlDateRange } from "@/lib/url-date-range"
import { useUrlState } from "@/lib/url-state"
import {
  PAYMENT_LEDGER,
  formatWhen,
  methodLabels,
  statusLabels,
  statusTones,
} from "./model"
import type { LedgerPayment } from "./model"
import { PaymentReceipt } from "./payment-receipt"

function LabelFilter({
  label,
  allLabel,
  labels,
  value,
  onChange,
}: {
  label: string
  allLabel: string
  labels: Record<string, string>
  value: string | null
  onChange: (value: string | null) => void
}) {
  const { t } = useLanguage()
  return (
    <Select
      value={value ?? "ALL"}
      onValueChange={(next) => onChange(!next || next === "ALL" ? null : next)}
    >
      <SelectTrigger className="w-44" aria-label={t(label)}>
        <SelectValue>
          {(current) =>
            t(
              typeof current === "string" && current in labels
                ? labels[current]
                : allLabel
            )
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="ALL">{t(allLabel)}</SelectItem>
        {Object.entries(labels).map(([id, name]) => (
          <SelectItem key={id} value={id}>
            {t(name)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function PaymentList() {
  const { t, locale } = useLanguage()
  const [search, setSearch] = useUrlState("paymentSearch")
  const [methodParam, setMethod] = useUrlState("paymentMethod")
  const [statusParam, setStatus] = useUrlState("paymentStatus")
  const [selected, setSelected] = useState<LedgerPayment | null>(null)
  const paging = useTablePagination("payments", 20, [10, 20, 50])
  const { range, bounds, setRange, rangeKey } = useUrlDateRange(
    "payment",
    paging.resetPage
  )
  const method = methodParam && methodParam in methodLabels ? methodParam : null
  const status = statusParam && statusParam in statusLabels ? statusParam : null
  const { data, loading, error, refetch } = useQuery(PAYMENT_LEDGER, {
    variables: {
      filters: {
        search: search?.trim() || null,
        method,
        status,
        ...bounds,
        limit: paging.pageSize,
        offset: paging.pageIndex * paging.pageSize,
      },
    },
    fetchPolicy: "cache-and-network",
    pollInterval: POLL_INTERVAL.STATUS,
  })
  const filtered = Boolean(search?.trim() || method || status || range?.from)

  return (
    <div className="content-region mt-4 overflow-hidden rounded-md lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
      <DataTable
        ariaLabel="Payments"
        mobileFeedKey={JSON.stringify([search, method, status, rangeKey])}
        rows={data?.paymentLedger.payments ?? []}
        getRowId={(row) => row.id}
        search={{
          value: search ?? "",
          onChange: (value) => {
            setSearch(value || null)
            paging.resetPage()
          },
          placeholder: "Search reference, ticket, or amount",
        }}
        filters={
          <>
            <LabelFilter
              label="Filter by method"
              allLabel="All methods"
              labels={methodLabels}
              value={method}
              onChange={(value) => {
                setMethod(value)
                paging.resetPage()
              }}
            />
            <LabelFilter
              label="Filter by status"
              allLabel="All statuses"
              labels={statusLabels}
              value={status}
              onChange={(value) => {
                setStatus(value)
                paging.resetPage()
              }}
            />
            <DateRangePicker value={range} onChange={setRange} />
          </>
        }
        onRefresh={() => void refetch().catch(() => {})}
        onRetry={() => void refetch().catch(() => {})}
        isLoading={loading && !data}
        isFetching={loading && Boolean(data)}
        mobilePageError={Boolean(error)}
        errorState={error ? t("Could not load payments.") : undefined}
        emptyState={
          filtered
            ? "No payments match these filters."
            : "No payments yet. They appear here as orders are paid."
        }
        pagination={{
          ...paging,
          totalCount: data?.paymentLedger.totalCount ?? 0,
        }}
        columns={[
          {
            id: "when",
            header: "Time",
            mobileRole: "meta",
            cell: (row) => formatWhen(row.at, locale),
          },
          {
            id: "order",
            header: "Order",
            mobileRole: "identity",
            cell: (row) => (
              <span className="font-semibold tabular-nums">
                {row.tickets ?? t("No order")}
              </span>
            ),
          },
          {
            id: "method",
            header: "Method",
            mobileRole: "detail",
            cell: (row) =>
              [
                t(methodLabels[row.method]),
                row.network && networkNames[row.network],
              ]
                .filter(Boolean)
                .join(" · "),
          },
          {
            id: "reference",
            header: "Reference",
            mobileRole: "meta",
            cell: (row) => (
              <span className="break-all tabular-nums">
                {row.transactionId ??
                  row.reference ??
                  (row.transactionIdSuffix
                    ? `${t("Ends in")} ${row.transactionIdSuffix}`
                    : "—")}
              </span>
            ),
          },
          {
            id: "status",
            header: "Status",
            mobileRole: "status",
            cell: (row) => (
              <StatusBadge tone={statusTones[row.status]}>
                {statusLabels[row.status]}
              </StatusBadge>
            ),
          },
          {
            id: "amount",
            header: "Amount",
            mobileRole: "amount",
            cell: (row) => (
              <span className="font-medium tabular-nums">
                {formatMoney(row.amount)}
              </span>
            ),
          },
          {
            id: "receipt",
            header: "",
            mobileRole: "actions",
            // Nothing was paid, so there is nothing to give a receipt for.
            cell: (row) =>
              row.status === "PENDING" || row.status === "FAILED" ? null : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(row)}
                >
                  {t("Receipt")}
                </Button>
              ),
          },
        ]}
      />
      <PaymentReceipt payment={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
