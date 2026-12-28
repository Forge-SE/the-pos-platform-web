import {
  ArrowCounterClockwiseIcon,
  ForkKnifeIcon,
  LightningIcon,
  PlusIcon,
  WarningIcon,
} from "@phosphor-icons/react"

import { backAt, isOff } from "@/features/menu/category-pause"
import type { CSSProperties, KeyboardEvent } from "react"

import { cn } from "@/lib/utils"
import {
  OriginalText,
  guestText,
  useGuestLanguage,
} from "@/features/guest/guest-language"
import type { ResolvedTheme } from "@/features/guest/guest-theme"
import { formatMoney } from "@/features/guest/money"
import type {
  GuestMenuCategory,
  GuestMenuItem,
} from "@/features/guest/operations"

const TINTS = ["#ccfbf1", "#fef3c7", "#ffe4e6", "#ede9fe", "#e0f2fe", "#ecfccb"]

/** The colour behind an item, from the restaurant's theme when it sets one. */
export function tintStyle(index: number): CSSProperties {
  const slot = index % TINTS.length
  return {
    backgroundColor: `var(--guest-tint-${slot + 1}, ${TINTS[slot]})`,
    color: `var(--guest-tint-ink-${slot + 1}, #171717)`,
  }
}

/** Stands in for a photo the restaurant hasn't added. */
export const NoPhoto = () => (
  <span className="grid size-full place-items-center">
    <ForkKnifeIcon weight="light" className="size-10 opacity-35" />
  </span>
)

/** Shown to a guest with saved allergies, wherever the item is. */
export function AllergyNote({
  item,
  className,
}: {
  item: GuestMenuItem
  className?: string
}) {
  const warning = item.allergyWarning
  if (!warning) return null
  return (
    <span
      className={cn(
        "mt-1 flex items-start gap-1 text-xs font-semibold",
        warning.contains ? "text-red-700" : "text-amber-800",
        className
      )}
    >
      <WarningIcon
        aria-hidden
        weight="fill"
        className="mt-px size-3.5 shrink-0"
      />
      <span>
        {warning.text}
        <OriginalText of={item.name} className="text-xs" />
      </span>
    </span>
  )
}

export type ItemBadge = "reorder" | "quick" | null

/** Small honest tags: items you ordered before, and items that are quick to make. */
export function badgeFor(
  item: GuestMenuItem,
  reorderNames: Set<string>
): ItemBadge {
  if (reorderNames.has(item.name.toLowerCase())) return "reorder"
  if (item.preparationTimeMinutes != null && item.preparationTimeMinutes <= 10)
    return "quick"
  return null
}

function Badge({ badge }: { badge: ItemBadge }) {
  const { t } = useGuestLanguage()
  if (badge === "reorder")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-neutral-800 shadow-sm">
        <ArrowCounterClockwiseIcon weight="bold" className="size-3" />
        {t("Reorder")}
      </span>
    )
  if (badge === "quick")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-neutral-800 shadow-sm">
        <LightningIcon weight="fill" className="size-3" />
        {t("Quick")}
      </span>
    )
  return null
}

function QuickAdd({
  label,
  onClick,
  className = "absolute right-2 bottom-2",
}: {
  label: string
  onClick: () => void
  className?: string
}) {
  const { t } = useGuestLanguage()
  return (
    <button
      type="button"
      aria-label={t("Add {name}", { name: label })}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      className={cn(
        "grid size-10 place-items-center rounded-full bg-white text-neutral-900 shadow-md ring-1 ring-black/5 transition active:scale-90",
        className
      )}
    >
      <PlusIcon weight="bold" className="size-4" />
    </button>
  )
}

/**
 * Every available item gets a "+" while the guest can order. Items with
 * options open their sheet from it; before, they had no "+" and looked as if
 * they couldn't be added.
 */
function usePlusLabel() {
  const { t, menuText } = useGuestLanguage()
  return (name: string, quickAdd: (() => void) | null) =>
    quickAdd
      ? menuText(name)
      : t("{name}, choose options", { name: menuText(name) })
}

