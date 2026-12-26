import { useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import * as Yup from "yup"

import { SectionPage } from "@/components/layout/section-page"
import { POLL_INTERVAL } from "@/lib/polling"
import { useRetryKey } from "@/lib/retry-key"
import { StatusBadge } from "@/components/ui/status-badge"
import { Button } from "@/components/ui/button"
import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import Form, { fieldError } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { opensShifts } from "@/lib/roles"
import { hasPermission } from "@/lib/permissions"
import { uiAction } from "@/lib/analytics/ui-actions"
import { SHIFT_CLOSURE_CHECK, ShiftPayments } from "./shift-payments"
import type { ClosureCheck } from "./shift-payments"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
} from "@/features/menu/model"
import { CURRENT_SHIFT_QUERY } from "@/features/shifts/current-shift"
import {
  SHIFT_STOCK_SHEET,
  closingLines,
  openingLines,
  openingValues,
} from "@/features/inventory/stock-take"
import type {
  CountLine,
  CountValues,
  ShiftStockSheet,
} from "@/features/inventory/stock-take"
import { StockCountFields } from "./shift-stock-count"

const OPEN_SHIFT = gql`
  mutation OpenShift($input: OpenShiftInput!) {
    openShift(input: $input) {
      id
      status
      openingFloat
      openedAt
    }
  }
`

const CLOSE_SHIFT = gql`
  mutation CloseShift($input: CloseShiftInput!) {
    closeShift(input: $input) {
      id
      status
      openingFloat
      expectedCash
      countedCash
      variance
      varianceFlagged
      openedAt
      closedAt
    }
  }
`

interface OpenShift {
  id: string
  status: string
  openingFloat: number
  openedAt: string
}

interface ClosedShift extends OpenShift {
  expectedCash: number | null
  countedCash: number | null
  variance: number | null
  varianceFlagged: boolean
  closedAt: string | null
}

const moneySchema = Yup.object({
  amount: Yup.string()
    .trim()
    .matches(
      /^\d+(?:\.\d{1,2})?$/,
      "Enter an amount in cedis, such as 50 or 50.00."
    )
    .required("Enter an amount in cedis."),
})

function formatWhen(value: string) {
  return new Date(value).toLocaleString("en-GH", {
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  })
}

