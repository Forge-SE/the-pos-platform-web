import { useState } from "react"
import type { ReactNode } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import { CreditCardIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import {
  fill,
  formatDay,
  INTERVAL_UNIT,
  PAID_VIA,
  priceLabel,
  STATUS_LABEL,
  STATUS_TONE,
  SUBSCRIPTION_FIELDS,
} from "./model"
import type { Invoice, Subscription } from "./model"

export type Notice = { text: string; error?: boolean }

const UPDATE_CONTACT: TypedDocumentNode<
  { updateBillingContact: Subscription },
  { email: string; phone: string | null }
> = gql`
  mutation UpdateBillingContact($email: String!, $phone: String) {
    updateBillingContact(email: $email, phone: $phone) { ${SUBSCRIPTION_FIELDS} }
  }
`

export function BillingSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const { t } = useLanguage()
  return (
    <section className="border-t border-dashed border-border/70 py-6">
      <h3 className="text-sm font-medium">{t(title)}</h3>
      {children}
    </section>
  )
}

/** One sentence on where the restaurant stands. */
export function statusSentence(subscription: Subscription, now = Date.now()) {
  const { status, card, graceEndsAt, cancelAtPeriodEnd, pendingPlan } =
    subscription
  if (!subscription.billedByOvaal && status !== "PENDING")
    return "Your plan renews through Paystack."
  if (status === "CANCELLED")
    return "Your plan has ended. You can still take orders and cash. Choose a plan to turn the rest back on."
  if (status === "PAST_DUE")
    return graceEndsAt && Date.parse(graceEndsAt) <= now
      ? "Your plan's features are off until this is paid. You can still take orders and cash."
      : "Pay by {grace} to keep your plan's features on."
  if (status === "PENDING") return "Your plan starts when this is paid."
  if (cancelAtPeriodEnd) return "Your plan ends on {next} and won't renew."
  if (pendingPlan)
    return "You move to {pending} on {next}. Until then nothing changes."
  if (status === "TRIAL") {
    if (subscription.price === 0) return "Your free trial ends on {next}."
    return card
      ? "Your free trial ends on {next}. We'll charge your card then."
      : "Your free trial ends on {next}. Save a card to carry on without a break, or we'll send you a payment link."
  }
  if (subscription.price === 0) return "Renews on {next}. Nothing to pay."
  return card
    ? "Renews on {next}. We'll charge your card."
    : "Renews on {next}. We'll send you a payment link."
}

