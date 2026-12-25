import { ORDER_STATUS_LABEL } from "./labels"
import type { GuestOrder } from "./operations"

/** How far each part has got, when the drinks and the food are made apart. */
export function OrderParts({
  order,
  className = "",
}: {
  order: Pick<GuestOrder, "status" | "parts">
  className?: string
}) {
  const working = order.status === "NEW" || order.status === "PREPARING"
  if (!working || order.parts.length < 2) return null
  return (
    <ul className={`space-y-1 text-sm ${className}`}>
      {order.parts.map((part) => (
        <li key={part.name} className="flex justify-between gap-3">
          <span className="font-medium">{part.name}</span>
          <span>
            {part.status === "NEW"
              ? "Order sent"
              : ORDER_STATUS_LABEL[part.status]}
          </span>
        </li>
      ))}
    </ul>
  )
}
