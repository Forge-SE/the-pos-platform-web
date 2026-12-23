import {
  ArrowCounterClockwiseIcon,
  LightningIcon,
  PlusIcon,
} from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { formatMoney } from "@/features/guest/money"
import type {
  GuestMenuCategory,
  GuestMenuItem,
} from "@/features/guest/operations"

const TINTS = [
  "bg-teal-100",
  "bg-amber-100",
  "bg-rose-100",
  "bg-violet-100",
  "bg-sky-100",
  "bg-lime-100",
]
export const tintFor = (index: number) => TINTS[index % TINTS.length]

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
  if (badge === "reorder")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-neutral-800 shadow-sm">
        <ArrowCounterClockwiseIcon weight="bold" className="size-3" />
        Reorder
      </span>
    )
  if (badge === "quick")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-1 text-[11px] font-semibold text-violet-800 shadow-sm">
        <LightningIcon weight="fill" className="size-3" />
        Quick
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
  return (
    <button
      type="button"
      aria-label={`Add ${label}`}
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
function plusLabel(name: string, quickAdd: (() => void) | null) {
  return quickAdd ? name : `${name}, choose options`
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
          "relative aspect-square overflow-hidden rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-neutral-900",
          tintFor(index),
          !item.available && "opacity-50"
        )}
      >
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <span className="grid size-full place-items-center font-heading text-4xl font-bold text-black/15">
            {item.name.charAt(0)}
          </span>
        )}
        <div className="absolute top-2 left-2">
          {item.available ? (
            <Badge badge={badge} />
          ) : (
            <span className="rounded-full bg-neutral-900 px-2 py-1 text-[11px] font-semibold text-white">
              Sold out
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
      <p className="mt-2 truncate text-[15px] font-semibold">{item.name}</p>
      <p className="text-sm text-neutral-500">
        {formatMoney(item.price, currency)}
      </p>
    </div>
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
  const images = items
    .map((item) => item.imageUrl)
    .filter((url): url is string => Boolean(url))
    .slice(0, 4)
  return (
    <button type="button" onClick={onOpen} className="text-left">
      <div
        className={cn(
          "relative aspect-[4/3] overflow-hidden rounded-[12px]",
          tintFor(index + 2)
        )}
        style={
          category.color && images.length === 0
            ? { backgroundColor: category.color }
            : undefined
        }
      >
        {images.length >= 4 ? (
          <div className="grid size-full grid-cols-2 gap-0.5">
            {images.map((url) => (
              <img
                key={url}
                src={url}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            ))}
          </div>
        ) : images.length > 0 ? (
          <img
            src={images[0]}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <span className="grid size-full place-items-center font-heading text-5xl font-bold text-black/15">
            {category.name.charAt(0)}
          </span>
        )}
      </div>
      <p className="mt-2 text-[15px] font-semibold">{category.name}</p>
      <p className="text-xs text-neutral-500">
        {items.length} {items.length === 1 ? "item" : "items"}
      </p>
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
}: {
  item: GuestMenuItem
  currency: string
  badge: ItemBadge
  onOpen: () => void
  canOrder: boolean
  onQuickAdd: (() => void) | null
}) {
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
        <p className="font-semibold">{item.name}</p>
        {item.description ? (
          <p className="mt-0.5 line-clamp-2 text-sm text-neutral-500">
            {item.description}
          </p>
        ) : null}
        <p className="mt-1.5 flex items-center gap-2 text-sm">
          <span className="font-medium">
            {formatMoney(item.price, currency)}
          </span>
          {!item.available ? (
            <span className="text-neutral-400">Sold out</span>
          ) : badge ? (
            <Badge badge={badge} />
          ) : null}
        </p>
      </div>
      {item.imageUrl ? (
        <div className="relative size-24 shrink-0 overflow-hidden rounded-[10px] bg-neutral-100">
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
