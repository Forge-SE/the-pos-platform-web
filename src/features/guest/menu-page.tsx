import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import {
  ArrowLeftIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react"

import { useGuestLanguage } from "@/features/guest/guest-language"
import { CategoryOffNote } from "@/features/guest/menu-cards"
import type {
  GuestMenuCategory,
  GuestMenuItem,
} from "@/features/guest/operations"
import { cn } from "@/lib/utils"

/** The bar that stays at the top while the guest reads the menu. */
export function MenuBar({
  title,
  image,
  categories,
  activeId,
  search,
  onSearch,
  onBack,
  onPick,
  className,
}: {
  title: string
  image: string | null
  categories: GuestMenuCategory[]
  activeId: string | null
  /** Null while the search box is closed. */
  search: string | null
  onSearch?: (search: string | null) => void
  onBack?: () => void
  onPick?: (categoryId: string) => void
  className?: string
}) {
  const { t, menuText } = useGuestLanguage()
  const chips = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = chips.current
    const chip = row?.querySelector<HTMLElement>("[aria-current]")
    // Only the row moves: scrollIntoView would also move the page.
    if (row && chip)
      row.scrollTo({ left: chip.offsetLeft - 20, behavior: "smooth" })
  }, [activeId])

  return (
    <div
      className={cn(
        "z-30 border-b border-neutral-100 bg-white pt-[env(safe-area-inset-top)]",
        className
      )}
    >
      <div className="flex h-14 items-center gap-2 px-3">
        <button
          type="button"
          aria-label={t("Back to the front page")}
          onClick={onBack}
          className="grid size-10 shrink-0 place-items-center rounded-full transition active:scale-95"
        >
          <ArrowLeftIcon weight="bold" className="size-5" />
        </button>
        {search === null ? (
          <>
            {image ? (
              <img
                src={image}
                alt=""
                className="h-9 w-12 shrink-0 rounded-[calc(var(--guest-card-radius)*0.5)] object-cover"
              />
            ) : null}
            <p className="min-w-0 flex-1 truncate font-heading text-base">
              {title}
            </p>
            <button
              type="button"
              aria-label={t("Search the menu")}
              onClick={() => onSearch?.("")}
              className="grid size-10 shrink-0 place-items-center rounded-full transition active:scale-95"
            >
              <MagnifyingGlassIcon weight="bold" className="size-5" />
            </button>
          </>
        ) : (
          <>
            <input
              autoFocus
              type="search"
              aria-label={t("Search the menu")}
              placeholder={t("Search the menu")}
              value={search}
              onChange={(event) => onSearch?.(event.target.value)}
              className="h-10 min-w-0 flex-1 rounded-full bg-neutral-100 px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-guest-accent [&::-webkit-search-cancel-button]:hidden"
            />
            <button
              type="button"
              aria-label={t("Close search")}
              onClick={() => onSearch?.(null)}
              className="grid size-10 shrink-0 place-items-center rounded-full transition active:scale-95"
            >
              <XIcon weight="bold" className="size-5" />
            </button>
          </>
        )}
      </div>
      {search === null ? (
        <nav aria-label={t("Menu categories")}>
          <div
            ref={chips}
            className="guest-scroll-row relative flex gap-2 overflow-x-auto px-5 pb-3"
          >
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                aria-current={category.id === activeId || undefined}
                onClick={() => onPick?.(category.id)}
                className={cn(
                  "h-9 shrink-0 rounded-[calc(var(--guest-card-radius)*0.65)] border px-3.5 text-sm font-semibold whitespace-nowrap transition",
                  category.id === activeId
                    ? "border-guest-accent bg-[color-mix(in_oklab,var(--guest-accent)_12%,transparent)]"
                    : "border-neutral-200"
                )}
              >
                {menuText(category.name)}
              </button>
            ))}
          </div>
        </nav>
      ) : null}
    </div>
  )
}

/** Looks in the original words too: guests may know a dish by either name. */
const matches = (
  item: GuestMenuItem,
  words: string[],
  menuText: (original: string) => string
) => {
  const text = [item.name, item.description ?? ""]
    .flatMap((original) => [original, menuText(original)])
    .join(" ")
    .toLowerCase()
  return words.every((word) => text.includes(word))
}

