import { useQuery } from "@apollo/client/react"

import { CUSTOMER_POINTS } from "./operations"
import type { CustomerPoints as Points } from "./operations"

const WHAT: Record<Points["entries"][number]["kind"], string> = {
  EARN: "Earned",
  REFUND: "Taken back after a refund",
  REDEEM: "Used",
  RETURN: "Given back",
}

/** A customer's balance and what changed it. Nothing for those who haven't joined. */
export function CustomerPoints({ customerId }: { customerId: string }) {
  const { data } = useQuery(CUSTOMER_POINTS, {
    variables: { customerId },
    fetchPolicy: "network-only",
  })
  const points = data?.customerPoints
  if (!points) return null
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">Points</h2>
        <span className="text-base font-semibold tabular-nums">
          {points.points}
        </span>
      </div>
      <ul className="mt-3 divide-y divide-border/60">
        {points.entries.map((entry) => (
          <li
            key={entry.id}
            className="flex items-center justify-between gap-3 py-3 text-sm"
          >
            <span>
              <span className="block font-medium">
                {WHAT[entry.kind]}
                {entry.rewardName ? `: ${entry.rewardName}` : ""}
              </span>
              <span className="text-xs text-muted-foreground">
                {entry.ticketNumber ? `#${entry.ticketNumber} · ` : ""}
                {new Date(entry.createdAt).toLocaleString("en-GH", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </span>
            <span className="font-semibold tabular-nums">
              {entry.points > 0 ? `+${entry.points}` : entry.points}
            </span>
          </li>
        ))}
        {points.entries.length === 0 && (
          <li className="py-3 text-sm text-muted-foreground">
            Joined. Points show here once an order is paid.
          </li>
        )}
      </ul>
    </section>
  )
}
