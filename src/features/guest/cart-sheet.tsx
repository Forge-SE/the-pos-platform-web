import { MotionList } from "@/components/motion/motion-list"
import { MotionValue } from "@/components/motion/motion-value"
import { useMemo, useRef, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import {
  BagIcon,
  ForkKnifeIcon,
  MinusIcon,
  PlusIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { createRetryKey } from "@/lib/retry-key"
import {
  OriginalText,
  guestText,
  useGuestLanguage,
} from "@/features/guest/guest-language"
import { AtNotice } from "@/features/guest/at-notice"
import { CartSuggestions } from "@/features/guest/cart-suggestions"
import { MAX_NOTE_LENGTH, toCartInput } from "@/features/guest/cart"
import type { Cart } from "@/features/guest/cart"
import {
  GuestButton,
  GuestError,
  GuestSheet,
  errorMessage,
} from "@/features/guest/guest-sheet"
import type { GuestSession } from "@/features/guest/guest-session"
import { codeLabel } from "@/features/guest/labels"
import { formatMoney } from "@/features/guest/money"
import { GUEST_PRICE_REWARD, rewardInUse } from "@/features/guest/points"
import type { GuestLoyalty, GuestReward } from "@/features/guest/points"
import { CartPoints } from "@/features/guest/points-sheet"
import { SlideToPay } from "@/features/guest/slide-to-pay"
import { TipPicker, useTip } from "@/features/guest/tip-picker"
import { WaitLine } from "@/features/guest/wait-line"
import {
  GUEST_PRICE_CART,
  PLACE_TABLE_ORDER,
  REQUEST_ROOM_CHARGE,
  START_WALK_IN_CHECKOUT,
} from "@/features/guest/operations"
import type {
  GuestMenuItem,
  GuestOrder,
  GuestVenue,
  GuestWait,
} from "@/features/guest/operations"

export type DiningType = "DINE_IN" | "TAKEAWAY"

export function CartSheet({
  open,
  onOpenChange,
  cart,
  venue,
  waits = [],
  warningFor,
  slug,
  token,
  session,
  diningType,
  onDiningTypeChange,
  onRequireSignIn,
  onEditProfile,
  onPlaced,
  roomChargeAllowed = false,
  onRoomCharge,
  onRefused,
  menuItems = [],
  onChoose,
  loyalty = null,
  rewardId = null,
  onUseReward,
  onRemoveReward,
  onOpenPoints,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cart: Cart
  venue: GuestVenue
  waits?: GuestWait[]
  /** What to tell a guest with allergies about an item in their order. */
  warningFor?: (menuItemId: string) => string | null
  slug: string
  token: string
  session: GuestSession | null
  diningType: DiningType
  onDiningTypeChange: (type: DiningType) => void
  onRequireSignIn: () => void
  onEditProfile: () => void
  onPlaced: (order: GuestOrder) => void
  /** The hotel lets guests ask to put an order on their room. */
  roomChargeAllowed?: boolean
  onRoomCharge?: () => void
  onRefused?: () => void
  /** Today's menu, to offer something from it. */
  menuItems?: GuestMenuItem[]
  /** Opens an offered item that needs a choice first. */
  onChoose?: (item: GuestMenuItem) => void
  /** Null where the restaurant has no points. */
  loyalty?: GuestLoyalty | null
  rewardId?: string | null
  onUseReward?: (reward: GuestReward) => void
  onRemoveReward?: () => void
  onOpenPoints?: () => void
}) {
  const { t, menuText } = useGuestLanguage()
  const currency = venue.restaurant.currency
  const walkIn = venue.point?.kind === "WALK_IN"
  const inRoom = venue.point?.kind === "ROOM"
  const payFirst = walkIn || inRoom
  const [chargeChosen, setChargeChosen] = useState(false)
  const toRoom = inRoom && roomChargeAllowed && chargeChosen
  const [guestName, setGuestName] = useState("")
  const [roomNumber, setRoomNumber] = useState("")
  const [notes, setNotes] = useState("")
  // Null until the guest touches the tick box.
  const [shareChoice, setShareChoice] = useState<boolean | null>(null)
  const [wantsOffers, setWantsOffers] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Stays on while the browser leaves for Paystack, so the slider can't be reused.
  const [redirecting, setRedirecting] = useState(false)
  const retryKey = useRef(createRetryKey())
  const items = useMemo(() => toCartInput(cart.lines), [cart.lines])

  const reward = session ? rewardInUse(loyalty, rewardId, cart.lines) : null

  const plain = useQuery(GUEST_PRICE_CART, {
    variables: { slug, items },
    skip: !open || items.length === 0 || reward !== null,
    fetchPolicy: "network-only",
  })
  const withReward = useQuery(GUEST_PRICE_REWARD, {
    variables: { slug, items, rewardId: reward?.id ?? "" },
    skip: !open || items.length === 0 || reward === null,
    fetchPolicy: "network-only",
  })
  const priced = reward ? withReward : plain
  const rewardDiscount = reward
    ? (withReward.data?.guestPriceCart.rewardDiscount ?? 0)
    : 0
  const [placeOrder, placeState] = useMutation(PLACE_TABLE_ORDER)
  const [checkout, checkoutState] = useMutation(START_WALK_IN_CHECKOUT)
  const [askRoom, roomState] = useMutation(REQUEST_ROOM_CHARGE)
  const busy = placeState.loading || checkoutState.loading || roomState.loading
  const total = priced.data?.guestPriceCart.total ?? cart.estimate
  const tip = useTip(payFirst && !toRoom ? venue.tipPercents : [], total)
  // Paying first needs something to pay.
  const nothingToPay = payFirst && reward !== null && total === 0
  const account = session?.account
  const phone = account?.phone ?? account?.contactPhone
  // Typing a number for order texts is asking for them. Signing in with one is not.
  const shareContact = Boolean(phone) && (shareChoice ?? !account?.phone)
  const dietary = account
    ? [...account.allergies, ...account.dietaryPreferences]
    : []

  const submit = async () => {
    if (!session) return onRequireSignIn()
    setError(null)
    const base = {
      slug,
      token,
      items,
      notes: notes.trim() || null,
      shareContactWithRestaurant: shareContact,
      // Left out unless ticked, so an older API still takes the order.
      ...(phone && wantsOffers ? { marketingConsent: true } : {}),
      ...(reward ? { rewardId: reward.id } : {}),
    }
    try {
      if (toRoom) {
        const input = {
          ...base,
          guestName: guestName.trim(),
          roomNumber: roomNumber.trim(),
        }
        const { data } = await askRoom({
          variables: {
            input: { ...input, idempotencyKey: retryKey.current.keyFor(input) },
          },
        })
        if (!data) return
        retryKey.current.reset()
        cart.clear()
        setNotes("")
        onRoomCharge?.()
        return
      }
      if (payFirst) {
        const input = { ...base, diningType, tip: tip.amount || null }
        const { data } = await checkout({
          variables: {
            input: { ...input, idempotencyKey: retryKey.current.keyFor(input) },
          },
        })
        const url = data?.startWalkInCheckout.authorizationUrl
        if (!url) throw new Error("Payment could not be started. Try again.")
        retryKey.current.reset()
        setRedirecting(true)
        window.location.assign(url)
        return
      }
      const { data } = await placeOrder({
        variables: {
          input: { ...base, idempotencyKey: retryKey.current.keyFor(base) },
        },
      })
      if (!data) return
      retryKey.current.reset()
      cart.clear()
      setNotes("")
      setWantsOffers(false)
      onPlaced(data.placeTableOrder)
    } catch (failure) {
      setError(errorMessage(failure))
      // Something may have gone off since the page opened.
      onRefused?.()
    }
  }

  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("Your order")}
      description={
        venue.point
          ? `${venue.restaurant.name} · ${venue.point.label}`
          : venue.restaurant.name
      }
      footer={
        cart.lines.length > 0 ? (
          <div className="space-y-2">
            <GuestError
              message={
                error ??
                (nothingToPay
                  ? guestText(
                      "Your reward covers the whole order. Add something to pay for, or ask staff to use it for you."
                    )
                  : null)
              }
            />
            {payFirst &&
            !toRoom &&
            venue.acceptingOrders &&
            venue.atMomoPaused ? (
              <AtNotice cashAllowed={false} />
            ) : null}
            {payFirst && !toRoom && session && venue.acceptingOrders ? (
              <>
                <TipPicker
                  percents={venue.tipPercents}
                  tip={tip}
                  currency={currency}
                />
                <SlideToPay
                  label={t("Slide to pay {amount}", {
                    amount: formatMoney(total + tip.amount, currency),
                  })}
                  busy={busy || redirecting}
                  disabled={Boolean(tip.problem) || nothingToPay}
                  onConfirm={() => void submit()}
                />
              </>
            ) : (
              <GuestButton
                className="w-full"
                disabled={
                  busy ||
                  !venue.acceptingOrders ||
                  nothingToPay ||
                  (toRoom &&
                    session !== null &&
                    (!guestName.trim() || !roomNumber.trim()))
                }
                onClick={() => void submit()}
              >
                {!venue.acceptingOrders
                  ? t("Not taking orders right now")
                  : !session
                    ? t("Continue to order")
                    : busy
                      ? payFirst && !toRoom
                        ? t("Opening payment…")
                        : t("Sending…")
                      : toRoom
                        ? t("Charge {amount} to my room", {
                            amount: formatMoney(total, currency),
                          })
                        : payFirst
                          ? t("Pay {amount}", {
                              amount: formatMoney(total, currency),
                            })
                          : `${t("Send to kitchen")} · ${formatMoney(total, currency)}`}
              </GuestButton>
            )}
            <p className="text-center text-xs text-neutral-400">
              {toRoom
                ? t(
                    "Staff check your name and room first. The kitchen starts once they accept."
                  )
                : inRoom
                  ? t(
                      "Pay by card or mobile money. The kitchen starts once payment clears."
                    )
                  : walkIn
                    ? t(
                        "Pay with mobile money. The kitchen starts once payment clears."
                      )
                    : t("Goes on your table tab. Pay when you're ready.")}
            </p>
          </div>
        ) : null
      }
    >
      {cart.lines.length === 0 ? (
        <div className="py-10 text-center text-neutral-500">
          <BagIcon className="mx-auto mb-3 size-10 text-neutral-300" />
          {t("Your order is empty. Add something from the menu.")}
        </div>
      ) : (
        <div className="space-y-5">
          {walkIn ? (
            <div className="grid grid-cols-2 gap-2 rounded-full bg-neutral-100 p-1">
              {(
                [
                  ["DINE_IN", t("Eat here"), ForkKnifeIcon],
                  ["TAKEAWAY", t("Takeaway"), BagIcon],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={diningType === value}
                  onClick={() => onDiningTypeChange(value)}
                  className={cn(
                    "flex h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold transition",
                    diningType === value
                      ? "bg-white shadow-sm"
                      : "text-neutral-500"
                  )}
                >
                  <Icon className="size-4" />
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          <MotionList className="divide-y divide-neutral-100">
            {cart.lines.map((line) => (
              <li
                key={line.key}
                data-motion-id={line.key}
                className="flex gap-3 bg-white py-3"
              >
                {line.imageUrl ? (
                  <img
                    src={line.imageUrl}
                    alt=""
                    className="size-14 shrink-0 rounded-[8px] bg-neutral-100 object-cover"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{menuText(line.name)}</p>
                  <OriginalText of={line.name} />
                  {warningFor?.(line.menuItemId) ? (
                    <p className="text-sm font-semibold text-amber-800">
                      {warningFor(line.menuItemId)}
                    </p>
                  ) : null}
                  {line.modifiers.length > 0 ? (
                    <p className="text-sm text-neutral-500">
                      {line.modifiers
                        .map((mod) => menuText(mod.name))
                        .join(", ")}
                    </p>
                  ) : null}
                  {line.notes ? (
                    <p className="text-sm text-neutral-400 italic">
                      “{line.notes}”
                    </p>
                  ) : null}
                  <p className="mt-1 text-sm text-neutral-700">
                    {formatMoney(
                      line.quantity *
                        (line.unitPrice +
                          line.modifiers.reduce((s, m) => s + m.priceDelta, 0)),
                      currency
                    )}
                  </p>
                </div>
                <div className="flex h-9 items-center self-center rounded-full bg-neutral-100">
                  <button
                    type="button"
                    aria-label={t("One fewer {name}", {
                      name: menuText(line.name),
                    })}
                    className="grid size-9 place-items-center"
                    onClick={() => cart.update(line.key, line.quantity - 1)}
                  >
                    <MinusIcon weight="bold" className="size-3.5" />
                  </button>
                  <MotionValue
                    value={line.quantity}
                    className="w-5 text-center text-sm font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label={t("One more {name}", {
                      name: menuText(line.name),
                    })}
                    className="grid size-9 place-items-center"
                    onClick={() => cart.update(line.key, line.quantity + 1)}
                  >
                    <PlusIcon weight="bold" className="size-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </MotionList>

          {venue.acceptingOrders && onChoose ? (
            <CartSuggestions
              slug={slug}
              cart={cart}
              menuItems={menuItems}
              currency={currency}
              onChoose={onChoose}
            />
          ) : null}
          <WaitLine waits={waits} />

          {loyalty &&
          venue.acceptingOrders &&
          onUseReward &&
          onRemoveReward &&
          onOpenPoints ? (
            <CartPoints
              loyalty={loyalty}
              currency={currency}
              total={total}
              menuItems={menuItems}
              inUse={reward}
              onUse={onUseReward}
              onRemove={onRemoveReward}
              onOpen={onOpenPoints}
            />
          ) : null}

          <dl className="space-y-1.5 rounded-2xl bg-neutral-50 p-4 text-sm">
            {priced.data ? (
              <>
                <div className="flex justify-between text-neutral-500">
                  <dt>{t("Subtotal")}</dt>
                  <dd>
                    {formatMoney(priced.data.guestPriceCart.subtotal, currency)}
                  </dd>
                </div>
                {reward && rewardDiscount > 0 ? (
                  <div className="flex justify-between text-neutral-500">
                    <dt>{menuText(reward.name)}</dt>
                    <dd>−{formatMoney(rewardDiscount, currency)}</dd>
                  </div>
                ) : null}
                {priced.data.guestPriceCart.taxAmount > 0 ? (
                  <div className="flex justify-between text-neutral-500">
                    <dt>{t("Tax")}</dt>
                    <dd>
                      {formatMoney(
                        priced.data.guestPriceCart.taxAmount,
                        currency
                      )}
                    </dd>
                  </div>
                ) : null}
              </>
            ) : null}
            {tip.amount > 0 ? (
              <div className="flex justify-between text-neutral-500">
                <dt>{t("Tip")}</dt>
                <dd>{formatMoney(tip.amount, currency)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between text-base font-semibold">
              <dt>{t("Total")}</dt>
              <dd>{formatMoney(total + tip.amount, currency)}</dd>
            </div>
            {priced.error ? (
              <p className="flex items-center gap-1.5 pt-1 text-amber-700">
                <WarningCircleIcon className="size-4" />
                {t(errorMessage(priced.error))}
              </p>
            ) : null}
          </dl>

          {session ? (
            <button
              type="button"
              onClick={onEditProfile}
              className="w-full rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-left text-sm"
            >
              <span className="font-semibold text-neutral-900">
                {dietary.length > 0
                  ? t("The kitchen will see")
                  : t("Any allergies?")}
              </span>
              <span className="block text-neutral-600">
                {dietary.length > 0
                  ? dietary.map((code) => t(codeLabel(code))).join(", ")
                  : t("Add them to your profile so the kitchen knows.")}
              </span>
            </button>
          ) : null}

          {inRoom && roomChargeAllowed ? (
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-semibold">
                {t("How will you pay?")}
              </legend>
              <div className="grid grid-cols-2 gap-2 rounded-full bg-neutral-100 p-1">
                {[
                  { charge: false, label: guestText("Card or MoMo") },
                  { charge: true, label: guestText("Charge to room") },
                ].map(({ charge, label }) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={chargeChosen === charge}
                    onClick={() => setChargeChosen(charge)}
                    className={cn(
                      "h-10 rounded-full text-sm font-semibold transition",
                      chargeChosen === charge
                        ? "bg-white shadow-sm"
                        : "text-neutral-500"
                    )}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              {toRoom ? (
                <>
                  <RoomField
                    label={t("Name on the booking")}
                    value={guestName}
                    maxLength={80}
                    autoComplete="name"
                    onChange={setGuestName}
                  />
                  <RoomField
                    label={t("Room number")}
                    value={roomNumber}
                    maxLength={20}
                    autoComplete="off"
                    onChange={setRoomNumber}
                  />
                </>
              ) : null}
            </fieldset>
          ) : null}

          <label className="block">
            <span className="mb-2 block text-sm font-semibold">
              {t("Note for the restaurant")}
            </span>
            <textarea
              value={notes}
              maxLength={MAX_NOTE_LENGTH}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              placeholder={t("Anything we should know?")}
              className="w-full resize-none rounded-2xl border border-neutral-200 px-4 py-3 text-sm outline-none placeholder:text-neutral-300 focus:border-neutral-900"
            />
          </label>

          {phone ? (
            <div className="space-y-3">
              <label className="flex items-start gap-3 text-sm text-neutral-600">
                <input
                  type="checkbox"
                  checked={shareContact}
                  onChange={(event) => setShareChoice(event.target.checked)}
                  className="mt-0.5 size-4 accent-neutral-900"
                />
                <span>
                  {t(
                    "Text {phone} when my order is ready. {restaurant} will keep my number.",
                    { phone, restaurant: venue.restaurant.name }
                  )}
                </span>
              </label>
              <label className="flex items-start gap-3 text-sm text-neutral-600">
                <input
                  type="checkbox"
                  checked={wantsOffers}
                  onChange={(event) => setWantsOffers(event.target.checked)}
                  className="mt-0.5 size-4 accent-neutral-900"
                />
                <span>
                  {t(
                    "Send me offers from {restaurant} by text. I can stop them any time in my profile.",
                    { restaurant: venue.restaurant.name }
                  )}
                </span>
              </label>
            </div>
          ) : null}
        </div>
      )}
    </GuestSheet>
  )
}

function RoomField({
  label,
  value,
  maxLength,
  autoComplete,
  onChange,
}: {
  label: string
  value: string
  maxLength: number
  autoComplete: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-neutral-600">{label}</span>
      <input
        value={value}
        maxLength={maxLength}
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
        className="ph-mask h-11 w-full rounded-2xl border border-neutral-200 px-4 text-base outline-none focus:border-neutral-900"
      />
    </label>
  )
}
