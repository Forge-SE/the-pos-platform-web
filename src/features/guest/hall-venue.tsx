import { useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import { useQuery } from "@apollo/client/react"
import { Link } from "@tanstack/react-router"
import { UserIcon } from "@phosphor-icons/react"

import { AccountSheet } from "@/features/guest/account-sheet"
import {
  GUEST_MENU_DIET,
  NO_FILTER,
  dietsOn,
  withDiet,
} from "@/features/guest/allergies"
import type { NewCartLine } from "@/features/guest/cart"
import { DietFilter } from "@/features/guest/diet-filter"
import {
  LanguageSwitch,
  guestText,
  useGuestLanguage,
  useMenuLanguage,
} from "@/features/guest/guest-language"
import type { GuestSession } from "@/features/guest/guest-session"
import { errorMessage } from "@/features/guest/guest-sheet"
import type { ResolvedTheme } from "@/features/guest/guest-theme"
import { useHallBasket } from "@/features/guest/hall-basket"
import { HallBasketSheet } from "@/features/guest/hall-basket-sheet"
import {
  GUEST_FOOD_HALL,
  MY_HALL_PAYMENTS,
} from "@/features/guest/hall-operations"
import type { HallVendor } from "@/features/guest/hall-operations"
import { ItemSheet } from "@/features/guest/item-sheet"
import { ItemList, badgeFor } from "@/features/guest/menu-cards"
import { MenuPage } from "@/features/guest/menu-page"
import { formatMoney } from "@/features/guest/money"
import { GUEST_MENU, GUEST_PAUSES } from "@/features/guest/operations"
import type { GuestMenuItem, GuestVenue } from "@/features/guest/operations"
import { pauseNotice, withPauses } from "@/features/guest/pauses"
import { SignInSheet } from "@/features/guest/sign-in-sheet"
import { useGuestSession } from "@/features/guest/use-guest-session"
import { OrderButton, VenueCover } from "@/features/guest/venue-parts"
import { WaitLine } from "@/features/guest/wait-line"
import { isOff } from "@/features/menu/category-pause"

/** Vendors open and close through the day. */
const REFRESH_MS = 60_000
const NOT_REORDERED = new Set<string>()

/** Which vendor's menu is open, kept in the browser's history. */
const openVendor = () =>
  (window.history.state as { hallVendor?: string } | null)?.hallVendor ?? null

/** The page a food hall's QR code opens: its vendors, and one basket for them all. */
export function HallVenueScreen({
  slug,
  token,
  venue,
  theme,
}: {
  slug: string
  token: string
  venue: GuestVenue
  theme: ResolvedTheme
}) {
  const { t } = useGuestLanguage()
  const session = useGuestSession()
  const basket = useHallBasket(slug)
  const [vendorSlug, setVendorSlug] = useState(openVendor)
  const [basketOpen, setBasketOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [signIn, setSignIn] = useState<{
    reason: string
    then: () => void
  } | null>(null)
  const { currency, name } = venue.restaurant

  const hallQuery = useQuery(GUEST_FOOD_HALL, {
    variables: { slug, token },
    pollInterval: REFRESH_MS,
  })
  const hall = hallQuery.data?.guestFoodHall
  const paid =
    useQuery(MY_HALL_PAYMENTS, {
      variables: { slug },
      skip: !session,
      fetchPolicy: "cache-and-network",
    }).data?.myHallPayments ?? []

  // A menu is a step in the browser's history, so the phone's own back button
  // returns to the vendors instead of leaving the food hall.
  useEffect(() => {
    const sync = () => setVendorSlug(openVendor())
    window.addEventListener("popstate", sync)
    return () => window.removeEventListener("popstate", sync)
  }, [])
  const openMenu = (next: string) => {
    // Straight to the browser: the router would see a new page.
    History.prototype.pushState.call(
      window.history,
      { ...window.history.state, hallVendor: next },
      ""
    )
    setVendorSlug(next)
    window.scrollTo({ top: 0, behavior: "instant" })
  }

  const hasName = Boolean(session?.account.displayName?.trim())
  const requireSignIn = (reason: string, then: () => void) => {
    if (session && hasName) then()
    else setSignIn({ reason, then })
  }

  const vendor = hall?.vendors.find(
    ({ restaurant }) => restaurant.slug === vendorSlug
  )

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg bg-white pb-32 shadow-sm">
      {vendor ? (
        <VendorMenu
          key={vendor.restaurant.slug}
          vendor={vendor}
          theme={theme}
          currency={currency}
          session={session}
          onAdd={(line) => basket.add(vendor.restaurant, line)}
        />
      ) : (
        <>
          <VenueCover
            cover={venue.restaurant.coverUrl}
            logoUrl={venue.restaurant.logoUrl}
            name={name}
            compact={false}
          />
          <main className="relative -mt-7 rounded-t-[28px] bg-white px-5 pt-6">
            <div className="flex items-start gap-3">
              <h1 className="min-w-0 flex-1 font-heading text-[28px] leading-tight font-bold tracking-tight">
                {name}
              </h1>
              <LanguageSwitch />
              <button
                type="button"
                aria-label={session ? t("Your profile") : t("Add your name")}
                onClick={() =>
                  requireSignIn(
                    guestText(
                      "Add your name to save your allergies and see past orders."
                    ),
                    () => setAccountOpen(true)
                  )
                }
                className="grid size-10 shrink-0 place-items-center rounded-full bg-neutral-100 text-neutral-800 transition active:scale-95"
              >
                <UserIcon weight="bold" className="size-[18px]" />
              </button>
            </div>
            <p className="mt-2 text-sm text-neutral-500">
              {t("Order from any of our vendors and pay once.")}
            </p>

            {paid.length > 0 ? (
              <section className="mt-6">
                <h2 className="font-heading text-lg font-bold">
                  {t("Your orders")}
                </h2>
                <ul className="mt-2 space-y-2">
                  {paid.map((payment) => (
                    <li key={payment.id}>
                      <Link
                        to="/r/$slug/hall-paid"
                        params={{ slug }}
                        search={{ reference: payment.reference }}
                        className="flex justify-between gap-3 rounded-2xl bg-neutral-50 px-4 py-3 text-sm"
                      >
                        <span className="font-semibold">
                          {payment.parts.map((part) => part.vendor).join(", ")}
                        </span>
                        <span>
                          {formatMoney(payment.amount, payment.currency)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <h2 className="mt-6 font-heading text-lg font-bold">
              {t("Vendors")}
            </h2>
            {hall ? (
              hall.vendors.length > 0 ? (
                <ul className="mt-3 space-y-3">
                  {hall.vendors.map((entry) => (
                    <li key={entry.restaurant.slug}>
                      <VendorCard
                        vendor={entry}
                        onOpen={() => openMenu(entry.restaurant.slug)}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <Notice>{t("No vendors are selling here yet.")}</Notice>
              )
            ) : hallQuery.error ? (
              <Notice>{t(errorMessage(hallQuery.error))}</Notice>
            ) : (
              <div className="mt-3 h-24 animate-pulse rounded-2xl bg-neutral-100" />
            )}
          </main>
        </>
      )}

      {basket.count > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <OrderButton
            count={basket.count}
            total={basket.estimate}
            currency={currency}
            pill={false}
            onClick={() => {
              hallQuery.refetch().catch(() => undefined)
              setBasketOpen(true)
            }}
          />
        </div>
      ) : null}

      {hall ? (
        <HallBasketSheet
          open={basketOpen}
          onOpenChange={setBasketOpen}
          slug={slug}
          token={token}
          hallName={name}
          hall={hall}
          currency={currency}
          basket={basket}
          session={hasName ? session : null}
          onRequireSignIn={() => {
            setBasketOpen(false)
            setSignIn({
              reason: guestText(
                "So the restaurant knows whose order it is. No sign-up needed."
              ),
              then: () => setBasketOpen(true),
            })
          }}
          onEditProfile={() => setAccountOpen(true)}
          onRefused={() => void hallQuery.refetch().catch(() => undefined)}
        />
      ) : null}
      {session ? (
        <AccountSheet
          open={accountOpen}
          onOpenChange={setAccountOpen}
          session={session}
        />
      ) : null}
      <SignInSheet
        open={signIn !== null}
        onOpenChange={(open) => {
          if (!open) setSignIn(null)
        }}
        slug={slug}
        reason={signIn?.reason}
        onSignedIn={() => {
          const then = signIn?.then
          setSignIn(null)
          then?.()
        }}
      />
    </div>
  )
}

function VendorCard({
  vendor: { restaurant, acceptingOrders, waits },
  onOpen,
}: {
  vendor: HallVendor
  onOpen: () => void
}) {
  const { t } = useGuestLanguage()
  const image = restaurant.logoUrl ?? restaurant.coverUrl
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-4 rounded-2xl border border-neutral-200 p-3 text-left transition active:scale-[0.99]"
    >
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-neutral-100">
        {image ? (
          <img src={image} alt="" className="size-full object-cover" />
        ) : (
          <span className="font-brand text-2xl font-semibold">
            {restaurant.name.charAt(0)}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{restaurant.name}</span>
        {restaurant.description ? (
          <span className="line-clamp-2 block text-sm text-neutral-500">
            {restaurant.description}
          </span>
        ) : null}
        {acceptingOrders ? (
          <WaitLine waits={waits} className="mt-1" />
        ) : (
          <span className="block text-sm font-semibold text-amber-800">
            {t("Not taking orders right now")}
          </span>
        )}
      </span>
    </button>
  )
}

/** One vendor's menu. What is added goes in the food hall's basket. */
function VendorMenu({
  vendor,
  theme,
  currency,
  session,
  onAdd,
}: {
  vendor: HallVendor
  theme: ResolvedTheme
  currency: string
  session: GuestSession | null
  onAdd: (line: NewCartLine) => void
}) {
  const { t, menuText } = useGuestLanguage()
  const { slug, name, description } = vendor.restaurant
  useMenuLanguage(slug)
  const [openItem, setOpenItem] = useState<GuestMenuItem | null>(null)
  const [filter, setFilter] = useState(NO_FILTER)
  const menuQuery = useQuery(GUEST_MENU, {
    variables: { slug },
    pollInterval: REFRESH_MS,
  })
  const dietQuery = useQuery(GUEST_MENU_DIET, {
    variables: { slug },
    fetchPolicy: "no-cache",
  })
  const pauses = useQuery(GUEST_PAUSES, {
    variables: { slug },
    pollInterval: REFRESH_MS,
  }).data?.guestPauses
  const menu = menuQuery.data?.guestMenu
  const canOrder = vendor.acceptingOrders
  const accountAllergies = session?.account.allergies
  const allergies = useMemo(() => accountAllergies ?? [], [accountAllergies])
  const diets = useMemo(
    () =>
      new Map(
        dietQuery.data?.guestMenu.items.map((item) => [item.id, item]) ?? []
      ),
    [dietQuery.data]
  )
  const { categories, itemsByCategory } = useMemo(() => {
    const shown = menu && withPauses(menu, pauses ?? [])
    const sorted = [...(shown?.categories ?? [])].sort(
      (a, b) => Number(isOff(a)) - Number(isOff(b)) || a.sortOrder - b.sortOrder
    )
    const off = new Set(
      sorted.filter((entry) => isOff(entry)).map(({ id }) => id)
    )
    const byCategory = new Map<string, GuestMenuItem[]>()
    for (const item of withDiet(
      shown?.items ?? [],
      diets,
      allergies,
      filter,
      t
    ))
      byCategory.set(item.categoryId, [
        ...(byCategory.get(item.categoryId) ?? []),
        off.has(item.categoryId) ? { ...item, categoryOff: true } : item,
      ])
    return {
      categories: sorted.filter(({ id }) => byCategory.has(id)),
      itemsByCategory: byCategory,
    }
  }, [menu, pauses, diets, allergies, filter, t])

  /** One tap adds it, unless it needs choices or has a warning to read first. */
  const quickAdd = (item: GuestMenuItem) =>
    canOrder &&
    item.available &&
    !item.allergyWarning &&
    item.modifierGroups.every((group) => group.minSelections === 0)
      ? () =>
          onAdd({
            menuItemId: item.id,
            name: item.name,
            unitPrice: item.price,
            imageUrl: item.imageUrl,
            quantity: 1,
            modifiers: [],
            notes: "",
          })
      : null

  const pausedNote =
    canOrder && pauses ? pauseNotice(pauses, t, menuText) : null

  return (
    <>
      <MenuPage
        categories={categories}
        itemsByCategory={itemsByCategory}
        openAt={null}
        onBack={() => window.history.back()}
        filters={
          <header className="pt-5">
            <h1 className="font-heading text-2xl font-bold">{name}</h1>
            {description ? (
              <p className="mt-1 text-sm text-neutral-500">{description}</p>
            ) : null}
            <WaitLine waits={vendor.waits} className="mt-2" />
            {!canOrder ? (
              <Notice>
                {t("Not taking phone orders right now. You can still browse.")}
              </Notice>
            ) : pausedNote ? (
              <Notice>{pausedNote}</Notice>
            ) : null}
            {menuQuery.error && !menu ? (
              <Notice>{t(errorMessage(menuQuery.error))}</Notice>
            ) : null}
            <DietFilter
              diets={dietsOn(diets)}
              hasAllergies={allergies.length > 0}
              filter={filter}
              onChange={setFilter}
            />
          </header>
        }
        empty={
          menu ? t("Nothing on the menu matches all of these.") : t("Loading…")
        }
        renderItems={(items) => (
          <ItemList
            items={items}
            theme={theme}
            currency={currency}
            canOrder={canOrder}
            badgeOf={(item) => badgeFor(item, NOT_REORDERED)}
            onOpen={setOpenItem}
            onQuickAdd={quickAdd}
          />
        )}
      />
      <ItemSheet
        // As it is now: signing in or a refresh may have changed its warning.
        item={
          openItem &&
          (withDiet([openItem], diets, allergies, NO_FILTER, t)[0] ?? openItem)
        }
        allergyNotes={session?.account.allergyNotes}
        currency={currency}
        canOrder={canOrder}
        onClose={() => setOpenItem(null)}
        onAdd={onAdd}
      />
    </>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {children}
    </p>
  )
}