export function CurrentPlan({
  subscription,
  busy,
  onPay,
  onResume,
}: {
  subscription: Subscription | null
  busy: boolean
  onPay: () => void
  onResume: () => void
}) {
  const { t, locale } = useLanguage()
  if (!subscription)
    return (
      <div className="py-6">
        <p className="text-lg font-semibold tracking-[-0.025em]">
          {t("No plan yet")}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Choose a plan below to get started.")}
        </p>
      </div>
    )
  const { customPrice, openInvoice, status } = subscription
  const owes =
    subscription.billedByOvaal &&
    (openInvoice != null || status === "PENDING" || status === "PAST_DUE")
  const undoable =
    status !== "CANCELLED" &&
    (subscription.cancelAtPeriodEnd || subscription.pendingPlan != null)
  return (
    <div className="py-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-lg font-semibold tracking-[-0.025em]">
            {subscription.plan.name}
          </p>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {priceLabel(subscription.price, t("Free"))} /{" "}
            {t(INTERVAL_UNIT[subscription.interval])}
          </p>
          {subscription.branchCount > 1 && (
            <p className="mt-1 text-sm text-muted-foreground tabular-nums">
              {fill(t("{count} branches at {price} each"), {
                count: String(subscription.branchCount),
                price: priceLabel(subscription.pricePerBranch, t("Free")),
              })}
            </p>
          )}
          {customPrice && (
            <p className="mt-1 text-sm text-muted-foreground">
              {customPrice.endsAt
                ? fill(t("Your agreed price until {date}, then {standard}."), {
                    date: formatDay(customPrice.endsAt, locale),
                    standard: formatMoney(subscription.standardPrice),
                  })
                : t("Your agreed price.")}
            </p>
          )}
        </div>
        <StatusBadge tone={STATUS_TONE[status]}>
          {STATUS_LABEL[status]}
        </StatusBadge>
      </div>
      <p className="mt-4 max-w-prose text-sm leading-6">
        {fill(t(statusSentence(subscription)), {
          next: formatDay(subscription.nextPaymentAt, locale),
          grace: formatDay(subscription.graceEndsAt, locale),
          pending: subscription.pendingPlan?.name ?? "",
        })}
      </p>
      {subscription.creditBalance > 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          {fill(t("You have {amount} in credit for your next payment."), {
            amount: formatMoney(subscription.creditBalance),
          })}
        </p>
      )}
      {(owes || undoable) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {owes && (
            <Button size="lg" disabled={busy} onClick={onPay}>
              {fill(t("Pay {amount}"), {
                amount: formatMoney(openInvoice?.amount ?? subscription.price),
              })}
            </Button>
          )}
          {undoable && (
            <Button variant="outline" disabled={busy} onClick={onResume}>
              {t(
                subscription.cancelAtPeriodEnd
                  ? "Keep my plan"
                  : "Stay on my current plan"
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export function PaymentMethod({
  card,
  busy,
  onSaveCard,
}: {
  card: Subscription["card"]
  busy: boolean
  onSaveCard: () => void
}) {
  const { t } = useLanguage()
  return (
    <BillingSection title="How you pay">
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 text-sm">
          <CreditCardIcon
            aria-hidden
            className="size-5 shrink-0 text-muted-foreground"
          />
          {card ? (
            <span>
              <span className="font-medium capitalize">
                {card.brand ?? t("Card")}
              </span>{" "}
              •••• {card.last4}
              {card.expMonth && card.expYear && (
                <span className="text-muted-foreground">
                  {" "}
                  · {card.expMonth}/{card.expYear.slice(-2)}
                </span>
              )}
            </span>
          ) : (
            <span>{t("A payment link by email and text")}</span>
          )}
        </div>
        <Button variant="outline" disabled={busy} onClick={onSaveCard}>
          {t(card ? "Change card" : "Save a card")}
        </Button>
      </div>
      <p className="mt-3 max-w-prose text-xs leading-5 text-muted-foreground">
        {t(
          "Paystack takes GHS 1 to check a new card. It comes off your next payment. Mobile money can't be charged automatically, so we send a link each time."
        )}
      </p>
    </BillingSection>
  )
}

export function BillingContact({
  subscription,
}: {
  subscription: Subscription
}) {
  const { t } = useLanguage()
  const [email, setEmail] = useState(subscription.billingEmail ?? "")
  const [phone, setPhone] = useState(subscription.billingPhone ?? "")
  const [note, setNote] = useState<Notice | null>(null)
  const [save, { loading }] = useMutation(UPDATE_CONTACT)
  const changed =
    email.trim() !== (subscription.billingEmail ?? "") ||
    phone.trim() !== (subscription.billingPhone ?? "")
  return (
    <BillingSection title="Where we send bills">
      <form
        className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault()
          setNote(null)
          save({
            variables: { email: email.trim(), phone: phone.trim() || null },
          })
            .then(() => setNote({ text: "Saved." }))
            .catch((failure: unknown) =>
              setNote({
                error: true,
                text: mutationMessage(failure, "Could not save this."),
              })
            )
        }}
      >
        <Field>
          <FieldLabel htmlFor="billing-email">{t("Email")}</FieldLabel>
          <Input
            id="billing-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="billing-phone">
            {t("Phone for texts (optional)")}
          </FieldLabel>
          <Input
            id="billing-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </Field>
        <Button type="submit" variant="outline" disabled={!changed || loading}>
          {t(loading ? "Saving…" : "Save")}
        </Button>
      </form>
      {note && (
        <p
          role={note.error ? "alert" : "status"}
          className={`mt-2 text-xs ${note.error ? "text-destructive" : "text-muted-foreground"}`}
        >
          {t(note.text)}
        </p>
      )}
    </BillingSection>
  )
}

export function InvoiceHistory({ rows }: { rows: Invoice[] }) {
  const { t, locale } = useLanguage()
  const shown = rows.filter((row) => row.status !== "VOID")
  if (shown.length === 0) return null
  return (
    <BillingSection title="Payments">
      <ul className="mt-2 divide-y divide-border/70">
        {shown.map((row) => (
          <li
            key={row.id}
            className="flex items-start justify-between gap-4 py-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-medium">
                {row.planName}{" "}
                <span className="font-normal text-muted-foreground">
                  #{row.number}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {row.status === "PAID"
                  ? `${formatDay(row.periodStart, locale)} – ${formatDay(row.periodEnd, locale)}`
                  : fill(t("Due {date}"), {
                      date: formatDay(row.dueAt, locale),
                    })}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-medium tabular-nums">
                {formatMoney(row.amount)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {row.status === "PAID"
                  ? `${formatDay(row.paidAt, locale)} · ${t(PAID_VIA[row.paidVia ?? ""] ?? "Paid")}`
                  : t("Not paid")}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </BillingSection>
  )
}

export function CancelPlan({
  subscription,
  busy,
  onCancel,
}: {
  subscription: Subscription
  busy: boolean
  onCancel: () => void
}) {
  const { t, locale } = useLanguage()
  const [asking, setAsking] = useState(false)
  const paidAhead =
    subscription.status === "ACTIVE" || subscription.status === "TRIAL"
  return (
    <BillingSection title="Cancel plan">
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        {fill(
          t(
            paidAhead
              ? "Your plan stays on until {date}. After that you can still take orders and cash."
              : "Your plan ends straight away. You can still take orders and cash."
          ),
          { date: formatDay(subscription.nextPaymentAt, locale) }
        )}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {asking ? (
          <>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                setAsking(false)
                onCancel()
              }}
            >
              {t("Yes, cancel my plan")}
            </Button>
            <Button variant="outline" onClick={() => setAsking(false)}>
              {t("Keep my plan")}
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setAsking(true)}>
            {t("Cancel plan")}
          </Button>
        )}
      </div>
    </BillingSection>
  )
}
