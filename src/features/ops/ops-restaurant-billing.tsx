import { useState } from "react"
import type { ReactNode } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { Switch } from "@/components/ui/switch"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import {
  customPriceInput,
  CustomPriceFields,
  NO_CUSTOM_PRICE,
  OpsAssignPlan,
} from "@/features/ops/ops-assign-plan"
import type { CustomPriceDraft } from "@/features/ops/ops-assign-plan"
import {
  CANCEL_SUBSCRIPTION,
  endOfDay,
  OPS_RESTAURANT_BILLING,
  RECORD_PAYMENT,
  RESUME_SUBSCRIPTION,
  RETRY_CHARGE,
  SEND_PAYMENT_LINK,
  SET_CUSTOM_PRICE,
  SET_NEXT_PAYMENT,
  SET_RESTAURANT_FEATURE,
  toDateInput,
  useOpsAdmin,
} from "@/features/ops/ops-billing-model"
import type {
  ChargeOutcome,
  OpsInvoice,
  OpsSubscription,
  RestaurantFeature,
} from "@/features/ops/ops-billing-model"
import { OpsModal } from "@/features/ops/ops-overlays"
import { useOpsAuthError } from "@/features/ops/use-ops-auth-error"
import { FEATURE_COPY } from "@/features/subscriptions/feature-catalogue"
import {
  formatDay,
  INTERVAL_UNIT,
  PAID_VIA,
  priceLabel,
  STATUS_LABEL,
  STATUS_TONE,
} from "@/features/subscriptions/model"
import { opsAuthContext } from "@/lib/ops-token"

const CHARGE_RESULT: Record<ChargeOutcome, string> = {
  CHARGED: "The card was charged.",
  FAILED: "The card was declined.",
  UNCLEAR:
    "Paystack hasn't said yet whether this worked. It updates here once it does.",
  SKIPPED: "Nothing was charged. Another payment may already be going through.",
}

type Dialog = "plan" | "price" | "date" | "record" | "cancel" | null

