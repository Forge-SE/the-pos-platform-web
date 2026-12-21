import { useState } from "react"
import type { ReactNode } from "react"
import { CheckIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { formatMoney } from "@/features/menu/model"
import { FEATURES } from "@/lib/plan-access"
import { BillingSection } from "./billing-sections"
import { FEATURE_COPY } from "./feature-catalogue"
import { INTERVAL_LABEL, INTERVAL_UNIT, INTERVALS } from "./model"
import type { BillingInterval, Plan, Subscription } from "./model"

export function ChoosePlan({
  plans,
  subscription,
  busy,
  onChoose,
}: {
  plans: Plan[]
  subscription: Subscription | null
  busy: boolean
  onChoose: (choice: {
    planId: string
    interval: BillingInterval
    email: string | null
  }) => void
}) {
  const { t } = useLanguage()
  const sold = INTERVALS.filter((interval) =>
    plans.some((plan) =>
      plan.prices.some((price) => price.interval === interval)
    )
  )
  const [interval, setBillingInterval] = useState<BillingInterval>(
    subscription && sold.includes(subscription.interval)
      ? subscription.interval
      : (sold[0] ?? "monthly")
  )
  const [email, setEmail] = useState("")
  const needsEmail = !subscription?.billingEmail
  const live =
    subscription?.billedByOvaal && subscription.status !== "CANCELLED"
      ? subscription
      : null

  if (live?.customPrice)
    return (
      <BillingSection title="Change plan">
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Your price was agreed with Ovaal. Contact us to change plan.")}
        </p>
      </BillingSection>
    )
  return (
    <BillingSection title={live ? "Change plan" : "Choose a plan"}>
      {sold.length > 1 && (
        <div
          role="group"
          aria-label={t("How often you pay")}
          className="mt-3 inline-flex rounded-lg border border-border/70 bg-muted/50 p-1"
        >
          {sold.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={interval === value}
              onClick={() => setBillingInterval(value)}
              className="h-9 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
            >
              {t(INTERVAL_LABEL[value])}
            </button>
          ))}
        </div>
      )}
      {needsEmail && (
        <Field className="mt-4 max-w-sm">
          <FieldLabel htmlFor="plan-email">{t("Billing email")}</FieldLabel>
          <Input
            id="plan-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="owner@restaurant.com"
          />
        </Field>
      )}
      <ul className="mt-4 grid gap-3">
        {plans.map((plan) => {
          const price = plan.prices.find((row) => row.interval === interval)
          if (!price) return null
          const current =
            live?.plan.id === plan.id && live.interval === interval
          return (
            <li
              key={plan.id}
              className={`rounded-xl border p-4 ${current ? "border-secondary bg-secondary/5" : "border-border/70"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{plan.name}</p>
                  {plan.description && (
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {plan.description}
                    </p>
                  )}
                  <p className="mt-1 text-sm font-medium tabular-nums">
                    {formatMoney(price.amount)}{" "}
                    <span className="font-normal text-muted-foreground">
                      / {t(INTERVAL_UNIT[interval])}
                    </span>
                  </p>
                </div>
                {current ? (
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("Your plan")}
                  </span>
                ) : (
                  <Button
                    variant="outline"
                    disabled={busy || (needsEmail && !email.trim())}
                    aria-label={`${t("Choose")} ${plan.name}`}
                    onClick={() =>
                      onChoose({
                        planId: plan.id,
                        interval,
                        email: needsEmail ? email.trim() : null,
                      })
                    }
                  >
                    {t("Choose")}
                  </Button>
                )}
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                <Included>{t("Orders, kitchen, cash and shifts")}</Included>
                {FEATURES.filter(
                  (feature) => !plan.disabledFeatures.includes(feature)
                ).map((feature) => (
                  <Included key={feature}>
                    {t(FEATURE_COPY[feature].label)}
                  </Included>
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
      {live?.status === "ACTIVE" && (
        <p className="mt-3 max-w-prose text-xs leading-5 text-muted-foreground">
          {t(
            "Moving up starts today, less what's left of your current plan. Moving down starts at your next payment."
          )}
        </p>
      )}
    </BillingSection>
  )
}

function Included({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <CheckIcon aria-hidden className="size-3.5 text-secondary" />
      {children}
    </li>
  )
}
