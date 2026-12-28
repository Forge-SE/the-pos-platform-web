import { useEffect, useMemo, useState } from "react"
import { CheckIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { OriginalText, useGuestLanguage } from "@/features/guest/guest-language"
import { MAX_LINE_QUANTITY, MAX_NOTE_LENGTH } from "@/features/guest/cart"
import { allergenLine } from "@/features/guest/allergies"
import { unavailableLabel } from "@/features/guest/menu-cards"
import type { NewCartLine } from "@/features/guest/cart"
import { GuestButton, GuestSheet } from "@/features/guest/guest-sheet"
import { formatMoney } from "@/features/guest/money"
import type { GuestMenuItem } from "@/features/guest/operations"

/** Which option groups still need a choice before the item can be added. */
export function missingGroups(
  item: GuestMenuItem,
  selected: Partial<Record<string, string[]>>
) {
  return item.modifierGroups.filter(
    (group) => (selected[group.id]?.length ?? 0) < group.minSelections
  )
}

/** What the item contains, and louder when it matters to this guest. */
function AllergenBox({
  item,
  allergyNotes,
}: {
  item: GuestMenuItem
  allergyNotes?: string | null
}) {
  const { t, menuText } = useGuestLanguage()
  const warning = item.allergyWarning
  const line = allergenLine(item.diet, t)
  const unknown = !item.diet?.allergens
  const translated =
    menuText(item.name) !== item.name ||
    menuText(item.description ?? "") !== (item.description ?? "")
  return (
    <div
      className={cn(
        "mb-4 rounded-2xl px-4 py-3 text-sm",
        warning?.contains
          ? "bg-red-50 text-red-800"
          : warning || allergyNotes
            ? "bg-amber-50 text-amber-900"
            : "bg-neutral-100 text-neutral-700"
      )}
    >
      {warning?.contains ? (
        <p className="font-semibold">
          {t("{warning}, which you told us you're allergic to.", {
            warning: warning.text,
          })}
        </p>
      ) : null}
      {warning?.contains && line === warning.text ? null : (
        <p>
          {unknown ? `${line}. ${t("Nobody has checked this one.")}` : line}
        </p>
      )}
      {item.modifierGroups.length > 0 && !unknown ? (
        <p>{t("Choices and extras can add others, so ask staff.")}</p>
      ) : null}
      {allergyNotes ? (
        <p>
          {t("We can't check your own note, so tell staff: “{note}”", {
            note: allergyNotes,
          })}
        </p>
      ) : null}
      {translated ? (
        <p>
          {t(
            "Menu translations can be wrong. If you have an allergy, check the original or ask staff."
          )}
        </p>
      ) : null}
    </div>
  )
}

export function ItemSheet({
  item,
  currency,
  canOrder,
  allergyNotes,
  onClose,
  onAdd,
}: {
  item: GuestMenuItem | null
  currency: string
  canOrder: boolean
  /** What the guest wrote about their allergies, which we can't check for them. */
  allergyNotes?: string | null
  onClose: () => void
  onAdd: (line: NewCartLine) => void
}) {
  const { t, menuText } = useGuestLanguage()
  const [selected, setSelected] = useState<Partial<Record<string, string[]>>>(
    {}
  )
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState("")

  useEffect(() => {
    setSelected({})
    setQuantity(1)
    setNotes("")
  }, [item?.id])

  const modifiers = useMemo(() => {
    if (!item) return []
    return item.modifierGroups.flatMap((group) =>
      group.options
        .filter((option) => selected[group.id]?.includes(option.id))
        .map((option) => ({
          id: option.id,
          name: option.name,
          priceDelta: option.priceDelta,
        }))
    )
  }, [item, selected])

  if (!item) return null
  const unit =
    item.price + modifiers.reduce((sum, option) => sum + option.priceDelta, 0)
  const missing = missingGroups(item, selected)

  const toggle = (groupId: string, optionId: string, max: number) =>
    setSelected((current) => {
      const chosen = current[groupId] ?? []
      if (chosen.includes(optionId))
        return { ...current, [groupId]: chosen.filter((id) => id !== optionId) }
      if (max === 1) return { ...current, [groupId]: [optionId] }
      if (chosen.length >= max) return current
      return { ...current, [groupId]: [...chosen, optionId] }
    })

  return (
    <GuestSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={menuText(item.name)}
      description={
        <>
          <OriginalText of={item.name} />
          {formatMoney(item.price, currency)}
        </>
      }
      footer={
        <div className="flex items-center gap-3">
          <div className="flex h-12 items-center rounded-full border border-neutral-200">
            <button
              type="button"
              aria-label={t("One fewer")}
              className="grid size-12 place-items-center disabled:opacity-30"
              disabled={quantity <= 1}
              onClick={() => setQuantity((value) => value - 1)}
            >
              <MinusIcon weight="bold" />
            </button>
            <span className="w-6 text-center font-semibold tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              aria-label={t("One more")}
              className="grid size-12 place-items-center disabled:opacity-30"
              disabled={quantity >= MAX_LINE_QUANTITY}
              onClick={() => setQuantity((value) => value + 1)}
            >
              <PlusIcon weight="bold" />
            </button>
          </div>
          <GuestButton
            className="flex-1"
            disabled={!canOrder || !item.available || missing.length > 0}
            onClick={() => {
              onAdd({
                menuItemId: item.id,
                name: item.name,
                unitPrice: item.price,
                imageUrl: item.imageUrl,
                quantity,
                modifiers,
                notes: notes.trim(),
              })
              onClose()
            }}
          >
            {!item.available
              ? t(unavailableLabel(item))
              : missing.length > 0
                ? t("Choose {name}", {
                    name: menuText(missing[0].name).toLowerCase(),
                  })
                : `${t("Add")} · ${formatMoney(unit * quantity, currency)}`}
          </GuestButton>
        </div>
      }
    >
      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt=""
          className="mb-4 aspect-[4/3] w-full rounded-[14px] bg-neutral-100 object-cover"
        />
      ) : null}
      {item.description ? (
        <p className="mb-4 text-[15px] leading-relaxed text-neutral-600">
          {menuText(item.description)}
        </p>
      ) : null}
      {item.description && menuText(item.description) !== item.description ? (
        <details className="-mt-2 mb-4 text-sm text-neutral-500">
          <summary className="cursor-pointer underline underline-offset-4">
            {t("Original description")}
          </summary>
          <p lang="en" className="mt-1">
            {item.description}
          </p>
        </details>
      ) : null}
      {item.preparationTimeMinutes ? (
        <p className="mb-4 text-sm text-neutral-500">
          {t("Takes about {minutes} min to make", {
            minutes: item.preparationTimeMinutes,
          })}
        </p>
      ) : null}

      <AllergenBox item={item} allergyNotes={allergyNotes} />

      <div className="space-y-5">
        {item.modifierGroups.map((group) => {
          const chosen = selected[group.id] ?? []
          const rule =
            group.minSelections > 0
              ? group.maxSelections === 1
                ? t("Required")
                : t("Choose {min}–{max}", {
                    min: group.minSelections,
                    max: group.maxSelections,
                  })
              : group.maxSelections === 1
                ? t("Optional")
                : t("Up to {max}", { max: group.maxSelections })
          return (
            <fieldset key={group.id}>
              <legend className="mb-2 flex w-full items-center justify-between">
                <span className="font-semibold">{menuText(group.name)}</span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    group.minSelections > 0 &&
                      chosen.length < group.minSelections
                      ? "bg-amber-100 text-amber-800"
                      : "bg-neutral-100 text-neutral-500"
                  )}
                >
                  {rule}
                </span>
              </legend>
              <div className="divide-y divide-neutral-100 rounded-2xl border border-neutral-100">
                {group.options.map((option) => {
                  const on = chosen.includes(option.id)
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role={group.maxSelections === 1 ? "radio" : "checkbox"}
                      aria-checked={on}
                      onClick={() =>
                        toggle(group.id, option.id, group.maxSelections)
                      }
                      className="flex w-full items-center gap-3 px-4 py-3 text-left"
                    >
                      <span
                        className={cn(
                          "grid size-5 shrink-0 place-items-center border transition",
                          group.maxSelections === 1
                            ? "rounded-full"
                            : "rounded-md",
                          on
                            ? "border-neutral-900 bg-neutral-900 text-white"
                            : "border-neutral-300"
                        )}
                      >
                        {on ? (
                          <CheckIcon weight="bold" className="size-3" />
                        ) : null}
                      </span>
                      <span className="flex-1">
                        {menuText(option.name)}
                        <OriginalText of={option.name} />
                      </span>
                      {option.priceDelta ? (
                        <span className="text-sm text-neutral-500">
                          +{formatMoney(option.priceDelta, currency)}
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )
        })}

        <label className="block">
          <span className="mb-2 block font-semibold">
            {t("Note for the kitchen")}
          </span>
          <textarea
            value={notes}
            maxLength={MAX_NOTE_LENGTH}
            onChange={(event) => setNotes(event.target.value)}
            rows={2}
            placeholder={t("No onions, extra spicy…")}
            className="w-full resize-none rounded-2xl border border-neutral-200 px-4 py-3 outline-none placeholder:text-neutral-300 focus:border-neutral-900"
          />
        </label>
      </div>
    </GuestSheet>
  )
}
