import { useState } from "react"
import {
  CaretRightIcon,
  CheckIcon,
  MinusIcon,
  PlusIcon,
} from "@phosphor-icons/react"

import { MotionValue } from "@/components/motion/motion-value"
import { cn } from "@/lib/utils"
import { guestText, useGuestLanguage } from "@/features/guest/guest-language"
import { formatMoney, parseCashAmount } from "@/features/guest/money"
import type {
  GuestBill,
  GuestBillItem,
  TableShare,
} from "@/features/guest/operations"
import { SlideToPay } from "@/features/guest/slide-to-pay"
import { TipPicker } from "@/features/guest/tip-picker"
import type { Tip } from "@/features/guest/tip-picker"
import {
  AmountArt,
  EqualArt,
  ItemsArt,
  SplitRing,
} from "@/features/guest/split-art"

const MAX_PEOPLE = 20
const MIN_AMOUNT = 100

export type ShareMode = "all" | "equal" | "items" | "amount"

/** What some of a line costs. Matches how the API works it out. */
export function itemsPrice(item: GuestBillItem, quantity: number) {
  if (quantity >= item.left) return item.leftAmount
  return Math.min(
    item.leftAmount,
    Math.round((item.amount * quantity) / item.quantity)
  )
}

/** One equal share of what is left, given who has paid theirs. */
export function equalShare(bill: GuestBill, people: number) {
  const paid = people === bill.splitPeople ? bill.splitPaid : 0
  return Math.ceil(payable(bill) / (people - paid))
}

/** What nobody has paid, or is paying now. */
export const payable = (bill: GuestBill) =>
  Math.max(0, bill.remaining - bill.beingPaid)

export interface Share {
  mode: ShareMode
  setMode: (mode: ShareMode) => void
  people: number
  setPeople: (people: number) => void
  /** Opens the equal split the table already started. */
  joinSplit: () => void
  /** How many of an item this guest is paying for. */
  quantityOf: (item: GuestBillItem) => number
  setQuantity: (item: GuestBillItem, quantity: number) => void
  text: string
  setText: (text: string) => void
  /** What the guest pays before any tip, in pesewas. */
  amount: number
  problem: string | null
  /** What to ask the API for. Null for everything that is left. */
  input: TableShare | null
}

/** The part of the table's bill this guest is paying. */
export function useShare(
  bill: GuestBill | undefined,
  startAt: ShareMode = "all"
): Share {
  const [mode, setMode] = useState<ShareMode>(startAt)
  const [chosenPeople, setPeople] = useState<number | null>(null)
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [text, setText] = useState("")

  const left = bill ? payable(bill) : 0
  const people = chosenPeople ?? bill?.splitPeople ?? 2
  // Starts with what the guest ordered, less anything others are paying for.
  const quantityOf = (item: GuestBillItem) =>
    Math.min(item.left, quantities[item.id] ?? (item.mine ? item.left : 0))
  const base = {
    mode,
    setMode,
    people,
    setPeople,
    joinSplit: () => {
      setPeople(null)
      setMode("equal")
    },
    quantityOf,
    setQuantity: (item: GuestBillItem, quantity: number) =>
      setQuantities((current) => ({ ...current, [item.id]: quantity })),
    text,
    setText,
  }
  if (!bill || mode === "all")
    return { ...base, amount: left, problem: null, input: null }

  if (mode === "equal")
    return {
      ...base,
      amount: equalShare(bill, people),
      problem: null,
      input: { people },
    }

  if (mode === "items") {
    const chosen = bill.items
      .map((item) => ({ item, quantity: quantityOf(item) }))
      .filter(({ quantity }) => quantity > 0)
    const total = chosen.reduce(
      (sum, { item, quantity }) => sum + itemsPrice(item, quantity),
      0
    )
    return {
      ...base,
      amount: Math.min(total, left),
      problem: null,
      input: {
        items: chosen.map(({ item, quantity }) => ({ id: item.id, quantity })),
      },
    }
  }

  const typed = parseCashAmount(text) ?? 0
  return {
    ...base,
    amount: typed,
    problem:
      typed > left
        ? guestText("That's more than what's left to pay.")
        : typed > 0 && typed < MIN_AMOUNT && typed !== left
          ? guestText("Pay at least 1.00.")
          : null,
    input: { amount: typed },
  }
}

