import { guestText, inEnglish } from "@/features/guest/guest-language"
import type { Translate } from "@/features/guest/guest-language"
import type { TrackedOrder } from "@/features/guest/operations"

const MINUTE = 60_000
/** A kitchen that never closes its tickets shouldn't leave them "in progress". */
const ACTIVE_MS = 6 * 60 * MINUTE
/** Keeps the last step on the menu long enough for the guest to see it. */
const FINISHED_MS = 10 * MINUTE

export interface ProgressStep {
  label: string
  at: string | null
  state: "done" | "current" | "next"
}

const atTable = (order: Pick<TrackedOrder, "channel">) =>
  order.channel === "qr_table"
const toRoom = (order: Pick<TrackedOrder, "channel">) =>
  order.channel === "qr_room"

const finishedLabel = (order: Pick<TrackedOrder, "channel">) =>
  toRoom(order)
    ? guestText("Delivered")
    : atTable(order)
      ? guestText("Served")
      : guestText("Collected")

export function progressCopy(order: Pick<TrackedOrder, "status" | "channel">): {
  title: string
  detail: string
} {
  switch (order.status) {
    case "NEW":
      return {
        title: guestText("Order sent"),
        detail: guestText("The kitchen will start on it soon."),
      }
    case "PREPARING":
      return {
        title: guestText("Being prepared"),
        detail: guestText("The kitchen is working on your order."),
      }
    case "READY":
      if (toRoom(order))
        return {
          title: guestText("On its way"),
          detail: guestText("Someone will bring it to your room."),
        }
      return atTable(order)
        ? {
            title: guestText("Ready"),
            detail: guestText("Someone will bring it to your table."),
          }
        : {
            title: guestText("Ready to collect"),
            detail: guestText("Show your order number at the counter."),
          }
    case "COMPLETED":
      return {
        title: finishedLabel(order),
        detail: guestText("Enjoy!"),
      }
    case "CANCELLED":
      return {
        title: guestText("Order cancelled"),
        detail: guestText(
          "Please ask a member of staff if you weren't expecting this."
        ),
      }
  }
}

const STEP_OF = { NEW: 0, PREPARING: 1, READY: 2, COMPLETED: 3 } as const
export const STEP_COUNT = 4

/** How many of the four steps are reached; 0 for a cancelled order. */
export const stepsReached = (order: Pick<TrackedOrder, "status">) =>
  order.status === "CANCELLED" ? 0 : STEP_OF[order.status] + 1

export function progressSteps(order: TrackedOrder): ProgressStep[] {
  if (order.status === "CANCELLED")
    return [
      { label: guestText("Order sent"), at: order.createdAt, state: "done" },
      {
        label: guestText("Cancelled"),
        at: order.cancelledAt,
        state: "current",
      },
    ]
  const reached = STEP_OF[order.status]
  return [
    { label: guestText("Order sent"), at: order.createdAt },
    { label: guestText("Being prepared"), at: order.preparingAt },
    {
      label: toRoom(order)
        ? guestText("On its way")
        : atTable(order)
          ? guestText("Ready")
          : guestText("Ready to collect"),
      at: order.readyAt,
    },
    { label: finishedLabel(order), at: order.completedAt },
  ].map((step, index) => ({
    ...step,
    state:
      index < reached || order.status === "COMPLETED"
        ? "done"
        : index === reached
          ? "current"
          : "next",
  }))
}

/** "About 12 min", from the restaurant's own preparation times; null without them. */
export function timeLeft(
  order: Pick<TrackedOrder, "status" | "estimatedReadyAt">,
  now: number,
  t: Translate = inEnglish
): string | null {
  if (order.status !== "NEW" && order.status !== "PREPARING") return null
  if (!order.estimatedReadyAt) return null
  const minutes = Math.round(
    (new Date(order.estimatedReadyAt).getTime() - now) / MINUTE
  )
  return minutes > 0
    ? t("About {minutes} min", { minutes })
    : t("Any minute now")
}

const isWithin = (at: string | null, ms: number, now: number) =>
  at !== null && now - new Date(at).getTime() < ms

export const isInProgress = (order: TrackedOrder, now: number) =>
  order.status !== "COMPLETED" &&
  order.status !== "CANCELLED" &&
  isWithin(order.createdAt, ACTIVE_MS, now)

/**
 * What the menu's status card shows: orders in progress, ones that are ready
 * first so a newer order can't hide them, or one that just finished.
 */
export function ordersToShow(orders: TrackedOrder[], now: number) {
  const active = orders.filter((order) => isInProgress(order, now))
  if (active.length > 0)
    return active.sort(
      (a, b) => Number(b.status === "READY") - Number(a.status === "READY")
    )
  return orders
    .filter((order) =>
      isWithin(order.completedAt ?? order.cancelledAt, FINISHED_MS, now)
    )
    .slice(0, 1)
}
