import { useState } from "react"
import { useMutation } from "@apollo/client/react"
import * as Yup from "yup"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import Form, { fieldError } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { cedisToPesewas, mutationMessage } from "@/features/menu/model"
import {
  CREATE_PLAN,
  FEATURE_PRESETS,
  UPDATE_PLAN,
} from "@/features/ops/ops-billing-model"
import type { OpsPlan } from "@/features/ops/ops-billing-model"
import { OpsModal } from "@/features/ops/ops-overlays"
import { FEATURE_COPY } from "@/features/subscriptions/feature-catalogue"
import { INTERVAL_LABEL, INTERVALS } from "@/features/subscriptions/model"
import { opsAuthContext } from "@/lib/ops-token"
import { FEATURES } from "@/lib/plan-access"
import type { PlanFeature } from "@/lib/plan-access"

const price = Yup.string()
  .trim()
  .test("cedis", "Enter a price in cedis, or leave it empty.", (value) => {
    if (!value) return true
    const amount = cedisToPesewas(value)
    return amount != null && amount > 0
  })

const planSchema = Yup.object({
  name: Yup.string()
    .trim()
    .min(2, "Enter a plan name.")
    .required("Enter a plan name."),
  description: Yup.string(),
  monthly: price.test(
    "one-price",
    "Enter at least one price.",
    (value, { parent }) =>
      Boolean(
        value?.trim() || parent.quarterly?.trim() || parent.annually?.trim()
      )
  ),
  quarterly: price,
  annually: price,
})

export function OpsPlanForm({
  plan,
  onClose,
  onSaved,
}: {
  /** Leave out to add a new plan. */
  plan?: OpsPlan
  onClose: () => void
  onSaved: () => Promise<unknown>
}) {
  const [formError, setFormError] = useState<string | null>(null)
  const [create, { loading: creating }] = useMutation(CREATE_PLAN, {
    context: opsAuthContext(),
  })
  const [update, { loading: updating }] = useMutation(UPDATE_PLAN, {
    context: opsAuthContext(),
  })
  const saving = creating || updating
  const cedis = (interval: (typeof INTERVALS)[number]) => {
    const row = plan?.prices.find((entry) => entry.interval === interval)
    return row ? (row.amount / 100).toFixed(2) : ""
  }

  return (
    <OpsModal
      wide
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={plan ? `Edit ${plan.name}` : "Add plan"}
      description={
        plan
          ? "New prices are for new sign-ups. Restaurants already on this plan keep their price until you move them."
          : "Set the standard price for each way of paying. Leave one empty if you don't sell it."
      }
      footer={
        <>
          <Button variant="outline" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="subscription-plan" disabled={saving}>
            {saving ? "Saving…" : "Save plan"}
          </Button>
        </>
      }
    >
      <Form
        id="subscription-plan"
        className="mt-5 space-y-5"
        initialValues={{
          name: plan?.name ?? "",
          description: plan?.description ?? "",
          monthly: cedis("monthly"),
          quarterly: cedis("quarterly"),
          annually: cedis("annually"),
          active: plan?.active ?? true,
          isTrialPlan: plan?.isTrialPlan ?? false,
          disabledFeatures: plan?.disabledFeatures ?? ([] as PlanFeature[]),
        }}
        validationSchema={planSchema}
        onSubmit={async (values) => {
          const input = {
            name: values.name.trim(),
            description: values.description.trim() || null,
            prices: INTERVALS.flatMap((interval) => {
              const amount = cedisToPesewas(values[interval])
              return values[interval].trim() && amount
                ? [{ interval, amount }]
                : []
            }),
            active: values.active,
            isTrialPlan: values.isTrialPlan,
            disabledFeatures: values.disabledFeatures,
          }
          try {
            setFormError(null)
            if (plan) await update({ variables: { id: plan.id, input } })
            else await create({ variables: { input } })
            await onSaved()
          } catch (failure) {
            setFormError(mutationMessage(failure, "Could not save this plan."))
          }
        }}
      >
        {(formik) => (
          <>
            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}
            <Field data-invalid={Boolean(fieldError(formik, "name"))}>
              <FieldLabel htmlFor="plan-name">Name</FieldLabel>
              <Input
                id="plan-name"
                name="name"
                value={formik.values.name}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
              />
              <FieldError>{fieldError(formik, "name")}</FieldError>
            </Field>
            <Field>
              <FieldLabel htmlFor="plan-description">Description</FieldLabel>
              <Textarea
                id="plan-description"
                name="description"
                value={formik.values.description}
                onChange={formik.handleChange}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              {INTERVALS.map((interval) => (
                <Field
                  key={interval}
                  data-invalid={Boolean(fieldError(formik, interval))}
                >
                  <FieldLabel htmlFor={`plan-${interval}`}>
                    {INTERVAL_LABEL[interval]} price (GHS)
                  </FieldLabel>
                  <Input
                    id={`plan-${interval}`}
                    name={interval}
                    inputMode="decimal"
                    placeholder="Not sold"
                    value={formik.values[interval]}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                  />
                  <FieldError>{fieldError(formik, interval)}</FieldError>
                </Field>
              ))}
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Features</legend>
              {!plan && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  Start from
                  {FEATURE_PRESETS.map((preset) => (
                    <Button
                      key={preset.label}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void formik.setFieldValue(
                          "disabledFeatures",
                          preset.disabled
                        )
                      }
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
              )}
              <div className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {FEATURES.map((feature) => {
                  const off = formik.values.disabledFeatures.includes(feature)
                  return (
                    <label
                      key={feature}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      {FEATURE_COPY[feature].label}
                      <Switch
                        aria-label={FEATURE_COPY[feature].label}
                        checked={!off}
                        onCheckedChange={(on) =>
                          void formik.setFieldValue(
                            "disabledFeatures",
                            on
                              ? formik.values.disabledFeatures.filter(
                                  (value) => value !== feature
                                )
                              : [...formik.values.disabledFeatures, feature]
                          )
                        }
                      />
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <div className="space-y-3 border-t border-border/70 pt-4">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  aria-label="Restaurants can buy this plan"
                  checked={formik.values.active}
                  onCheckedChange={(active) =>
                    void formik.setFieldValue("active", active)
                  }
                />
                Restaurants can buy this plan
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  aria-label="New restaurants get their 14-day trial on this plan"
                  checked={formik.values.isTrialPlan}
                  onCheckedChange={(isTrialPlan) =>
                    void formik.setFieldValue("isTrialPlan", isTrialPlan)
                  }
                />
                New restaurants get their 14-day trial on this plan
              </label>
            </div>
          </>
        )}
      </Form>
    </OpsModal>
  )
}