export function OpsRestaurantBilling({
  restaurant,
}: {
  restaurant: { id: string; name: string }
}) {
  const admin = useOpsAdmin()
  const context = opsAuthContext()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>()
  const { data, loading, error, refetch } = useQuery(OPS_RESTAURANT_BILLING, {
    variables: { restaurantId: restaurant.id },
    context,
    fetchPolicy: "cache-and-network",
  })
  useOpsAuthError(error)
  const [setPrice, pricing] = useMutation(SET_CUSTOM_PRICE, { context })
  const [setDate, dating] = useMutation(SET_NEXT_PAYMENT, { context })
  const [record, recording] = useMutation(RECORD_PAYMENT, { context })
  const [cancel, cancelling] = useMutation(CANCEL_SUBSCRIPTION, { context })
  const [resume, resuming] = useMutation(RESUME_SUBSCRIPTION, { context })
  const [sendLink, sending] = useMutation(SEND_PAYMENT_LINK, { context })
  const [retry, retrying] = useMutation(RETRY_CHARGE, { context })
  const busy = [
    pricing,
    dating,
    recording,
    cancelling,
    resuming,
    sending,
    retrying,
  ].some((state) => state.loading)

  /** Runs a change, then reloads. Rethrows so an open dialog can say why. */
  async function change(action: () => Promise<unknown>, done: string) {
    const result = await action()
    setDialog(null)
    setNotice({ text: typeof result === "string" ? result : done })
    await refetch()
  }
  function quick(action: () => Promise<unknown>, done: string) {
    setNotice(undefined)
    change(action, done).catch((failure: unknown) =>
      setNotice({
        error: true,
        text: mutationMessage(failure, "That didn't work. Try again."),
      })
    )
  }

  if (loading && !data) return <LoadingState label="billing" />
  if (error && !data)
    return (
      <ErrorState title="Couldn’t load billing." onRetry={() => refetch()} />
    )

  const subscription = data?.platformRestaurantSubscription ?? null
  const variables = { restaurantId: restaurant.id }
  const managed = subscription?.billedByOvaal ?? false
  const live = managed && subscription?.status !== "CANCELLED"
  const owes =
    subscription?.openInvoice != null ||
    subscription?.status === "PENDING" ||
    subscription?.status === "PAST_DUE"

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role={notice.error ? "alert" : "status"}
          className={`rounded-md p-3 text-sm ${notice.error ? "bg-destructive/10 text-destructive" : "bg-info text-info-foreground"}`}
        >
          {notice.text}
        </p>
      )}
      <Card
        title="Plan"
        action={
          admin && (
            <Button size="sm" onClick={() => setDialog("plan")}>
              {live ? "Change plan" : "Put on a plan"}
            </Button>
          )
        }
      >
        {!subscription ? (
          <p className="text-sm text-muted-foreground">
            Not on a plan. They have every feature and are never charged.
          </p>
        ) : (
          <>
            <PlanFacts subscription={subscription} />
            {!managed && (
              <p className="mt-4 text-sm text-muted-foreground">
                Paystack still runs this subscription. Put them on a plan to
                have Ovaal charge them; that stops the old one.
              </p>
            )}
            {admin && live && (
              <div className="mt-5 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setDialog("price")}
                >
                  {subscription.customPrice
                    ? "Change agreed price"
                    : "Set agreed price"}
                </Button>
                {subscription.customPrice && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      quick(
                        () =>
                          setPrice({
                            variables: { ...variables, input: null },
                          }),
                        "Back on the standard price."
                      )
                    }
                  >
                    Use standard price
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setDialog("date")}
                >
                  Change payment date
                </Button>
                {owes && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      quick(
                        () => sendLink({ variables }),
                        "Payment link sent by email and text."
                      )
                    }
                  >
                    Send payment link
                  </Button>
                )}
                {owes && subscription.card && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      quick(async () => {
                        const result = await retry({ variables })
                        const outcome =
                          result.data?.platformRetrySubscriptionCharge
                        return outcome && CHARGE_RESULT[outcome]
                      }, CHARGE_RESULT.UNCLEAR)
                    }
                  >
                    Retry charge
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setDialog("record")}
                >
                  Record a payment made elsewhere
                </Button>
                {subscription.cancelAtPeriodEnd || subscription.pendingPlan ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      quick(
                        () => resume({ variables }),
                        "Their plan carries on as it is."
                      )
                    }
                  >
                    {subscription.cancelAtPeriodEnd
                      ? "Undo cancellation"
                      : "Undo plan change"}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => setDialog("cancel")}
                  >
                    Cancel plan
                  </Button>
                )}
              </div>
            )}
          </>
        )}
        {!admin && (
          <p className="mt-4 text-xs text-muted-foreground">
            Only ops admins can change plans, prices and features.
          </p>
        )}
      </Card>

      <Card title="Features">
        <FeatureExceptions
          restaurantId={restaurant.id}
          rows={data?.platformRestaurantFeatures ?? []}
          onPlan={managed}
          canEdit={admin}
          onSaved={() => refetch()}
        />
      </Card>

      <Card title="Payments">
        <InvoiceTable rows={subscription?.invoices ?? []} />
      </Card>

      {dialog === "plan" && (
        <OpsAssignPlan
          restaurant={restaurant}
          planId={subscription?.plan.id}
          interval={subscription?.interval}
          email={subscription?.billingEmail}
          phone={subscription?.billingPhone}
          onClose={() => setDialog(null)}
          onSaved={async () => {
            setDialog(null)
            setNotice({ text: "Saved." })
            await refetch()
          }}
        />
      )}
      {dialog === "price" && subscription && (
        <PriceDialog
          subscription={subscription}
          onClose={() => setDialog(null)}
          onSave={(input) =>
            change(
              () => setPrice({ variables: { ...variables, input } }),
              "Agreed price saved. It applies from their next payment."
            )
          }
        />
      )}
      {dialog === "date" && subscription && (
        <DateDialog
          initial={toDateInput(subscription.nextPaymentAt)}
          onClose={() => setDialog(null)}
          onSave={(date) =>
            change(
              () => setDate({ variables: { ...variables, date } }),
              "Payment date changed."
            )
          }
        />
      )}
      {dialog === "record" && subscription && (
        <RecordDialog
          amount={subscription.openInvoice?.amount ?? subscription.price}
          onClose={() => setDialog(null)}
          onSave={(note, paidAt) =>
            change(
              () => record({ variables: { ...variables, note, paidAt } }),
              "Payment recorded."
            )
          }
        />
      )}
      {dialog === "cancel" && subscription && (
        <CancelDialog
          paidUntil={
            subscription.status === "ACTIVE" || subscription.status === "TRIAL"
              ? subscription.nextPaymentAt
              : null
          }
          onClose={() => setDialog(null)}
          onSave={(immediately) =>
            change(
              () => cancel({ variables: { ...variables, immediately } }),
              "Plan cancelled."
            )
          }
        />
      )}
    </div>
  )
}

