import { ORDER_STATUS_LABEL } from "./labels"
import type { GuestOrder } from "./operations"
import { useGuestLanguage } from "@/features/guest/guest-language"

/** How far each part has got, when the drinks and the food are made apart. */
export function OrderParts({
  order,
  className = "",
}: {
  order: Pick<GuestOrder, "status" | "parts">
  className?: string
}) {
  const { t, menuText } = useGuestLanguage()
  const working = order.status === "NEW" || order.status === "PREPARING"
  if (!working || order.parts.length < 2) return null
  return (
    <ul className={`space-y-1 text-sm ${className}`}>
      {order.parts.map((part) => (
        <li key={part.name} className="flex justify-between gap-3">
          <span className="font-medium">{menuText(part.name)}</span>
          <span>
            {part.status === "NEW"
              ? t("Order sent")
              : t(ORDER_STATUS_LABEL[part.status])}
          </span>
        </li>
      ))}
    </ul>
  )
}