/** The ways to split, each with a drawing. */
export function SplitChoices({
  onChoose,
}: {
  onChoose: (mode: Exclude<ShareMode, "all">) => void
}) {
  const { t } = useGuestLanguage()
  return (
    <ul className="space-y-3">
      {CHOICES.map(({ mode, title, detail, Art }, index) => (
        <li
          key={mode}
          className="motion-enter"
          style={{ animationDelay: `${index * 50}ms` }}
        >
          <button
            type="button"
            onClick={() => onChoose(mode)}
            className="flex w-full items-center gap-4 rounded-3xl bg-neutral-50 p-4 text-left transition active:scale-[0.98]"
          >
            <Art className="h-16 w-[5.4rem]" />
            <span className="min-w-0 flex-1">
              <span className="block font-heading text-lg font-bold">
                {t(title)}
              </span>
              <span className="block text-sm text-neutral-600">
                {t(detail)}
              </span>
            </span>
            <CaretRightIcon
              weight="bold"
              className="size-4 shrink-0 text-neutral-500"
            />
          </button>
        </li>
      ))}
    </ul>
  )
}

const CHOICES = [
  {
    mode: "equal",
    title: guestText("Split equally"),
    detail: guestText("Everyone pays the same."),
    Art: EqualArt,
  },
  {
    mode: "items",
    title: guestText("Pay for my items"),
    detail: guestText("Tick what you had."),
    Art: ItemsArt,
  },
  {
    mode: "amount",
    title: guestText("Pay an amount"),
    detail: guestText("Put in what you like."),
    Art: AmountArt,
  },
] as const

export const SPLIT_TITLE: Record<Exclude<ShareMode, "all">, string> = {
  equal: "Split equally",
  items: "Pay for my items",
  amount: "Pay an amount",
}

/** Where a guest sets the share they chose. */
export function SharePicker(props: {
  bill: GuestBill
  share: Share
  currency: string
}) {
  const { mode } = props.share
  return (
    <div key={mode} className="motion-enter">
      {mode === "equal" ? (
        <EqualPicker {...props} />
      ) : mode === "items" ? (
        <ItemPicker {...props} />
      ) : (
        <AmountPicker {...props} />
      )}
    </div>
  )
}

/** The tip, and the slider that pays the chosen share. */
export function PayShare({
  share,
  tip,
  tipPercents,
  currency,
  busy,
  onPay,
}: {
  share: Share
  tip: Tip
  tipPercents: number[]
  currency: string
  busy: boolean
  onPay: () => void
}) {
  const { t } = useGuestLanguage()
  return (
    <>
      <TipPicker percents={tipPercents} tip={tip} currency={currency} />
      <SlideToPay
        label={
          share.amount > 0
            ? t("Slide to pay {amount}", {
                amount: formatMoney(share.amount + tip.amount, currency),
              })
            : share.mode === "items"
              ? t("Choose your items")
              : t("Enter an amount")
        }
        busy={busy}
        disabled={
          share.amount <= 0 || Boolean(share.problem) || Boolean(tip.problem)
        }
        onConfirm={onPay}
      />
    </>
  )
}

export function EqualPicker({
  bill,
  share,
  currency,
}: {
  bill: GuestBill
  share: Share
  currency: string
}) {
  const { t } = useGuestLanguage()
  const taken = share.people === bill.splitPeople ? bill.splitPaid : 0
  return (
    <div className="space-y-4 pb-2 text-center">
      <SplitRing people={share.people} taken={taken}>
        <span className="font-heading text-lg font-bold tabular-nums">
          <MotionValue value={formatMoney(share.amount, currency)} />
        </span>
        <span className="text-sm text-neutral-600">{t("each")}</span>
      </SplitRing>
      <div className="flex items-center justify-center gap-4">
        <span className="text-sm font-semibold">{t("People paying")}</span>
        <Stepper
          label={t("people")}
          value={share.people}
          min={2}
          max={MAX_PEOPLE}
          onChange={share.setPeople}
        />
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-neutral-600">
        {taken > 0
          ? t("{taken} of {people} shares already taken", {
              taken,
              people: share.people,
            })
          : null}
      </p>
    </div>
  )
}

