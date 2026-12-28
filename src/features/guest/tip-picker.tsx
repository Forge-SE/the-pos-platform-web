import { useState } from "react"

import { cn } from "@/lib/utils"
import { guestText, useGuestLanguage } from "@/features/guest/guest-language"
import { formatMoney, parseCashAmount } from "@/features/guest/money"

type TipChoice = number | "custom" | "none" | null

export interface Tip {
  choice: TipChoice
  setChoice: (choice: TipChoice) => void
  text: string
  setText: (text: string) => void
  /** What the guest adds to the bill, in pesewas. */
  amount: number
  /** Why this tip can't be paid. */
  problem: string | null
}

/** The guest's tip on a bill. Nothing is chosen for them. */
export function useTip(percents: number[], bill: number): Tip {
  const [choice, setChoice] = useState<TipChoice>(null)
  const [text, setText] = useState("")
  const typed = parseCashAmount(text)
  const amount =
    percents.length === 0
      ? 0
      : typeof choice === "number"
        ? Math.round((bill * choice) / 100)
        : choice === "custom"
          ? (typed ?? 0)
          : 0
  const problem =
    amount > bill
      ? guestText("The tip can't be more than the bill.")
      : choice === "custom" && text.trim() && typed === null && !isZero(text)
        ? guestText("Enter an amount, like 5 or 2.50.")
        : null
  return { choice, setChoice, text, setText, amount, problem }
}

const isZero = (text: string) => Number(text) === 0

export function TipPicker({
  percents,
  tip,
  currency,
}: {
  percents: number[]
  tip: Tip
  currency: string
}) {
  const { t } = useGuestLanguage()
  if (percents.length === 0) return null
  const options: { value: TipChoice; label: string }[] = [
    ...percents.map((percent) => ({ value: percent, label: `${percent}%` })),
    { value: "custom", label: t("Other") },
    { value: "none", label: t("No tip") },
  ]
  return (
    <fieldset className="pb-1">
      <legend className="mb-2 flex w-full items-center justify-between text-sm">
        <span className="font-semibold">{t("Add a tip?")}</span>
        {tip.amount > 0 && !tip.problem ? (
          <span className="text-neutral-600">
            {formatMoney(tip.amount, currency)}
          </span>
        ) : null}
      </legend>
      <div className="flex gap-1.5">
        {options.map(({ value, label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={tip.choice === value}
            onClick={() => tip.setChoice(value)}
            className={cn(
              "h-11 min-w-0 flex-1 rounded-full border text-sm font-semibold whitespace-nowrap",
              tip.choice === value
                ? "border-neutral-900 bg-neutral-900 text-white"
                : "border-neutral-200"
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {tip.choice === "custom" ? (
        <input
          aria-label={t("Tip in {currency}", { currency })}
          inputMode="decimal"
          placeholder={t("Tip in {currency}", { currency })}
          value={tip.text}
          onChange={(event) => tip.setText(event.target.value)}
          className="mt-2 h-12 w-full rounded-2xl border border-neutral-200 px-4 outline-none focus:border-neutral-900"
        />
      ) : null}
      {tip.problem ? (
        <p role="alert" className="mt-2 text-sm font-medium text-neutral-700">
          {t(tip.problem)}
        </p>
      ) : null}
    </fieldset>
  )
}
