import { useState } from "react"
import { useQuery } from "@apollo/client/react"
import { CaretRightIcon, GiftIcon, StarIcon } from "@phosphor-icons/react"

import { MotionValue } from "@/components/motion/motion-value"
import { useGuestLanguage } from "@/features/guest/guest-language"
import {
  GuestButton,
  GuestError,
  GuestSheet,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { formatMoney } from "@/features/guest/money"
import { GUEST_AUTH_OPTIONS } from "@/features/guest/operations"
import type { GuestMenuItem } from "@/features/guest/operations"
import { isOnOffer, pointsFor } from "@/features/guest/points"
import type { GuestLoyalty, GuestReward } from "@/features/guest/points"

/** The reward a guest is closest to, or the best one they can have now. */
function nextReward({ points, rewards }: GuestLoyalty) {
  return {
    ready: [...rewards].reverse().find((reward) => reward.points <= points),
    next: rewards.find((reward) => reward.points > points),
  }
}

/** On the menu: the guest's points, or what they could be collecting. */
export function PointsCard({
  loyalty,
  currency,
  onOpen,
}: {
  loyalty: GuestLoyalty
  currency: string
  onOpen: () => void
}) {
  const { t, menuText } = useGuestLanguage()
  const { ready, next } = nextReward(loyalty)
  const { joined, points } = loyalty
  const progress = next
    ? Math.min(100, Math.max(0, (points / next.points) * 100))
    : 100
  return (
    <button
      type="button"
      onClick={onOpen}
      className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-neutral-200 px-4 py-3 text-left transition active:scale-[0.99]"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-guest-accent text-guest-on-accent">
        {ready ? (
          <GiftIcon weight="bold" className="size-[18px]" />
        ) : (
          <StarIcon weight="bold" className="size-[18px]" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          {joined ? (
            <MotionValue value={t("{count} points", { count: points })} />
          ) : (
            t("Collect points here")
          )}
        </span>
        <span className="block text-sm text-neutral-500">
          {!joined
            ? t("1 point for every {amount} you spend.", {
                amount: formatMoney(loyalty.spendPerPoint, currency),
              })
            : ready
              ? t("You can claim: {reward}", { reward: menuText(ready.name) })
              : next
                ? t("{count} more for: {reward}", {
                    count: next.points - points,
                    reward: menuText(next.name),
                  })
                : t("You earn more each time you pay.")}
        </span>
        {joined && next && !ready ? (
          <span
            aria-hidden
            className="mt-2 block h-1.5 overflow-hidden rounded-full bg-neutral-200"
          >
            <span
              className="block h-full rounded-full bg-guest-accent transition-[width] duration-500"
              style={{ width: `${progress}%` }}
            />
          </span>
        ) : null}
      </span>
      <CaretRightIcon
        weight="bold"
        className="size-4 shrink-0 text-neutral-400"
      />
    </button>
  )
}

function RewardRow({
  reward,
  loyalty,
  currency,
  onOffer,
  inUse,
  onUse,
  onRemove,
}: {
  reward: GuestReward
  loyalty: GuestLoyalty
  currency: string
  onOffer: boolean
  inUse: boolean
  /** Left out when nothing can be ordered here. */
  onUse?: () => void
  onRemove?: () => void
}) {
  const { t, menuText } = useGuestLanguage()
  const name = menuText(reward.name)
  const missing = reward.points - loyalty.points
  const what =
    reward.amountOff === null
      ? t("Free: {item}", { item: menuText(reward.itemName ?? "") })
      : t("{amount} off your order", {
          amount: formatMoney(reward.amountOff, currency),
        })
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-neutral-200 p-3">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{name}</span>
        <span className="block text-sm text-neutral-500">
          {t("{count} points", { count: reward.points })} · {what}
        </span>
      </span>
      {!loyalty.joined ? null : !onOffer ? (
        <span className="shrink-0 text-sm text-neutral-500">
          {t("Not available now")}
        </span>
      ) : missing > 0 ? (
        <span className="shrink-0 text-sm text-neutral-500">
          {t("{count} to go", { count: missing })}
        </span>
      ) : inUse && onRemove ? (
        <GuestButton
          variant="secondary"
          className="h-10 shrink-0 px-4"
          aria-label={t("Remove {name}", { name })}
          onClick={onRemove}
        >
          {t("Remove")}
        </GuestButton>
      ) : onUse ? (
        <GuestButton
          className="h-10 shrink-0 px-4"
          aria-label={t("Use {name}", { name })}
          onClick={onUse}
        >
          {t("Use")}
        </GuestButton>
      ) : null}
    </li>
  )
}

/** The guest's points, how to join, and every reward. */
export function PointsSheet({
  open,
  onOpenChange,
  loyalty,
  restaurantName,
  currency,
  menuItems,
  inUseId,
  onJoin,
  onConfirmPhone,
  onUse,
  onRemove,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  loyalty: GuestLoyalty
  restaurantName: string
  currency: string
  menuItems: GuestMenuItem[]
  inUseId: string | null
  /** For a guest whose number is confirmed already. */
  onJoin: () => Promise<void>
  onConfirmPhone: () => void
  onUse?: (reward: GuestReward) => void
  onRemove: () => void
}) {
  const { t } = useGuestLanguage()
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const options = useQuery(GUEST_AUTH_OPTIONS, { skip: !open })
  const canConfirm =
    loyalty.phoneConfirmed || options.data?.guestAuthOptions.phoneSignIn

  const join = async () => {
    if (!loyalty.phoneConfirmed) return onConfirmPhone()
    setError(null)
    setJoining(true)
    try {
      await onJoin()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setJoining(false)
    }
  }

  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        loyalty.joined
          ? t("{count} points", { count: loyalty.points })
          : t("Collect points here")
      }
      description={t("1 point for every {amount} you spend.", {
        amount: formatMoney(loyalty.spendPerPoint, currency),
      })}
      footer={
        loyalty.joined || !options.data ? null : canConfirm ? (
          <div className="space-y-2">
            <GuestError message={error} />
            <GuestButton
              className="w-full"
              disabled={joining}
              onClick={() => void join()}
            >
              {joining
                ? t("Joining…")
                : loyalty.phoneConfirmed
                  ? t("Join")
                  : t("Join with my phone number")}
            </GuestButton>
            <p className="text-center text-xs text-neutral-500">
              {t(
                "{restaurant} keeps your name and number with your points. Joining doesn't sign you up for offers.",
                { restaurant: restaurantName }
              )}
            </p>
          </div>
        ) : (
          <p className="text-center text-sm text-neutral-600">
            {t("To join, give staff your phone number when you order.")}
          </p>
        )
      }
    >
      {loyalty.rewards.length > 0 ? (
        <section className="pt-1">
          <h3 className="mb-3 text-sm font-semibold">{t("Rewards")}</h3>
          <ul className="space-y-2">
            {loyalty.rewards.map((reward) => (
              <RewardRow
                key={reward.id}
                reward={reward}
                loyalty={loyalty}
                currency={currency}
                onOffer={isOnOffer(reward, menuItems)}
                inUse={reward.id === inUseId}
                onUse={onUse ? () => onUse(reward) : undefined}
                onRemove={onRemove}
              />
            ))}
          </ul>
        </section>
      ) : (
        <p className="py-6 text-center text-neutral-500">
          {t("Rewards to spend them on are coming soon.")}
        </p>
      )}
    </GuestSheet>
  )
}