function Card({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-border/70 bg-card p-5 sm:p-6">
      <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function PlanFacts({ subscription }: { subscription: OpsSubscription }) {
  const { customPrice, card } = subscription
  const facts: Array<[string, ReactNode]> = [
    [
      "Plan",
      <span className="flex flex-wrap items-center gap-2">
        {subscription.plan.name}
        <StatusBadge tone={STATUS_TONE[subscription.status]}>
          {STATUS_LABEL[subscription.status]}
        </StatusBadge>
      </span>,
    ],
    [
      "Price",
      `${priceLabel(subscription.price)} / ${INTERVAL_UNIT[subscription.interval]}${subscription.branchCount > 1 ? ` for ${subscription.branchCount} branches` : ""}`,
    ],
    [
      subscription.cancelAtPeriodEnd ? "Ends" : "Next payment",
      formatDay(subscription.nextPaymentAt),
    ],
    [
      "Pays by",
      card
        ? `${card.brand ?? "Card"} •••• ${card.last4 ?? ""}`
        : "Payment link",
    ],
    ["Billing email", subscription.billingEmail ?? "None"],
    ["Phone for texts", subscription.billingPhone ?? "None"],
  ]
  if (customPrice)
    facts.push([
      "Agreed price",
      `${customPrice.reason}${customPrice.endsAt ? `, until ${formatDay(customPrice.endsAt)}` : ""}. Standard is ${formatMoney(subscription.standardPrice)}.`,
    ])
  if (subscription.creditBalance > 0)
    facts.push(["Credit", formatMoney(subscription.creditBalance)])
  if (subscription.pendingPlan)
    facts.push([
      "Changing to",
      `${subscription.pendingPlan.name} on ${formatDay(subscription.nextPaymentAt)}`,
    ])
  if (subscription.graceEndsAt)
    facts.push(["Features on until", formatDay(subscription.graceEndsAt)])
  return (
    <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 xl:grid-cols-3">
      {facts.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function FeatureExceptions({
  restaurantId,
  rows,
  onPlan,
  canEdit,
  onSaved,
}: {
  restaurantId: string
  rows: RestaurantFeature[]
  /** Without a plan everything is on, so there is no plan to compare with. */
  onPlan: boolean
  canEdit: boolean
  onSaved: () => Promise<unknown>
}) {
  const [editing, setEditing] = useState<RestaurantFeature | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [save, { loading }] = useMutation(SET_RESTAURANT_FEATURE, {
    context: opsAuthContext(),
  })
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Switch a feature here to make this restaurant different from its plan.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <ul className="mt-3 divide-y divide-border/70">
        {rows.map((row) => (
          <li
            key={row.feature}
            className="flex items-center justify-between gap-4 py-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-medium">{FEATURE_COPY[row.feature].label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {row.override ? (
                  <>
                    {row.override.enabled ? "Turned on" : "Turned off"} for this
                    restaurant: {row.override.reason}
                    {row.override.endsAt &&
                      `, until ${formatDay(row.override.endsAt)}`}
                    {row.override.changedByName &&
                      ` (${row.override.changedByName})`}
                    {canEdit && (
                      <>
                        {" · "}
                        <button
                          type="button"
                          disabled={loading}
                          className="underline underline-offset-4"
                          aria-label={`Follow the plan for ${FEATURE_COPY[row.feature].label}`}
                          onClick={() => {
                            setError(null)
                            save({
                              variables: {
                                restaurantId,
                                feature: row.feature,
                                enabled: null,
                              },
                            })
                              .then(onSaved)
                              .catch((failure: unknown) =>
                                setError(
                                  mutationMessage(
                                    failure,
                                    "Could not change this feature."
                                  )
                                )
                              )
                          }}
                        >
                          Follow the plan
                        </button>
                      </>
                    )}
                  </>
                ) : !onPlan ? (
                  "On, as they have no plan"
                ) : row.onPlan === row.enabled ? (
                  row.onPlan ? (
                    "On their plan"
                  ) : (
                    "Not on their plan"
                  )
                ) : (
                  "Off until they pay"
                )}
              </p>
            </div>
            <Switch
              aria-label={FEATURE_COPY[row.feature].label}
              checked={row.enabled}
              disabled={!canEdit || loading}
              onCheckedChange={() => {
                setError(null)
                setEditing(row)
              }}
            />
          </li>
        ))}
      </ul>
      {editing && (
        <ExceptionDialog
          row={editing}
          onClose={() => setEditing(null)}
          onSave={async (reason, endsAt) => {
            await save({
              variables: {
                restaurantId,
                feature: editing.feature,
                enabled: !editing.enabled,
                reason,
                endsAt,
              },
            })
            setEditing(null)
            await onSaved()
          }}
        />
      )}
    </>
  )
}

/** A small form in a dialog that keeps itself open and says why on failure. */
function FormDialog({
  title,
  description,
  save,
  destructive = false,
  onClose,
  onSubmit,
  children,
}: {
  title: string
  description: string
  save: string
  destructive?: boolean
  onClose: () => void
  /** Throw, or return a message, to keep the dialog open. */
  onSubmit: () => Promise<string | void>
  children?: ReactNode
}) {
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  async function submit() {
    setError(null)
    setSaving(true)
    try {
      const problem = await onSubmit()
      if (problem) setError(problem)
    } catch (failure) {
      setError(mutationMessage(failure, "That didn't work. Try again."))
    }
    setSaving(false)
  }
  return (
    <OpsModal
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={saving}
            onClick={() => void submit()}
          >
            {saving ? "Saving…" : save}
          </Button>
        </>
      }
    >
      <div className="mt-4 space-y-4">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {children}
      </div>
    </OpsModal>
  )
}

function ExceptionDialog({
  row,
  onClose,
  onSave,
}: {
  row: RestaurantFeature
  onClose: () => void
  onSave: (reason: string, endsAt: string | null) => Promise<void>
}) {
  const [reason, setReason] = useState("")
  const [endsAt, setEndsAt] = useState("")
  const { label } = FEATURE_COPY[row.feature]
  return (
    <FormDialog
      title={`Turn ${row.enabled ? "off" : "on"} ${label} for this restaurant`}
      description="It applies straight away and stays this way if their plan changes."
      save={row.enabled ? "Turn off" : "Turn on"}
      onClose={onClose}
      onSubmit={async () => {
        if (reason.trim().length < 3)
          return "Say why this restaurant is different."
        await onSave(reason.trim(), endOfDay(endsAt))
      }}
    >
      <Field>
        <FieldLabel htmlFor="exception-reason">Why</FieldLabel>
        <Input
          id="exception-reason"
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="exception-end">Until (optional)</FieldLabel>
        <Input
          id="exception-end"
          type="date"
          value={endsAt}
          onChange={(event) => setEndsAt(event.target.value)}
        />
      </Field>
    </FormDialog>
  )
}

function PriceDialog({
  subscription,
  onClose,
  onSave,
}: {
  subscription: OpsSubscription
  onClose: () => void
  onSave: (input: object) => Promise<void>
}) {
  const current = subscription.customPrice
  const [draft, setDraft] = useState<CustomPriceDraft>(
    current
      ? {
          amount: (current.amount / 100).toFixed(2),
          reason: current.reason,
          endsAt: toDateInput(current.endsAt),
        }
      : NO_CUSTOM_PRICE
  )
  return (
    <FormDialog
      title="Agreed price"
      description={`Standard is ${formatMoney(subscription.standardPrice)} / ${INTERVAL_UNIT[subscription.interval]}. The agreed price replaces it from their next payment.${subscription.branchCount > 1 ? ` Both are for each of the brand's ${subscription.branchCount} branches.` : ""}`}
      save="Save price"
      onClose={onClose}
      onSubmit={async () => {
        const { input, error } = customPriceInput(draft)
        if (!input) return error
        await onSave(input)
      }}
    >
      <CustomPriceFields value={draft} onChange={setDraft} />
    </FormDialog>
  )
}

function DateDialog({
  initial,
  onClose,
  onSave,
}: {
  initial: string
  onClose: () => void
  onSave: (date: string) => Promise<void>
}) {
  const [date, setDate] = useState(initial)
  return (
    <FormDialog
      title="Change payment date"
      description="Nothing is owed until this date, so this also extends a trial or gives more time to pay. A past date makes the payment due now."
      save="Save date"
      onClose={onClose}
      onSubmit={async () => {
        if (!date) return "Choose a date."
        await onSave(date)
      }}
    >
      <Field>
        <FieldLabel htmlFor="payment-date">Next payment</FieldLabel>
        <Input
          id="payment-date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </Field>
    </FormDialog>
  )
}

function RecordDialog({
  amount,
  onClose,
  onSave,
}: {
  amount: number
  onClose: () => void
  onSave: (note: string, paidAt: string | null) => Promise<void>
}) {
  const [note, setNote] = useState("")
  const [paidAt, setPaidAt] = useState("")
  return (
    <FormDialog
      title="Record a payment made elsewhere"
      description={`Only for money Ovaal has already received outside Paystack. It pays ${formatMoney(amount)} for their next period.`}
      save="Record payment"
      onClose={onClose}
      onSubmit={async () => {
        if (note.trim().length < 3) return "Say how this was paid."
        await onSave(note.trim(), paidAt || null)
      }}
    >
      <Field>
        <FieldLabel htmlFor="payment-note">How it was paid</FieldLabel>
        <Input
          id="payment-note"
          maxLength={300}
          placeholder="e.g. Bank transfer, ref 4471"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="payment-paid-at">Date (today if empty)</FieldLabel>
        <Input
          id="payment-paid-at"
          type="date"
          value={paidAt}
          onChange={(event) => setPaidAt(event.target.value)}
        />
      </Field>
    </FormDialog>
  )
}

function CancelDialog({
  paidUntil,
  onClose,
  onSave,
}: {
  /** When what they have already runs out, if they are paid up or on trial. */
  paidUntil: string | null
  onClose: () => void
  onSave: (immediately: boolean) => Promise<void>
}) {
  const [now, setNow] = useState(paidUntil === null)
  return (
    <FormDialog
      title="Cancel plan"
      description={
        now
          ? "Their plan's features go off now. They can still take orders and cash."
          : `They keep their plan until ${formatDay(paidUntil)} and aren't charged again.`
      }
      save="Cancel plan"
      destructive
      onClose={onClose}
      onSubmit={() => onSave(now)}
    >
      {paidUntil && (
        <label className="flex items-center gap-2 text-sm">
          <Switch
            aria-label="End it now"
            checked={now}
            onCheckedChange={setNow}
          />
          End it now instead
        </label>
      )}
    </FormDialog>
  )
}

function InvoiceTable({ rows }: { rows: OpsInvoice[] }) {
  if (rows.length === 0)
    return (
      <EmptyState
        className="min-h-40"
        title="No payments yet."
        description="Each payment appears here once it is due."
        action={null}
      />
    )
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-border/70">
            <th className="py-2 pr-4 font-medium">Invoice</th>
            <th className="py-2 pr-4 font-medium">Due</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-border/70 align-top">
              <td className="py-3 pr-4">
                #{row.number}{" "}
                <span className="text-muted-foreground">{row.planName}</span>
              </td>
              <td className="py-3 pr-4 whitespace-nowrap">
                {formatDay(row.dueAt)}
              </td>
              <td className="py-3 pr-4">
                {row.status === "PAID" ? (
                  <>
                    Paid {formatDay(row.paidAt)} ·{" "}
                    {PAID_VIA[row.paidVia ?? ""] ?? "Paystack"}
                    {row.paymentNote && (
                      <span className="block text-xs text-muted-foreground">
                        {row.paymentNote}
                      </span>
                    )}
                  </>
                ) : row.status === "VOID" ? (
                  <span className="text-muted-foreground">Replaced</span>
                ) : (
                  <>
                    Not paid
                    {row.attemptCount > 0 && (
                      <span className="block text-xs text-muted-foreground">
                        Card tried {row.attemptCount}{" "}
                        {row.attemptCount === 1 ? "time" : "times"}
                        {row.nextAttemptAt &&
                          `, again ${formatDay(row.nextAttemptAt)}`}
                      </span>
                    )}
                  </>
                )}
              </td>
              <td className="py-3 text-right whitespace-nowrap tabular-nums">
                {formatMoney(row.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
