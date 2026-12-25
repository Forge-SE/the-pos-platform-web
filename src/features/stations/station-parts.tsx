import { StatusBadge } from "@/components/ui/status-badge"
import { orderStatusTone, statusLabels } from "@/features/orders/labels"
import type { StationTicket } from "./model"

/** How far each station has got, on a view of the whole order. */
export function StationParts({
  tickets,
  className = "",
}: {
  tickets: StationTicket[]
  className?: string
}) {
  if (tickets.length < 2) return null
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`}>
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <StatusBadge tone={orderStatusTone(ticket.status)}>
            {`${ticket.stationName}: ${statusLabels[ticket.status]}`}
          </StatusBadge>
        </li>
      ))}
    </ul>
  )
}
