import { useEffect, useRef, useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { MY_BRANCHES } from "@/features/brands/model"
import { mutationMessage } from "@/features/menu/model"
import { PLAN_ACCESS } from "@/lib/plan-access"
import {
  BillingContact,
  CancelPlan,
  CurrentPlan,
  InvoiceHistory,
  PaymentMethod,
} from "./billing-sections"
import type { Notice } from "./billing-sections"
import { ChoosePlan } from "./choose-plan"
import {
  fill,
  INVOICE_FIELDS,
  MY_SUBSCRIPTION,
  SUBSCRIPTION_FIELDS,
} from "./model"
import type { Invoice, Plan, Subscription } from "./model"

const PLANS: TypedDocumentNode<{ subscriptionPlans: Plan[] }> = gql`
  query SubscriptionPlans {
    subscriptionPlans {
      id
      name
      description
      disabledFeatures
      prices {
        interval
        amount
      }
    }
  }
`

const INVOICES: TypedDocumentNode<{
  mySubscription: { id: string; invoices: Invoice[] } | null
}> = gql`
  query SubscriptionInvoices {
    mySubscription {
      id
      invoices(limit: 24) { ${INVOICE_FIELDS} }
    }
  }
`

type Checkout = { authorizationUrl: string } | null

const CHOOSE_PLAN: TypedDocumentNode<
  { chooseSubscriptionPlan: Checkout },
  { planId: string; interval: string; email: string | null }
> = gql`
  mutation ChooseSubscriptionPlan(
    $planId: ID!
    $interval: String!
    $email: String
  ) {
    chooseSubscriptionPlan(
      planId: $planId
      interval: $interval
      email: $email
    ) {
      authorizationUrl
    }
  }
`

const PAY: TypedDocumentNode<{ paySubscription: Checkout }> = gql`
  mutation PaySubscription {
    paySubscription {
      authorizationUrl
    }
  }
`

const SAVE_CARD: TypedDocumentNode<
  { saveSubscriptionCard: { authorizationUrl: string } },
  { email: string | null }
> = gql`
  mutation SaveSubscriptionCard($email: String) {
    saveSubscriptionCard(email: $email) {
      authorizationUrl
    }
  }
`

const CONFIRM: TypedDocumentNode<
  { confirmSubscriptionPayment: Subscription },
  { reference: string }
> = gql`
  mutation ConfirmSubscriptionPayment($reference: String!) {
    confirmSubscriptionPayment(reference: $reference) { ${SUBSCRIPTION_FIELDS} }
  }
`

const CANCEL: TypedDocumentNode<{ cancelSubscription: Subscription }> = gql`
  mutation CancelSubscription {
    cancelSubscription { ${SUBSCRIPTION_FIELDS} }
  }
`

const RESUME: TypedDocumentNode<{ resumeSubscription: Subscription }> = gql`
  mutation ResumeSubscription {
    resumeSubscription { ${SUBSCRIPTION_FIELDS} }
  }
`

const WAITING =
  "Paystack hasn't confirmed this yet. It updates here as soon as they do."

/** Paystack adds these to the address when it sends someone back. */
function takeReference() {
  const url = new URL(window.location.href)
  const reference = url.searchParams.get("reference")
  if (!reference) return null
  url.searchParams.delete("reference")
  url.searchParams.delete("trxref")
  window.history.replaceState(window.history.state, "", url)
  return reference
}

function confirmedText({ status, card }: Subscription) {
  if (status === "ACTIVE") return "Payment received. Your plan is active."
  if (status === "TRIAL" && card)
    return "Your card is saved. We'll charge it when your trial ends."
  return WAITING
}

export function SubscriptionPanel({ canManage }: { canManage: boolean }) {
  const { t } = useLanguage()
  const [notice, setNotice] = useState<Notice | null>(null)
  const { data, loading, error, refetch } = useQuery(MY_SUBSCRIPTION, {
    skip: !canManage,
    fetchPolicy: "cache-and-network",
  })
  const brand = useQuery(MY_BRANCHES, { skip: !canManage }).data?.myBrand
  const plans = useQuery(PLANS, { skip: !canManage })
  const invoices = useQuery(INVOICES, {
    skip: !canManage,
    fetchPolicy: "cache-and-network",
  })
  const after = { refetchQueries: [MY_SUBSCRIPTION, INVOICES, PLAN_ACCESS] }
  const [choose, choosing] = useMutation(CHOOSE_PLAN, after)
  const [pay, paying] = useMutation(PAY, after)
  const [saveCard, savingCard] = useMutation(SAVE_CARD)
  const [confirm] = useMutation(CONFIRM, after)
  const [cancel, cancelling] = useMutation(CANCEL, after)
  const [resume, resuming] = useMutation(RESUME, after)
  const checked = useRef(false)

  useEffect(() => {
    if (!canManage || checked.current) return
    checked.current = true
    const reference = takeReference()
    if (!reference) return
    setNotice({ text: "Checking your payment with Paystack…" })
    confirm({ variables: { reference } })
      .then((result) => {
        const subscription = result.data?.confirmSubscriptionPayment
        setNotice({
          text: subscription ? confirmedText(subscription) : WAITING,
        })
      })
      .catch((failure: unknown) =>
        setNotice({ error: true, text: mutationMessage(failure, WAITING) })
      )
  }, [canManage, confirm])

  /** Runs an action, going to Paystack when it answers with a page to pay on. */
  async function run(
    action: () => Promise<Checkout | undefined>,
    done: string,
    failed: string
  ) {
    setNotice(null)
    try {
      const checkout = await action()
      if (checkout) window.location.assign(checkout.authorizationUrl)
      else setNotice({ text: done })
    } catch (failure) {
      setNotice({ error: true, text: mutationMessage(failure, failed) })
    }
  }

  if (!canManage)
    return (
      <EmptyState
        title="Only people who manage settings can see billing."
        description="Ask the owner if you need to change the plan."
        action={null}
      />
    )
  if (brand && !brand.paysHere)
    return (
      <EmptyState
        title={fill(t("{brand} pays for this branch."), { brand: brand.name })}
        description={fill(t("The plan and bills are managed at {branch}."), {
          branch: brand.payingBranchName,
        })}
        action={null}
      />
    )
  if (loading && !data) return <LoadingState label="subscription" />
  if (error && !data)
    return (
      <ErrorState
        title="Couldn’t load the subscription."
        onRetry={() => refetch()}
      />
    )

  const subscription = data?.mySubscription ?? null
  const live =
    subscription?.billedByOvaal && subscription.status !== "CANCELLED"
      ? subscription
      : null
  const busy = [choosing, paying, savingCard, cancelling, resuming].some(
    (state) => state.loading
  )
  const onSale = plans.data?.subscriptionPlans ?? []

  return (
    <div className="min-w-0">
      {notice && (
        <p
          role={notice.error ? "alert" : "status"}
          className={`mt-5 rounded-md p-3 text-sm ${notice.error ? "bg-destructive/10 text-destructive" : "bg-info text-info-foreground"}`}
        >
          {t(notice.text)}
        </p>
      )}
      <CurrentPlan
        subscription={subscription}
        busy={busy}
        onPay={() =>
          void run(
            async () => (await pay()).data?.paySubscription,
            "Your credit covered this payment.",
            "Could not open Paystack."
          )
        }
        onResume={() =>
          void run(
            async () => {
              await resume()
              return undefined
            },
            "Done. Your plan stays as it is.",
            "Could not undo this change."
          )
        }
      />
      {live && (
        <PaymentMethod
          card={live.card}
          busy={busy}
          onSaveCard={() =>
            void run(
              async () =>
                (await saveCard({ variables: { email: null } })).data
                  ?.saveSubscriptionCard,
              "Your card is saved.",
              "Could not open Paystack."
            )
          }
        />
      )}
      {subscription && <BillingContact subscription={subscription} />}
      {onSale.length > 0 && (
        <ChoosePlan
          key={subscription?.id ?? "new"}
          plans={onSale}
          subscription={subscription}
          busy={busy}
          onChoose={(variables) =>
            void run(
              async () =>
                (await choose({ variables })).data?.chooseSubscriptionPlan,
              "Your plan is updated.",
              "Could not change your plan."
            )
          }
        />
      )}
      {plans.data && onSale.length === 0 && (
        <EmptyState
          title="No plans are on sale yet."
          description="Contact Ovaal to set up your plan."
          action={null}
        />
      )}
      <InvoiceHistory rows={invoices.data?.mySubscription?.invoices ?? []} />
      {live && !live.cancelAtPeriodEnd && (
        <CancelPlan
          subscription={live}
          busy={busy}
          onCancel={() =>
            void run(
              async () => {
                await cancel()
                return undefined
              },
              "Your plan is cancelled.",
              "Could not cancel your plan."
            )
          }
        />
      )}
    </div>
  )
}