export function AmountPicker({
  bill,
  share,
  currency,
}: {
  bill: GuestBill
  share: Share
  currency: string
}) {
  const { t } = useGuestLanguage()
  const left = payable(bill)
  const quick = [Math.ceil(left / 200) * 100, 5000, 10_000].filter(
    (amount, index, all) =>
      amount >= MIN_AMOUNT && amount < left && all.indexOf(amount) === index
  )
  return (
    <div className="space-y-4 pb-2 text-center">
      <AmountArt className="mx-auto h-20 w-[6.7rem]" />
      <label className="block">
        <span className="text-sm text-neutral-600">
          {t("Up to {max}", { max: formatMoney(left, currency) })}
        </span>
        <span className="mt-1 flex items-center rounded-3xl border border-neutral-200 px-5 focus-within:border-neutral-900">
          <span aria-hidden className="text-lg font-semibold text-neutral-500">
            {currency}
          </span>
          <input
            aria-label={t("Amount in {currency}", { currency })}
            inputMode="decimal"
            placeholder="0.00"
            value={share.text}
            onChange={(event) => share.setText(event.target.value)}
            className="h-16 min-w-0 flex-1 bg-transparent pr-9 text-center font-heading text-3xl font-bold outline-none placeholder:text-neutral-300"
          />
        </span>
      </label>
      {quick.length > 0 ? (
        <div className="flex justify-center gap-2">
          {quick.map((amount, index) => (
            <button
              key={amount}
              type="button"
              onClick={() => share.setText(String(amount / 100))}
              className="h-10 rounded-full border border-neutral-200 px-4 text-sm font-semibold transition active:scale-95"
            >
              {index === 0 ? t("Half") : formatMoney(amount, currency)}
            </button>
          ))}
        </div>
      ) : null}
      {share.problem ? (
        <p role="alert" className="text-sm font-medium text-neutral-700">
          {t(share.problem)}
        </p>
      ) : null}
    </div>
  )
}

export function ItemPicker({
  bill,
  share,
  currency,
}: {
  bill: GuestBill
  share: Share
  currency: string
}) {
  return (
    <ul className="divide-y divide-neutral-100">
      {bill.items
        .filter((item) => item.amount > 0)
        .map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            quantity={share.quantityOf(item)}
            currency={currency}
            onChange={(quantity) => share.setQuantity(item, quantity)}
          />
        ))}
    </ul>
  )
}

function ItemRow({
  item,
  quantity,
  currency,
  onChange,
}: {
  item: GuestBillItem
  quantity: number
  currency: string
  onChange: (quantity: number) => void
}) {
  const { t, menuText } = useGuestLanguage()
  const name = menuText(item.name)
  const who = item.takenBy.join(", ") || t("someone else")
  if (item.left === 0 || item.leftAmount === 0)
    return (
      <li className="flex min-h-14 items-center gap-3 text-sm text-neutral-500">
        <span className="motion-success grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckIcon weight="bold" className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            {item.quantity > 1 ? `${item.quantity}× ` : ""}
            {name}
          </span>
          <span className="block">{t("Covered by {who}", { who })}</span>
        </span>
        <span className="shrink-0 line-through">
          {formatMoney(item.amount, currency)}
        </span>
      </li>
    )
  const price = formatMoney(itemsPrice(item, quantity || item.left), currency)
  if (item.quantity > 1)
    return (
      <li className="flex min-h-14 items-center gap-3 py-1 text-sm">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{name}</span>
          <span className="block text-neutral-600">
            {item.left < item.quantity
              ? t("{chosen} of {count} left", {
                  chosen: quantity,
                  count: item.left,
                })
              : t("{chosen} of {count}", {
                  chosen: quantity,
                  count: item.left,
                })}{" "}
            · {price}
          </span>
        </span>
        <Stepper
          label={name}
          value={quantity}
          min={0}
          max={item.left}
          onChange={onChange}
        />
      </li>
    )
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={quantity > 0}
        onClick={() => onChange(quantity > 0 ? 0 : 1)}
        className="flex min-h-14 w-full items-center gap-3 text-left text-sm"
      >
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full border transition-colors",
            quantity > 0
              ? "border-guest-accent bg-guest-accent text-guest-on-accent"
              : "border-neutral-300"
          )}
        >
          {quantity > 0 ? (
            <CheckIcon weight="bold" className="motion-success size-3.5" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1 font-semibold">{name}</span>
        <span className="shrink-0 text-neutral-600">{price}</span>
      </button>
    </li>
  )
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  const { t } = useGuestLanguage()
  const button =
    "grid size-11 place-items-center rounded-full bg-neutral-100 text-neutral-900 transition active:scale-95 disabled:opacity-40"
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label={t("Fewer: {label}", { label })}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className={button}
      >
        <MinusIcon weight="bold" className="size-4" />
      </button>
      <span className="w-7 text-center font-semibold tabular-nums">
        <MotionValue value={value} />
      </span>
      <button
        type="button"
        aria-label={t("More: {label}", { label })}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        <PlusIcon weight="bold" className="size-4" />
      </button>
    </div>
  )
}