export function FeaturedCard({
  item,
  index,
  badge,
  currency,
  onOpen,
  canOrder,
  onQuickAdd,
}: {
  item: GuestMenuItem
  index: number
  badge: ItemBadge
  currency: string
  onOpen: () => void
  canOrder: boolean
  onQuickAdd: (() => void) | null
}) {
  const { t, menuText } = useGuestLanguage()
  const plusLabel = usePlusLabel()
  return (
    <div className="w-[148px] shrink-0">
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") onOpen()
        }}
        className={cn(
          "relative aspect-square overflow-hidden rounded-[var(--guest-card-radius)] outline-none focus-visible:ring-2 focus-visible:ring-neutral-900",
          !item.available && "opacity-50"
        )}
        style={tintStyle(index)}
      >
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <NoPhoto />
        )}
        <div className="absolute top-2 left-2">
          {item.available ? (
            <Badge badge={badge} />
          ) : (
            <span className="rounded-full bg-neutral-900 px-2 py-1 text-[11px] font-semibold text-white">
              {t(unavailableLabel(item))}
            </span>
          )}
        </div>
        {canOrder && item.available ? (
          <QuickAdd
            label={plusLabel(item.name, onQuickAdd)}
            onClick={onQuickAdd ?? onOpen}
          />
        ) : null}
      </div>
      <p className="mt-2 truncate text-[15px] font-semibold">
        {menuText(item.name)}
      </p>
      <p className="text-sm text-neutral-500">
        {formatMoney(item.price, currency)}
      </p>
      <AllergyNote item={item} />
    </div>
  )
}

/** Why an item can't be ordered: its category is off, or it ran out. */
export function unavailableLabel(item: GuestMenuItem) {
  if (item.categoryOff) return guestText("Not served now")
  return item.pausedNow ? guestText("Paused for now") : guestText("Sold out")
}

/** Under a category's name while the restaurant isn't serving it. */
export function CategoryOffNote({ category }: { category: GuestMenuCategory }) {
  const { t } = useGuestLanguage()
  if (!isOff(category)) return null
  return (
    <p className="mt-0.5 text-sm text-neutral-500">
      {t("Not served right now")}
      {category.offUntil
        ? ` · ${t("back at {time}", { time: backAt(category.offUntil) })}`
        : ""}
    </p>
  )
}

export function CategoryTile({
  category,
  items,
  index,
  onOpen,
}: {
  category: GuestMenuCategory
  items: GuestMenuItem[]
  index: number
  onOpen: () => void
}) {
  const { menuText } = useGuestLanguage()
  const image = items.find((item) => item.imageUrl)?.imageUrl
  return (
    <button type="button" onClick={onOpen} className="text-left">
      <div
        className={cn(
          "relative aspect-[3/2] overflow-hidden rounded-[var(--guest-card-radius)]",
          isOff(category) && "opacity-50"
        )}
        style={{
          ...tintStyle(index + 2),
          ...(category.color && !image
            ? { backgroundColor: category.color }
            : {}),
        }}
      >
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <NoPhoto />
        )}
      </div>
      <p className="mt-2 text-[15px] font-semibold">
        {menuText(category.name)}
      </p>
      <CategoryOffNote category={category} />
    </button>
  )
}

