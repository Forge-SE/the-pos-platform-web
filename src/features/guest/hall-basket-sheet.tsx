import { useMemo, useRef, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import {
  BagIcon,
  ForkKnifeIcon,
  MinusIcon,
  PlusIcon,
} from "@phosphor-icons/react"

import { GUEST_MENU_DIET, allergyWarning } from "@/features/guest/allergies"
import { AtNotice } from "@/features/guest/at-notice"
import { MAX_NOTE_LENGTH, estimateTotal } from "@/features/guest/cart"
import type { DiningType } from "@/features/guest/cart-sheet"
import { OriginalText, useGuestLanguage } from "@/features/guest/guest-language"
import type { GuestSession } from "@/features/guest/guest-session"
import {
  GuestButton,
  GuestError,
  GuestSheet,
  errorMessage,
} from "@/features/guest/guest-sheet"
import { toHallCarts } from "@/features/guest/hall-basket"
import type { HallBasket, HallBasketPart } from "@/features/guest/hall-basket"
import {
  GUEST_PRICE_HALL_CART,
  START_HALL_CHECKOUT,
} from "@/features/guest/hall-operations"
import type { FoodHall } from "@/features/guest/hall-operations"
import { codeLabel } from "@/features/guest/labels"
import { formatMoney } from "@/features/guest/money"
import { SlideToPay } from "@/features/guest/slide-to-pay"
import { createRetryKey } from "@/lib/retry-key"
import { cn } from "@/lib/utils"

const NO_ALLERGIES: string[] = []

/** Everything the guest picked, by vendor, paid for in one go. */
export function HallBasketSheet({
  open,
  onOpenChange,
  slug,
  token,
  hallName,
  hall,
  currency,
  basket,
  session,
  onRequireSignIn,
  onEditProfile,
  onRefused,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  slug: string
  token: string
  hallName: string
  hall: FoodHall
  currency: string
  basket: HallBasket
  session: GuestSession | null
  onRequireSignIn: () => void
  onEditProfile: () => void
  /** Something may have gone off since the page opened. */
  onRefused: () => void
}) {
  const { t } = useGuestLanguage()
  const [diningType, setDiningType] = useState<DiningType>("DINE_IN")
  const [notes, setNotes] = useState<Partial<Record<string, string>>>({})
  // Null until the guest touches the tick box.
  const [shareChoice, setShareChoice] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Stays on while the browser leaves for Paystack, so the slider can't be reused.
  const [redirecting, setRedirecting] = useState(false)
  const retryKey = useRef(createRetryKey())
  const [checkout, { loading }] = useMutation(START_HALL_CHECKOUT)

  const carts = useMemo(() => toHallCarts(basket.parts), [basket.parts])
  const priced = useQuery(GUEST_PRICE_HALL_CART, {
    variables: { slug, token, carts },
    skip: !open || carts.length === 0,
    fetchPolicy: "network-only",
  })
  const price = priced.data?.guestPriceHallCart
  const total = price?.total ?? basket.estimate

  const vendorOf = (part: HallBasketPart) =>
    hall.vendors.find(({ restaurant }) => restaurant.slug === part.slug)
  const allOpen = basket.parts.every((part) => vendorOf(part)?.acceptingOrders)

  const account = session?.account
  const phone = account?.phone ?? account?.contactPhone
  // Typing a number for order texts is asking for them. Signing in with one is not.
  const shareContact = Boolean(phone) && (shareChoice ?? !account?.phone)
  const dietary = account
    ? [...account.allergies, ...account.dietaryPreferences]
    : []

  const pay = async () => {
    setError(null)
    const input = {
      slug,
      token,
      carts: toHallCarts(basket.parts, notes),
      diningType,
      shareContactWithRestaurant: shareContact,
      expectedTotal: total,
    }
    try {
      const { data } = await checkout({
        variables: {
          input: { ...input, idempotencyKey: retryKey.current.keyFor(input) },
        },
      })
      const url = data?.startHallCheckout.authorizationUrl
      if (!url) throw new Error("Payment could not be started. Try again.")
      retryKey.current.reset()
      setRedirecting(true)
      window.location.assign(url)
    } catch (failure) {
      // A request that failed at Paystack can't be used again.
      retryKey.current.reset()
      setError(errorMessage(failure))
      onRefused()
      priced.refetch().catch(() => undefined)
    }
  }

  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("Your order")}
      description={hallName}
      footer={
        basket.parts.length > 0 ? (
          <div className="space-y-2">
            <GuestError
              message={
                error ?? (priced.error ? errorMessage(priced.error) : null)
              }
            />
            {hall.atMomoPaused && allOpen ? (
              <AtNotice cashAllowed={false} />
            ) : null}
            {!allOpen ? (
              <GuestButton className="w-full" disabled>
                {t("Remove what isn't available to continue")}
              </GuestButton>
            ) : session ? (
              <SlideToPay
                label={t("Slide to pay {amount}", {
                  amount: formatMoney(total, currency),
                })}
                busy={loading || redirecting}
                // The guest agrees to the API's price, never to our estimate.
                disabled={!price || priced.loading}
                onConfirm={() => void pay()}
              />
            ) : (
              <GuestButton className="w-full" onClick={onRequireSignIn}>
                {t("Continue to order")}
              </GuestButton>
            )}
            <p className="text-center text-xs text-neutral-400">
              {t(
                "Pay once with mobile money. Each vendor starts once payment clears."
              )}
            </p>
          </div>
        ) : null
      }
    >
      {basket.parts.length === 0 ? (
        <div className="py-10 text-center text-neutral-500">
          <BagIcon className="mx-auto mb-3 size-10 text-neutral-300" />
          {t("Your order is empty. Add something from the menu.")}
        </div>
      ) : (
        <div className="space-y-5">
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
                onClick={() => setDiningType(value)}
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

          {basket.parts.map((part) => (
            <VendorPart
              key={part.slug}
              part={part}
              currency={currency}
              total={
                price?.parts.find(
                  ({ restaurant }) => restaurant.slug === part.slug
                )?.cart.total ?? estimateTotal(part.lines)
              }
              open={vendorOf(part)?.acceptingOrders ?? false}
              allergies={account?.allergies ?? NO_ALLERGIES}
              note={notes[part.slug] ?? ""}
              onNote={(note) =>
                setNotes((current) => ({ ...current, [part.slug]: note }))
              }
              onUpdate={(key, quantity) =>
                basket.update(part.slug, key, quantity)
              }
            />
          ))}

          <div className="flex justify-between rounded-2xl bg-neutral-50 p-4 font-semibold">
            <span>{t("Total")}</span>
            <span>{formatMoney(total, currency)}</span>
          </div>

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

          {phone ? (
            <label className="flex items-start gap-3 text-sm text-neutral-600">
              <input
                type="checkbox"
                checked={shareContact}
                onChange={(event) => setShareChoice(event.target.checked)}
                className="mt-0.5 size-4 accent-neutral-900"
              />
              <span>
                {t(
                  "Text {phone} when each order is ready. The vendors you order from will keep your number.",
                  { phone }
                )}
              </span>
            </label>
          ) : null}
        </div>
      )}
    </GuestSheet>
  )
}

