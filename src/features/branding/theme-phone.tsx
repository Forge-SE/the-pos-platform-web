import { CaretDownIcon, UserIcon } from "@phosphor-icons/react"

import type { previewMenu } from "@/features/branding/theme-preview-menu"
import { resolveGuestTheme } from "@/features/guest/guest-theme"
import type { GuestTheme } from "@/features/guest/guest-theme"
import {
  CategoryTile,
  FeaturedCard,
  ItemList,
} from "@/features/guest/menu-cards"
import { MenuBar } from "@/features/guest/menu-page"
import { OrderButton, VenueCover } from "@/features/guest/venue-parts"
import { cn } from "@/lib/utils"

export type PhoneScreen = "FRONT" | "DISHES"

/** The phone is laid out at its real size, then shrunk as one picture. */
const PHONE = { width: 390, height: 800 }

/** A phone showing the guest menu in one theme, built from the real menu's parts. */
export function ThemePhone({
  theme: saved,
  screen,
  width,
  name,
  logoUrl,
  cover,
  currency,
  categories,
  className,
}: {
  theme: GuestTheme
  screen: PhoneScreen
  /** How wide the phone is drawn, in pixels. */
  width: number
  name: string
  logoUrl: string | null
  cover: string | null
  currency: string
  categories: ReturnType<typeof previewMenu>["categories"]
  className?: string
}) {
  const theme = resolveGuestTheme(saved)
  const scale = width / PHONE.width
  const dishes = theme.paged && screen === "DISHES"
  const all = categories.flatMap(({ items }) => items)
  const list = (items: typeof all) => (
    <ItemList
      items={items}
      theme={theme}
      currency={currency}
      canOrder
      badgeOf={() => null}
      onOpen={() => {}}
      onQuickAdd={() => () => {}}
    />
  )
  return (
    <div
      inert
      aria-hidden
      className={cn("relative shrink-0", className)}
      style={{ width, height: PHONE.height * scale }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ ...PHONE, transform: `scale(${scale})` }}
      >
        <span className="absolute top-36 -left-[3px] h-16 w-1 rounded-l bg-neutral-600" />
        <span className="absolute top-56 -left-[3px] h-16 w-1 rounded-l bg-neutral-600" />
        <span className="absolute top-44 -right-[3px] h-24 w-1 rounded-r bg-neutral-600" />
        <div className="size-full rounded-[58px] bg-neutral-950 p-3 shadow-xl ring-2 ring-neutral-600 ring-inset">
          <div
            data-guest-themed={theme.preset === "CLASSIC" ? undefined : ""}
            style={theme.style}
            className="guest-app relative size-full overflow-hidden rounded-[46px] bg-white text-left text-neutral-900"
          >
            <div
              className={cn(
                "absolute inset-x-0 top-0 z-40 flex h-12 items-center justify-between px-8 text-[15px] font-semibold",
                !dishes && "text-white"
              )}
            >
              <span>9:41</span>
              <span className="absolute top-2.5 left-1/2 h-7 w-24 -translate-x-1/2 rounded-full bg-black" />
              <span className="flex items-end gap-0.5">
                {[5, 8, 11].map((height) => (
                  <span
                    key={height}
                    className="w-1 rounded-sm bg-current"
                    style={{ height }}
                  />
                ))}
                <span className="ml-1 h-3 w-6 rounded-[4px] border-2 border-current bg-current/60" />
              </span>
            </div>

            {dishes ? (
              <>
                <MenuBar
                  className="pt-12"
                  title={categories[0]?.category.name ?? ""}
                  image={categories[0]?.items[0]?.imageUrl ?? null}
                  categories={categories.map(({ category }) => category)}
                  activeId={categories[0]?.category.id ?? null}
                  search={null}
                />
                <div className="px-5">
                  {categories.map(({ category, items }) => (
                    <section key={category.id} className="pt-6">
                      <p className="font-heading text-xl">{category.name}</p>
                      {list(items)}
                    </section>
                  ))}
                </div>
              </>
            ) : (
              <>
                <VenueCover
                  cover={cover}
                  logoUrl={logoUrl}
                  name={name}
                  compact
                />
                <div className="relative -mt-7 rounded-t-[28px] bg-white px-5 pt-5">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-heading text-[28px] leading-tight tracking-tight">
                        {name}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-sm font-medium text-neutral-700">
                        Dine-in · Table 1
                        <CaretDownIcon weight="bold" className="size-3" />
                      </p>
                    </div>
                    <span className="grid size-10 place-items-center rounded-full bg-neutral-100">
                      <UserIcon weight="bold" className="size-[18px]" />
                    </span>
                  </div>
                  {theme.paged ? (
                    <>
                      <p className="mt-5 mb-3 font-heading text-lg">
                        Browse menu
                      </p>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                        {categories.map(({ category, items }, index) => (
                          <CategoryTile
                            key={category.id}
                            category={category}
                            items={items}
                            index={index}
                            onOpen={() => {}}
                          />
                        ))}
                      </div>
                      <p className="mt-6 mb-3 font-heading text-lg">
                        Trending now
                      </p>
                      <div className="flex gap-3">
                        {[...all]
                          .reverse()
                          .slice(0, 3)
                          .map((item, index) => (
                            <FeaturedCard
                              key={item.id}
                              item={item}
                              index={index}
                              badge={null}
                              currency={currency}
                              onOpen={() => {}}
                              canOrder
                              onQuickAdd={() => {}}
                            />
                          ))}
                      </div>
                    </>
                  ) : (
                    list(all)
                  )}
                </div>
              </>
            )}

            {theme.paged && !dishes ? null : (
              <div className="absolute inset-x-4 bottom-8 z-30 flex">
                <OrderButton
                  count={2}
                  total={(all[0]?.price ?? 0) + (all[1]?.price ?? 0)}
                  currency={currency}
                  pill={theme.paged}
                />
              </div>
            )}
            <span className="absolute bottom-2 left-1/2 z-40 h-1.5 w-32 -translate-x-1/2 rounded-full bg-neutral-900" />
          </div>
        </div>
      </div>
    </div>
  )
}