export function ItemRow({
  item,
  currency,
  badge,
  onOpen,
  canOrder,
  onQuickAdd,
}: Omit<ItemProps, "index">) {
  const { t, menuText } = useGuestLanguage()
  const plusLabel = usePlusLabel()
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen()
      }}
      className={cn(
        "flex gap-4 py-4 outline-none focus-visible:bg-neutral-50",
        !item.available && "opacity-50"
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{menuText(item.name)}</p>
        {item.description ? (
          <p className="mt-0.5 line-clamp-2 text-sm text-neutral-500">
            {menuText(item.description)}
          </p>
        ) : null}
        <p className="mt-1.5 flex items-center gap-2 text-sm">
          <span className="font-medium">
            {formatMoney(item.price, currency)}
          </span>
          {!item.available ? (
            <span className="text-neutral-400">
              {t(unavailableLabel(item))}
            </span>
          ) : badge ? (
            <Badge badge={badge} />
          ) : null}
        </p>
        <AllergyNote item={item} />
      </div>
      {item.imageUrl ? (
        <div className="relative size-24 shrink-0 overflow-hidden rounded-[calc(var(--guest-card-radius)*0.8)] bg-neutral-100">
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
          {canOrder && item.available ? (
            <QuickAdd
              label={plusLabel(item.name, onQuickAdd)}
              onClick={onQuickAdd ?? onOpen}
            />
          ) : null}
        </div>
      ) : canOrder && item.available ? (
        <QuickAdd
          label={plusLabel(item.name, onQuickAdd)}
          onClick={onQuickAdd ?? onOpen}
          className="shrink-0 self-center"
        />
      ) : null}
    </div>
  )
}

interface ItemProps {
  item: GuestMenuItem
  index: number
  currency: string
  badge: ItemBadge
  onOpen: () => void
  canOrder: boolean
  onQuickAdd: (() => void) | null
}

const openOn = (onOpen: () => void) => ({
  role: "button",
  tabIndex: 0,
  onClick: onOpen,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") onOpen()
  },
})

function ItemPicture({ item, index }: { item: GuestMenuItem; index: number }) {
  return item.imageUrl ? (
    <img
      src={item.imageUrl}
      alt=""
      loading="lazy"
      className="size-full object-cover"
    />
  ) : (
    <span style={tintStyle(index)} className="block size-full">
      <NoPhoto />
    </span>
  )
}

