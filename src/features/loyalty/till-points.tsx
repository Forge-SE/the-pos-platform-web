import { useQuery } from "@apollo/client/react"
import { GiftIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import { formatMoney } from "@/features/menu/model"
import { normalizeGhanaPhone } from "@/features/payouts/phone"
import { usePlanAccess } from "@/lib/plan-access"
import { LOYALTY_PROGRAM, TILL_MEMBER } from "./operations"
import type { LoyaltyReward } from "./operations"

/**
 * The points of the customer on this order. Off while the till is offline:
 * without the server, the same points could be spent twice.
 */
export function useTillPoints(contactPhone: string, online: boolean) {
  const { has } = usePlanAccess()
  const program = useQuery(LOYALTY_PROGRAM, {
    skip: !online || !has("CUSTOMERS"),
    fetchPolicy: "cache-and-network",
  }).data?.loyaltyProgram
  const phone = normalizeGhanaPhone(contactPhone)
  const on = Boolean(online && program?.enabled && phone)
  const member = useQuery(TILL_MEMBER, {
    variables: { search: phone ?? "" },
    skip: !on,
    fetchPolicy: "network-only",
  })
  const points =
    member.data?.customerLookup?.find((customer) => customer.phone === phone)
      ?.points ?? null
  return {
    program: on && program ? program : null,
    /** Null for a customer who doesn't collect points. */
    points: on ? points : null,
    loading: on && member.loading,
    failed: on && Boolean(member.error),
  }
}
export type TillPoints = ReturnType<typeof useTillPoints>

/** The chosen reward, while the customer and the bag still allow it. */
export function tillReward(
  { program, points }: Pick<TillPoints, "program" | "points">,
  rewardId: string | null,
  itemIds: string[]
): LoyaltyReward | null {
  const reward = program?.rewards.find(({ id }) => id === rewardId)
  if (!reward || points === null || reward.points > points) return null
  return !reward.menuItemId || itemIds.includes(reward.menuItemId)
    ? reward
    : null
}

const rewardWorth = (reward: LoyaltyReward) =>
  reward.amountOff === null
    ? (reward.itemName ?? "")
    : `−${formatMoney(reward.amountOff)}`

/** In the bag, under the customer's number: join, balance and rewards. */
export function TillPointsPanel({
  till,
  consent,
  joining,
  onJoining,
  earns,
  reward,
  onReward,
}: {
  till: TillPoints
  /** They agreed to have their number saved, which points need. */
  consent: boolean
  joining: boolean
  onJoining: (joining: boolean) => void
  /** Points this order brings in once paid. */
  earns: number
  reward: LoyaltyReward | null
  onReward: (reward: LoyaltyReward | null) => void
}) {
  const { t } = useLanguage()
  const { program, points } = till
  if (!program) return null
  if (till.loading && points === null)
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {t("Checking points…")}
      </p>
    )
  if (till.failed)
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {t("Points can't be checked right now. The order still works.")}
      </p>
    )
  if (points === null)
    return (
      <label className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={joining && consent}
          disabled={!consent}
          onChange={(event) => onJoining(event.target.checked)}
        />
        <span>
          {t("Customer wants to collect points.")}{" "}
          {consent
            ? earns > 0
              ? `${t("Points from this order:")} ${earns}`
              : null
            : t("They have to agree to messages on this number first.")}
        </span>
      </label>
    )
  const usable = program.rewards.filter(
    (entry) => entry.available && entry.points <= points
  )
  const next = program.rewards.find((entry) => entry.points > points)
  return (
    <div className="space-y-2 rounded-xl bg-muted/50 p-3">
      <p className="flex items-center justify-between gap-3 text-sm font-semibold">
        <span>
          {t("Points")}: <span className="tabular-nums">{points}</span>
        </span>
        {earns > 0 && (
          <span className="text-xs font-normal text-muted-foreground">
            +{earns} {t("once paid")}
          </span>
        )}
      </p>
      {usable.map((entry) => {
        const on = entry.id === reward?.id
        return (
          <div
            key={entry.id}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <GiftIcon aria-hidden="true" className="size-4 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{entry.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {entry.points} {t("points")} · {rewardWorth(entry)}
                </span>
              </span>
            </span>
            <Button
              type="button"
              size="sm"
              variant={on ? "outline" : "default"}
              disabled={!consent}
              aria-label={`${t(on ? "Remove" : "Use")} ${entry.name}`}
              onClick={() => onReward(on ? null : entry)}
            >
              {t(on ? "Remove" : "Use")}
            </Button>
          </div>
        )
      })}
      {usable.length > 0 && !consent && (
        <p className="text-xs text-muted-foreground">
          {t("They have to agree to messages on this number first.")}
        </p>
      )}
      {usable.length === 0 && next && (
        <p className="text-xs text-muted-foreground">
          {next.points - points} {t("more for")} {next.name}
        </p>
      )}
    </div>
  )
}
