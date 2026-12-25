import { MopedIcon, WarningIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { deliveryLabel } from "./model"
import type { OrderDelivery } from "./model"

/** The platform an order came from, and whether it knows the latest status. */
export function DeliveryBadge({
  order,
}: {
  order: { delivery?: OrderDelivery | null }
}) {
  const { t } = useLanguage()
  if (!order.delivery) return null
  return (
    <>
      <span className="inline-flex items-center gap-1 rounded-md bg-info px-1.5 py-0.5 text-[11px] font-semibold text-info-foreground">
        <MopedIcon aria-hidden="true" className="size-3" />
        {deliveryLabel(order.delivery)}
      </span>
      {order.delivery.syncFailed && (
        <span className="inline-flex items-center gap-1 rounded-md bg-warning px-1.5 py-0.5 text-[11px] font-semibold text-warning-foreground">
          <WarningIcon aria-hidden="true" className="size-3" />
          {t("Not updated on the app")}
        </span>
      )}
    </>
  )
}

/** Shown under an item the platform sold that the menu doesn't have. */
export function OffMenuNote() {
  const { t } = useLanguage()
  return (
    <span className="mt-0.5 block text-xs font-semibold text-warning-foreground">
      {t("Not on your menu")}
    </span>
  )
}