/** The whole menu, opened at the category the guest chose. */
export function MenuPage({
  categories,
  itemsByCategory,
  openAt,
  filters,
  empty,
  onBack,
  renderItems,
}: {
  categories: GuestMenuCategory[]
  itemsByCategory: Map<string, GuestMenuItem[]>
  /** Null opens it at the top. */
  openAt: string | null
  filters?: ReactNode
  /** Shown when there is nothing to list, unless the guest is searching. */
  empty?: string
  onBack: () => void
  renderItems: (items: GuestMenuItem[]) => ReactNode
}) {
  const { t, menuText } = useGuestLanguage()
  const [chosenId, setActiveId] = useState(openAt)
  const activeId = chosenId ?? categories.at(0)?.id ?? null
  const [search, setSearch] = useState<string | null>(null)
  const sections = useRef(new Map<string, HTMLElement>())
  const bar = useRef<HTMLDivElement>(null)
  /** The chip just tapped stays lit even when its section is too short to reach the top. */
  const holdUntil = useRef(0)

  const goTo = (id: string, behavior: ScrollBehavior) => {
    const section = sections.current.get(id)
    if (!section) return
    holdUntil.current = Date.now() + 900
    setActiveId(id)
    window.scrollTo({
      top:
        section.getBoundingClientRect().top +
        window.scrollY -
        (bar.current?.offsetHeight ?? 0),
      behavior,
    })
  }

  useLayoutEffect(() => {
    if (openAt !== null) goTo(openAt, "instant")
  }, [openAt])

  useEffect(() => {
    const follow = () => {
      if (Date.now() < holdUntil.current) return
      const line = (bar.current?.offsetHeight ?? 0) + 40
      let current: string | null = null
      for (const { id } of categories) {
        const section = sections.current.get(id)
        if (!section) continue
        if (current !== null && section.getBoundingClientRect().top > line)
          break
        current = id
      }
      if (current) setActiveId(current)
    }
    window.addEventListener("scroll", follow, { passive: true })
    return () => window.removeEventListener("scroll", follow)
  }, [categories])

  const active = categories.find((category) => category.id === activeId)
  const words = (search ?? "").toLowerCase().split(/\s+/).filter(Boolean)
  const shown = categories
    .map((category) => {
      const items = itemsByCategory.get(category.id) ?? []
      return {
        category,
        items: words.length
          ? items.filter((item) => matches(item, words, menuText))
          : items,
      }
    })
    .filter(({ items }) => items.length > 0)

  return (
    <>
      <div ref={bar} className="sticky top-0 z-30">
        <MenuBar
          title={active ? menuText(active.name) : t("Menu")}
          image={
            (activeId &&
              itemsByCategory.get(activeId)?.find((item) => item.imageUrl)
                ?.imageUrl) ||
            null
          }
          categories={categories}
          activeId={activeId}
          search={search}
          onSearch={(next) => {
            setSearch(next)
            window.scrollTo({ top: 0, behavior: "instant" })
          }}
          onBack={onBack}
          onPick={(id) => goTo(id, "smooth")}
        />
      </div>
      <main className="px-5">
        {filters}
        {shown.map(({ category, items }) => (
          <section
            key={category.id}
            aria-label={menuText(category.name)}
            ref={(element) => {
              if (element) sections.current.set(category.id, element)
              else sections.current.delete(category.id)
            }}
            className="pt-6"
          >
            <h2 className="font-heading text-xl">{menuText(category.name)}</h2>
            <CategoryOffNote category={category} />
            {renderItems(items)}
          </section>
        ))}
        {shown.length === 0 ? (
          <p role="status" className="py-16 text-center text-neutral-500">
            {empty !== undefined && words.length === 0
              ? empty
              : t("Nothing on the menu matches “{search}”.", {
                  search: search?.trim() ?? "",
                })}
          </p>
        ) : null}
      </main>
    </>
  )
}