function VendorPart({
  part,
  currency,
  total,
  open,
  allergies,
  note,
  onNote,
  onUpdate,
}: {
  part: HallBasketPart
  currency: string
  total: number
  open: boolean
  allergies: string[]
  note: string
  onNote: (note: string) => void
  onUpdate: (key: string, quantity: number) => void
}) {
  const { t, menuText } = useGuestLanguage()
  const diet = useQuery(GUEST_MENU_DIET, {
    variables: { slug: part.slug },
    skip: allergies.length === 0,
    fetchPolicy: "no-cache",
  }).data?.guestMenu.items
  return (
    <section aria-label={part.name}>
      <div className="flex justify-between gap-3">
        <h3 className="font-heading text-lg font-bold">{part.name}</h3>
        <span className="font-semibold">{formatMoney(total, currency)}</span>
      </div>
      {!open ? (
        <p role="status" className="text-sm font-semibold text-amber-800">
          {t("Not taking orders right now")}
        </p>
      ) : null}
      <ul className="divide-y divide-neutral-100">
        {part.lines.map((line) => {
          const warning = allergyWarning(
            diet?.find(({ id }) => id === line.menuItemId),
            allergies,
            t
          )?.text
          return (
            <li key={line.key} className="flex gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{menuText(line.name)}</p>
                <OriginalText of={line.name} />
                {warning ? (
                  <p className="text-sm font-semibold text-amber-800">
                    {warning}
                  </p>
                ) : null}
                {line.modifiers.length > 0 ? (
                  <p className="text-sm text-neutral-500">
                    {line.modifiers.map((mod) => menuText(mod.name)).join(", ")}
                  </p>
                ) : null}
                {line.notes ? (
                  <p className="text-sm text-neutral-400 italic">
                    “{line.notes}”
                  </p>
                ) : null}
                <p className="mt-1 text-sm text-neutral-700">
                  {formatMoney(estimateTotal([line]), currency)}
                </p>
              </div>
              <div className="flex h-9 items-center self-center rounded-full bg-neutral-100">
                <button
                  type="button"
                  aria-label={t("One fewer {name}", {
                    name: menuText(line.name),
                  })}
                  className="grid size-9 place-items-center"
                  onClick={() => onUpdate(line.key, line.quantity - 1)}
                >
                  <MinusIcon weight="bold" className="size-3.5" />
                </button>
                <span className="w-5 text-center text-sm font-semibold tabular-nums">
                  {line.quantity}
                </span>
                <button
                  type="button"
                  aria-label={t("One more {name}", {
                    name: menuText(line.name),
                  })}
                  className="grid size-9 place-items-center"
                  onClick={() => onUpdate(line.key, line.quantity + 1)}
                >
                  <PlusIcon weight="bold" className="size-3.5" />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <input
        aria-label={t("Note for {name}", { name: part.name })}
        placeholder={t("Note for {name}", { name: part.name })}
        value={note}
        maxLength={MAX_NOTE_LENGTH}
        onChange={(event) => onNote(event.target.value)}
        className="h-11 w-full rounded-2xl border border-neutral-200 px-4 text-base outline-none placeholder:text-neutral-400 focus:border-neutral-900"
      />
    </section>
  )
}