export function ShiftDesk() {
  const profile = getAccessTokenProfile()
  const canManage = opensShifts(profile)
  const { data, loading, error, refetch } = useQuery<{
    currentShift: OpenShift | null
  }>(CURRENT_SHIFT_QUERY, {
    // ShiftBanner (always mounted) polls this query. Opening the shift desk
    // also revalidates it, because the close is decided from it.
    notifyOnNetworkStatusChange: false,
  })
  const openKey = useRetryKey()
  const closeKey = useRetryKey()
  const [openShift, { loading: opening }] = useMutation<
    { openShift: OpenShift },
    {
      input: {
        idempotencyKey: string
        openingFloat: number
        openingStock?: CountLine[]
      }
    }
  >(OPEN_SHIFT)
  const [closeShift, { loading: closing }] = useMutation<
    { closeShift: ClosedShift },
    {
      input: {
        idempotencyKey: string
        shiftId: string
        countedCash: number
        closingStock?: CountLine[]
      }
    }
  >(CLOSE_SHIFT)
  const [actionError, setActionError] = useState<string | null>(null)
  const [closed, setClosed] = useState<ClosedShift | null>(null)
  const sheetQuery = useQuery<{ shiftStockSheet: ShiftStockSheet }>(
    SHIFT_STOCK_SHEET,
    // Balances move all shift: always count against the server's list.
    { skip: !canManage, fetchPolicy: "network-only" }
  )
  const sheet = sheetQuery.data?.shiftStockSheet
  const stockItems = sheet?.items ?? []
  const stockTake = sheet?.inventoryModel === "SHIFT_COUNT"
  const [openingCounts, setOpeningCounts] = useState<CountValues | null>(null)
  const [closingCounts, setClosingCounts] = useState<CountValues>({})
  const openingDraft = openingCounts ?? openingValues(stockItems)

  const shift = data?.currentShift ?? null
  const closure = useQuery<{ shiftClosureCheck: ClosureCheck }>(
    SHIFT_CLOSURE_CHECK,
    {
      variables: { shiftId: shift?.id ?? "" },
      skip: !shift,
      // Cash and open orders decide the close: never draw them from cache.
      fetchPolicy: "network-only",
      pollInterval: POLL_INTERVAL.WATCHED,
    }
  )
  const check =
    closure.data?.shiftClosureCheck.shiftId === shift?.id
      ? closure.data?.shiftClosureCheck
      : undefined
  const stockCountRequired = Boolean(check?.stockCountRequired)
  const paymentsBlocked =
    closure.loading ||
    Boolean(closure.error) ||
    !check ||
    check.activeOrderCount > 0 ||
    check.unpaidOrders.length > 0
  const closeBlocked =
    paymentsBlocked ||
    (stockCountRequired && (!sheet || sheet.inventoryModel !== "SHIFT_COUNT"))
  const left = stockCountRequired
    ? stockItems.filter((item) => !closingCounts[item.id]?.trim()).length
    : 0

  async function submitOpen(amount: string) {
    const openingFloat = cedisToPesewas(amount)
    if (openingFloat == null) return
    const stock = stockTake ? openingLines(stockItems, openingDraft) : null
    if (stock?.invalid.length) {
      setActionError(
        `Enter a quantity of 0 or more for ${stock.invalid.join(", ")}.`
      )
      return
    }
    try {
      setActionError(null)
      setClosed(null)
      const openingStock = stock?.lines
      await openShift({
        variables: {
          input: {
            idempotencyKey: openKey.keyFor({ openingFloat, openingStock }),
            openingFloat,
            ...(openingStock ? { openingStock } : {}),
          },
        },
      })
      openKey.reset()
      setOpeningCounts(null)
      setClosingCounts({})
      await refetch()
      void sheetQuery.refetch().catch(() => undefined)
    } catch (mutationError) {
      setActionError(
        mutationMessage(mutationError, "The shift could not be opened.")
      )
    }
  }

  async function submitClose(shiftId: string, amount: string) {
    const countedCash = cedisToPesewas(amount)
    if (countedCash == null) return
    const stock = stockCountRequired
      ? closingLines(stockItems, closingCounts)
      : null
    if (stock?.missing.length) {
      setActionError(
        `Count every stock item before closing. Still to count: ${stock.missing.join(", ")}.`
      )
      return
    }
    if (stock?.invalid.length) {
      setActionError(
        `Enter a quantity of 0 or more for ${stock.invalid.join(", ")}.`
      )
      return
    }
    try {
      setActionError(null)
      const closingStock = stock?.lines
      const result = await closeShift({
        variables: {
          input: {
            // Same count, same key: a lost response replays the close
            // instead of failing with "Shift is already closed".
            idempotencyKey: closeKey.keyFor({
              shiftId,
              countedCash,
              closingStock,
            }),
            shiftId,
            countedCash,
            ...(closingStock ? { closingStock } : {}),
          },
        },
      })
      closeKey.reset()
      setClosingCounts({})
      void sheetQuery.refetch().catch(() => undefined)
      if (result.data?.closeShift) setClosed(result.data.closeShift)
      await refetch()
    } catch (mutationError) {
      setActionError(
        mutationMessage(mutationError, "The shift could not be closed.")
      )
      void closure.refetch().catch(() => undefined)
    }
  }

  return (
    <SectionPage
      title="Shift & cash"
      description="Open the register, watch the current shift, and reconcile the cash drawer when you close."
    >
      <div
        className={
          error || (!loading && !shift && !canManage)
            ? "content-region mt-7"
            : "mt-7 grid gap-4 lg:grid-cols-2"
        }
      >
        {loading && <LoadingState className="mt-7" label="current shift" />}
        {error && (
          <ErrorState
            title="Couldn’t load the current shift."
            onRetry={refetch}
          />
        )}
        {!loading && !error && !shift && !canManage && (
          <EmptyState
            title="No open shift"
            description="A cashier or kitchen staff member can open the register."
            action={
              <Button
                variant="outline"
                size="lg"
                onClick={() => void refetch()}
              >
                Check again
              </Button>
            }
          />
        )}
        {!loading && !error && shift && (
          <section className="rounded-xl border border-border/70 bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold tracking-[-0.025em]">
                Current shift
              </h2>
              <StatusBadge tone="success">Open</StatusBadge>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Opened</dt>
                <dd className="font-medium">{formatWhen(shift.openedAt)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Opening float</dt>
                <dd className="font-medium">
                  {formatMoney(shift.openingFloat)}
                </dd>
              </div>
            </dl>
            {canManage ? (
              <Form
                className="mt-5 space-y-4"
                initialValues={{ amount: "" }}
                validationSchema={moneySchema}
                onSubmit={(values) => submitClose(shift.id, values.amount)}
              >
                {(formik) => {
                  const amountError = fieldError(formik, "amount")
                  return (
                    <>
                      <Field data-invalid={Boolean(amountError)}>
                        <FieldLabel htmlFor="counted-cash">
                          Counted cash (GHS)
                        </FieldLabel>
                        <Input
                          id="counted-cash"
                          name="amount"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={formik.values.amount}
                          onChange={formik.handleChange}
                          onBlur={formik.handleBlur}
                          aria-invalid={Boolean(amountError)}
                        />
                        <FieldError>{amountError}</FieldError>
                      </Field>
                      <p className="text-xs leading-5 text-muted-foreground">
                        Count the notes and coins in the drawer. Finish or void
                        open orders, and record every payment, before closing.
                      </p>
                      {stockCountRequired &&
                        (stockItems.length ? (
                          <StockCountFields
                            title="Closing stock-take"
                            description="Count what is left of each item and enter what you see. The shift can’t close until every item is counted."
                            items={stockItems}
                            values={closingCounts}
                            onChange={setClosingCounts}
                            idPrefix="closing-stock"
                            placeholder="Count"
                          />
                        ) : sheet ? (
                          <p className="text-xs leading-5 text-muted-foreground">
                            This restaurant counts stock every shift, but no
                            stock items have been added yet. A manager can add
                            them in Inventory.
                          </p>
                        ) : null)}
                      <Button
                        type="submit"
                        disabled={closing || closeBlocked}
                        {...uiAction("shift_close_submitted")}
                      >
                        {closing ? "Closing shift…" : "Close shift"}
                      </Button>
                      {left > 0 && !paymentsBlocked && (
                        <p className="text-sm text-muted-foreground">
                          {left === 1
                            ? "1 stock item left to count."
                            : `${left} stock items left to count.`}
                        </p>
                      )}
                      {paymentsBlocked && (
                        <p className="text-sm text-muted-foreground">
                          Resolve the orders in “Payments needing attention”
                          before closing. Refresh payments if the status has
                          changed.
                        </p>
                      )}
                    </>
                  )
                }}
              </Form>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                A cashier or kitchen staff member closes this shift.
              </p>
            )}
          </section>
        )}
        {!loading && !error && shift && (
          <ShiftPayments
            check={check}
            loading={closure.loading}
            error={Boolean(closure.error)}
            canRecord={hasPermission(profile, "PAYMENTS_RECORD")}
            onRefresh={closure.refetch}
          />
        )}
        {!loading && !error && !shift && canManage && (
          <section className="rounded-xl border border-border/70 bg-card p-5">
            <h2 className="text-lg font-semibold tracking-[-0.025em]">
              Open a shift
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Enter the cash already in the drawer. Sales for this sitting are
              tracked against that float.
            </p>
            <Form
              className="mt-5 space-y-4"
              initialValues={{ amount: "0.00" }}
              validationSchema={moneySchema}
              onSubmit={(values) => submitOpen(values.amount)}
            >
              {(formik) => {
                const amountError = fieldError(formik, "amount")
                return (
                  <>
                    <Field data-invalid={Boolean(amountError)}>
                      <FieldLabel htmlFor="opening-float">
                        Opening float (GHS)
                      </FieldLabel>
                      <Input
                        id="opening-float"
                        name="amount"
                        inputMode="decimal"
                        value={formik.values.amount}
                        onChange={formik.handleChange}
                        onBlur={formik.handleBlur}
                        aria-invalid={Boolean(amountError)}
                      />
                      <FieldError>{amountError}</FieldError>
                    </Field>
                    {stockTake && stockItems.length > 0 && (
                      <StockCountFields
                        title="Opening stock"
                        description="Carried forward from the last count. Change any line that doesn’t match what’s on the shelf."
                        items={stockItems}
                        values={openingDraft}
                        onChange={setOpeningCounts}
                        idPrefix="opening-stock"
                      />
                    )}
                    <Button
                      type="submit"
                      disabled={opening}
                      {...uiAction("shift_open_submitted")}
                    >
                      {opening ? "Opening shift…" : "Open shift"}
                    </Button>
                  </>
                )
              }}
            </Form>
          </section>
        )}
        {closed && !shift && (
          <section className="rounded-xl border border-border/70 bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold tracking-[-0.025em]">
                Last close
              </h2>
              <StatusBadge
                tone={closed.varianceFlagged ? "destructive" : "success"}
              >
                {closed.varianceFlagged ? "Variance flagged" : "Balanced"}
              </StatusBadge>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <CashRow label="Expected cash" amount={closed.expectedCash} />
              <CashRow label="Counted cash" amount={closed.countedCash} />
              <CashRow label="Variance" amount={closed.variance} />
            </dl>
          </section>
        )}
      </div>
      {actionError && (
        <p className="mt-4 text-sm text-destructive" role="alert">
          {actionError}
        </p>
      )}
    </SectionPage>
  )
}

function CashRow({ label, amount }: { label: string; amount: number | null }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">
        {amount == null ? "—" : formatMoney(amount)}
      </dd>
    </div>
  )
}