/** A wide card with the photo on alternating sides (Midnight). */
function WideCard({
  item,
  index,
  currency,
  badge,
  onOpen,
  canOrder,
  onQuickAdd,
}: ItemProps) {
  const { t, menuText } = useGuestLanguage()
  const plusLabel = usePlusLabel()
  return (
    <div
      {...openOn(onOpen)}
      className={cn(
        "guest-card flex min-h-32 overflow-hidden rounded-[var(--guest-card-radius)] bg-white outline-none focus-visible:ring-2 focus-visible:ring-guest-accent",
        index % 2 === 1 && "flex-row-reverse",
        !item.available && "opacity-50"
      )}
    >
      <div className="w-32 shrink-0 overflow-hidden rounded-[var(--guest-card-radius)]">
        <ItemPicture item={item} index={index} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-3.5">
        <p className="leading-tight font-semibold">{menuText(item.name)}</p>
        {item.description ? (
          <p className="mt-1 line-clamp-2 text-sm leading-snug text-neutral-500">
            {menuText(item.description)}
          </p>
        ) : null}
        <AllergyNote item={item} />
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <span className="text-sm">
            <span className="font-semibold">
              {formatMoney(item.price, currency)}
            </span>
            <span className="block text-xs text-neutral-500">
              {item.available
                ? badge === "reorder"
                  ? t("Ordered before")
                  : item.preparationTimeMinutes
                    ? `${item.preparationTimeMinutes} min`
                    : null
                : t(unavailableLabel(item))}
            </span>
          </span>
          {canOrder && item.available ? (
            <QuickAdd
              label={plusLabel(item.name, onQuickAdd)}
              onClick={onQuickAdd ?? onOpen}
              className="shrink-0 bg-guest-accent text-guest-on-accent"
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** A photo-first card, two to a row. */
function GridCard({
  item,
  index,
  currency,
  badge,
  onOpen,
  canOrder,
  onQuickAdd,
}: ItemProps) {
  const { t, menuText } = useGuestLanguage()
  const plusLabel = usePlusLabel()
  return (
    <div
      {...openOn(onOpen)}
      className={cn(
        "guest-card flex flex-col rounded-[var(--guest-card-radius)] bg-white p-2 outline-none focus-visible:ring-2 focus-visible:ring-guest-accent",
        !item.available && "opacity-50"
      )}
    >
      <div className="relative aspect-square overflow-hidden rounded-[calc(var(--guest-card-radius)*0.75)]">
        <ItemPicture item={item} index={index} />
        {badge && item.available ? (
          <span className="absolute top-2 left-2">
            <Badge badge={badge} />
          </span>
        ) : null}
      </div>
      <p className="mt-2.5 line-clamp-2 px-1.5 text-[15px] leading-tight font-semibold">
        {menuText(item.name)}
      </p>
      <AllergyNote item={item} className="px-1.5" />
      <div className="mt-auto flex items-center justify-between gap-2 px-1.5 pt-1.5 pb-1">
        <span className="text-sm text-neutral-600">
          {item.available
            ? formatMoney(item.price, currency)
            : t(unavailableLabel(item))}
        </span>
        {canOrder && item.available ? (
          <QuickAdd
            label={plusLabel(item.name, onQuickAdd)}
            onClick={onQuickAdd ?? onOpen}
            className="shrink-0 bg-guest-accent text-guest-on-accent"
          />
        ) : null}
      </div>
    </div>
  )
}

/** A tall block of colour with the name in large type, in two offset columns. */
function PosterCard({
  item,
  index,
  currency,
  onOpen,
  canOrder,
  onQuickAdd,
}: ItemProps) {
  const { t, menuText } = useGuestLanguage()
  const plusLabel = usePlusLabel()
  return (
    <div
      {...openOn(onOpen)}
      style={tintStyle(index)}
      className={cn(
        "flex flex-col rounded-[var(--guest-card-radius)] p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-guest-accent",
        index % 2 === 1 && "translate-y-6",
        !item.available && "opacity-50"
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold">
        <span>
          {item.available
            ? formatMoney(item.price, currency)
            : t(unavailableLabel(item))}
        </span>
        {item.preparationTimeMinutes ? (
          <span className="rounded-full border border-current px-1.5 py-px">
            {item.preparationTimeMinutes} min
          </span>
        ) : null}
      </div>
      <div className="relative aspect-square overflow-hidden rounded-[var(--guest-card-radius)] bg-black/10">
        {item.imageUrl ? (
          <ItemPicture item={item} index={index} />
        ) : (
          <NoPhoto />
        )}
        {canOrder && item.available ? (
          <QuickAdd
            label={plusLabel(item.name, onQuickAdd)}
            onClick={onQuickAdd ?? onOpen}
          />
        ) : null}
      </div>
      <p className="mt-2 line-clamp-3 font-heading text-xl leading-[1.05] break-words">
        {menuText(item.name)}
      </p>
      <AllergyNote item={item} className="rounded-md bg-white px-1.5 py-1" />
    </div>
  )
}

/** One category's items, arranged the way the restaurant's theme asks. */
export function ItemList({
  items,
  theme,
  currency,
  canOrder,
  badgeOf,
  onOpen,
  onQuickAdd,
}: {
  items: GuestMenuItem[]
  theme: Pick<ResolvedTheme, "layout" | "cards">
  currency: string
  canOrder: boolean
  badgeOf: (item: GuestMenuItem) => ItemBadge
  onOpen: (item: GuestMenuItem) => void
  /** Null when the item needs choices first. */
  onQuickAdd: (item: GuestMenuItem) => (() => void) | null
}) {
  const Item =
    theme.layout === "GRID"
      ? GridCard
      : theme.layout === "POSTER"
        ? PosterCard
        : theme.cards
          ? WideCard
          : ItemRow
  return (
    <div
      className={
        theme.layout === "GRID"
          ? "mt-3 grid grid-cols-2 gap-3"
          : theme.layout === "POSTER"
            ? "mt-3 grid grid-cols-2 gap-2.5 pb-6"
            : theme.cards
              ? "mt-3 space-y-2.5"
              : "divide-y divide-neutral-100"
      }
    >
      {items.map((item, index) => (
        <Item
          key={item.id}
          item={item}
          index={index}
          currency={currency}
          badge={badgeOf(item)}
          onOpen={() => onOpen(item)}
          canOrder={canOrder}
          onQuickAdd={onQuickAdd(item)}
        />
      ))}
    </div>
  )
}