/** In the cart: the rewards the guest can have now, and what this order earns. */
export function CartPoints({
  loyalty,
  currency,
  total,
  menuItems,
  inUse,
  onUse,
  onRemove,
  onOpen,
}: {
  loyalty: GuestLoyalty
  currency: string
  /** Without the tip, which earns nothing. */
  total: number
  menuItems: GuestMenuItem[]
  inUse: GuestReward | null
  onUse: (reward: GuestReward) => void
  onRemove: () => void
  onOpen: () => void
}) {
  const { t } = useGuestLanguage()
  const earns = pointsFor(total, loyalty.spendPerPoint)
  if (!loyalty.joined)
    return earns > 0 ? (
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-2xl border border-neutral-200 px-4 py-3 text-left text-sm"
      >
        <StarIcon weight="bold" className="size-5 shrink-0" />
        <span className="flex-1">
          {t("Join to earn {count} points with this order", { count: earns })}
        </span>
        <CaretRightIcon weight="bold" className="size-4 text-neutral-400" />
      </button>
    ) : null

  // Only one at a time, so choosing one puts the others away.
  const usable = loyalty.rewards.filter((reward) =>
    inUse
      ? reward.id === inUse.id
      : reward.points <= loyalty.points && isOnOffer(reward, menuItems)
  )
  return (
    <section aria-labelledby="cart-points" className="space-y-2">
      <h3 id="cart-points" className="font-semibold">
        {t("Your points: {count}", { count: loyalty.points })}
      </h3>
      {usable.length > 0 ? (
        <ul className="space-y-2">
          {usable.map((reward) => (
            <RewardRow
              key={reward.id}
              reward={reward}
              loyalty={loyalty}
              currency={currency}
              onOffer
              inUse={reward.id === inUse?.id}
              onUse={() => onUse(reward)}
              onRemove={onRemove}
            />
          ))}
        </ul>
      ) : null}
      {earns > 0 ? (
        <p className="text-sm text-neutral-500">
          {t("You'll earn {count} points once this is paid.", { count: earns })}
        </p>
      ) : null}
    </section>
  )
}
