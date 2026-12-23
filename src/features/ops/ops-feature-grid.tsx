import { useState } from "react"
import { useMutation } from "@apollo/client/react"

import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { mutationMessage } from "@/features/menu/model"
import { OpsModal } from "@/features/ops/ops-overlays"
import { SET_PLAN_FEATURES } from "@/features/ops/ops-billing-model"
import type { OpsPlan } from "@/features/ops/ops-billing-model"
import { FEATURE_COPY } from "@/features/subscriptions/feature-catalogue"
import { opsAuthContext } from "@/lib/ops-token"
import { FEATURES } from "@/lib/plan-access"
import type { PlanFeature } from "@/lib/plan-access"

/** Every feature against every plan. A switch applies straight away. */
export function OpsFeatureGrid({
  plans,
  restaurantsOn,
  canEdit,
}: {
  plans: OpsPlan[]
  /** How many restaurants a plan has, to say who loses a feature. */
  restaurantsOn: (planId: string) => number
  canEdit: boolean
}) {
  const [turningOff, setTurningOff] = useState<{
    plan: OpsPlan
    feature: PlanFeature
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [save, { loading }] = useMutation(SET_PLAN_FEATURES, {
    context: opsAuthContext(),
  })

  async function set(plan: OpsPlan, feature: PlanFeature, on: boolean) {
    setError(null)
    try {
      await save({
        variables: {
          planId: plan.id,
          disabledFeatures: on
            ? plan.disabledFeatures.filter((value) => value !== feature)
            : [...plan.disabledFeatures, feature],
        },
      })
    } catch (failure) {
      setError(mutationMessage(failure, "Could not change this feature."))
    }
    setTurningOff(null)
  }

  const affected = turningOff ? restaurantsOn(turningOff.plan.id) : 0
  return (
    <div className="min-w-0">
      <p className="px-4 pt-4 text-sm text-muted-foreground">
        A change applies straight away to every restaurant on the plan. Orders,
        the kitchen screen, cash, receipts, shifts, menu, taxes and staff
        sign-in are always on.
      </p>
      {error && (
        <p role="alert" className="px-4 pt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="overflow-x-auto p-4">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border/70">
              <th scope="col" className="py-3 pr-4 font-medium">
                Feature
              </th>
              {plans.map((plan) => (
                <th
                  key={plan.id}
                  scope="col"
                  className="min-w-24 px-3 py-3 text-center font-medium"
                >
                  {plan.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FEATURES.map((feature) => (
              <tr key={feature} className="border-b border-border/70">
                <th scope="row" className="min-w-44 py-3 pr-4 font-normal">
                  <span className="font-medium">
                    {FEATURE_COPY[feature].label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {FEATURE_COPY[feature].description}
                  </span>
                </th>
                {plans.map((plan) => (
                  <td key={plan.id} className="px-3 py-3 text-center">
                    <Switch
                      aria-label={`${FEATURE_COPY[feature].label} on ${plan.name}`}
                      checked={!plan.disabledFeatures.includes(feature)}
                      disabled={!canEdit || loading}
                      onCheckedChange={(on) => {
                        if (on) void set(plan, feature, true)
                        else setTurningOff({ plan, feature })
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {turningOff && (
        <OpsModal
          open
          onOpenChange={(open) => {
            if (!open) setTurningOff(null)
          }}
          title={`Turn off ${FEATURE_COPY[turningOff.feature].label} on ${turningOff.plan.name}?`}
          description={
            affected === 0
              ? "No restaurants are on this plan yet."
              : `${affected} ${affected === 1 ? "restaurant loses" : "restaurants lose"} it straight away. Their data is kept, and it comes back if you turn it on again.`
          }
          footer={
            <>
              <Button variant="outline" onClick={() => setTurningOff(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={loading}
                onClick={() =>
                  void set(turningOff.plan, turningOff.feature, false)
                }
              >
                {loading ? "Turning off…" : "Turn off"}
              </Button>
            </>
          }
        />
      )}
    </div>
  )
}
