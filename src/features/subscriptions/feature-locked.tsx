import { LockSimpleIcon } from "@phosphor-icons/react"

import { ContentState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { canManagePlan, usePlanAccess } from "@/lib/plan-access"
import type { PlanFeature } from "@/lib/plan-access"
import { useUrlState } from "@/lib/url-state"
import { FEATURE_COPY } from "./feature-catalogue"

/** Shown in place of a screen the restaurant's plan doesn't include. */
export function FeatureLocked({ feature }: { feature: PlanFeature }) {
  const { t } = useLanguage()
  const { restricted } = usePlanAccess()
  const [, setSettings] = useUrlState("settings")
  const canManage = canManagePlan(getAccessTokenProfile())
  const { label, description } = FEATURE_COPY[feature]
  return (
    <ContentState
      icon={<LockSimpleIcon />}
      title={label}
      description={[
        t(description),
        t(
          restricted
            ? "It is off until your Ovaal plan is paid."
            : "This isn't in your plan."
        ),
        ...(canManage ? [] : [t("Ask the owner to turn it on.")]),
      ].join(" ")}
      action={
        canManage ? (
          <Button size="lg" onClick={() => setSettings("subscription")}>
            {t(restricted ? "See what's due" : "Upgrade")}
          </Button>
        ) : null
      }
    />
  )
}
