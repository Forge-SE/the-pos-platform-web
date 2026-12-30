import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import type { ReactNode } from "react"
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"
import {
  BagIcon,
  CaretDownIcon,
  ForkKnifeIcon,
  QrCodeIcon,
  ReceiptIcon,
  ClockCounterClockwiseIcon,
  UserIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import {
  LanguageSwitch,
  guestText,
  useGuestLanguage,
  useMenuLanguage,
} from "@/features/guest/guest-language"
import { useCart } from "@/features/guest/cart"
import {
  GUEST_MENU_DIET,
  NO_FILTER,
  allergyWarning,
  dietsOn,
  safeToOffer,
  withDiet,
} from "@/features/guest/allergies"
import { DietFilter } from "@/features/guest/diet-filter"
import { AnotherRound, RoundReminder } from "@/features/guest/another-round"
import { AccountSheet } from "@/features/guest/account-sheet"
import { CartSheet } from "@/features/guest/cart-sheet"
import type { DiningType } from "@/features/guest/cart-sheet"
import { errorMessage } from "@/features/guest/guest-sheet"
import { GUEST_IS_HALL } from "@/features/guest/hall-operations"
import { HallVenueScreen } from "@/features/guest/hall-venue"
import { ItemSheet } from "@/features/guest/item-sheet"
import { isOff } from "@/features/menu/category-pause"
import {
  CategoryOffNote,
  CategoryTile,
  FeaturedCard,
  ItemList,
  badgeFor,
} from "@/features/guest/menu-cards"
import { MenuPage } from "@/features/guest/menu-page"
import { isInProgress, ordersToShow } from "@/features/guest/order-progress"
import {
  OrderStatusCard,
  OrdersSheet,
  useNow,
} from "@/features/guest/order-tracker"
import { DRINKS, buildRound, isRoundDue } from "@/features/guest/round"
import { pauseNotice, withPauses } from "@/features/guest/pauses"
import {
  GUEST_LOYALTY,
  JOIN_LOYALTY,
  MY_ORDER_POINTS,
  rewardInUse,
} from "@/features/guest/points"
import type { GuestReward } from "@/features/guest/points"
import { PointsCard, PointsSheet } from "@/features/guest/points-sheet"
import { WaitLine } from "@/features/guest/wait-line"
import {
  GUEST_FOR_YOU,
  GUEST_MENU,
  GUEST_PAUSES,
  GUEST_TRENDING,
  GUEST_VENUE,
  GUEST_WAITS,
  MY_GUEST_ORDERS,
  MY_LAST_ROUND,
  MY_RECENT_ORDERS,
  ROOM_CHARGE_ALLOWED,
  START_TABLE_VISIT,
} from "@/features/guest/operations"
import type { GuestPause, GuestMenuItem } from "@/features/guest/operations"
import { RefundNotice } from "@/features/guest/refund-notice"
import { RoomCharges, useRoomCharges } from "@/features/guest/room-charges"
import { SignInSheet } from "@/features/guest/sign-in-sheet"
import { useGuestTheme } from "@/features/guest/use-guest-theme"
import { MenuSplitInvite } from "@/features/guest/split-invite"
import { TabSheet } from "@/features/guest/tab-sheet"
import { OrderButton, VenueCover } from "@/features/guest/venue-parts"
import {
  rememberPointToken,
  useGuestSession,
} from "@/features/guest/use-guest-session"

const ORDER_POLL_MS = 10_000
const NO_PAUSES: GuestPause[] = []

/** Which category the menu page is open at, kept in the browser's history. */
const openCategory = () =>
  (window.history.state as { guestMenu?: string } | null)?.guestMenu ?? null

/** One tap adds it, unless it needs choices or has a warning to read first. */
const canQuickAdd = (item: GuestMenuItem) =>
  item.available &&
  !item.allergyWarning &&
  item.modifierGroups.every((group) => group.minSelections === 0)

/** The page a scanned QR code opens: the restaurant's menu, cart and tab. */
export function GuestVenueScreen({
  slug,
  token,
}: {
  slug: string
  token: string | undefined
}) {
  const { t, menuText } = useGuestLanguage()
  useMenuLanguage(slug)
  const session = useGuestSession()
  const cart = useCart(slug)
  const [openItem, setOpenItem] = useState<GuestMenuItem | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  /** Why the item is open, when the guest goes to the cart after it. */
  const [fromCart, setFromCart] = useState<"suggested" | "reward" | null>(null)
  const [pointsOpen, setPointsOpen] = useState(false)
  const [rewardId, setRewardId] = useState<string | null>(null)
  const [tabOpen, setTabOpen] = useState(false)
  const [joins, setJoins] = useState(0)
  const [accountOpen, setAccountOpen] = useState(false)
  const [signIn, setSignIn] = useState<{
    reason?: string
    phoneFirst?: boolean
    then?: () => void
  } | null>(null)
  const [diningType, setDiningType] = useState<DiningType>("DINE_IN")
  const [ordersOpen, setOrdersOpen] = useState(false)
  const [gettingOrder, setGettingOrder] = useState(false)
  const now = useNow()
  const { theme, ready: themeReady } = useGuestTheme(slug)
  const sections = useRef(new Map<string, HTMLElement>())
  const [menuAt, setMenuAt] = useState(openCategory)
  const homeScroll = useRef(0)
  const leftHome = useRef(false)

  // The menu page is a step in the browser's history, so the phone's own back
  // button returns to the front page instead of leaving the restaurant.
  useEffect(() => {
    const sync = () => setMenuAt(openCategory())
    window.addEventListener("popstate", sync)
    return () => window.removeEventListener("popstate", sync)
  }, [])
  const openMenu = (categoryId: string) => {
    homeScroll.current = window.scrollY
    // Straight to the browser: the router would see a new page and move the
    // scroll position after the menu has opened at its category.
    History.prototype.pushState.call(
      window.history,
      { ...window.history.state, guestMenu: categoryId },
      ""
    )
    setMenuAt(categoryId)
  }
  useLayoutEffect(() => {
    // The router turns off the browser's own scroll restoring, so the top of
    // the page has to be restored too. Nothing moves when the page first opens.
    if (menuAt !== null) leftHome.current = true
    else if (leftHome.current) {
      leftHome.current = false
      window.scrollTo({ top: homeScroll.current, behavior: "instant" })
    }
  }, [menuAt])

  useEffect(() => rememberPointToken(slug, token), [slug, token])

  const venueQuery = useQuery(GUEST_VENUE, { variables: { slug, token } })
  // Not cached, for the same reason as the waits below. If it fails, it's a restaurant.
  const hallQuery = useQuery(GUEST_IS_HALL, {
    variables: { slug, token },
    skip: !token,
    fetchPolicy: "no-cache",
  })
  const menuQuery = useQuery(GUEST_MENU, { variables: { slug } })
  const pastOrders = useQuery(MY_GUEST_ORDERS, {
    variables: { limit: 20 },
    skip: !session,
  })
  // Both are extras: if either fails, the menu simply shows without it.
  const trendingQuery = useQuery(GUEST_TRENDING, { variables: { slug } })
  const dietQuery = useQuery(GUEST_MENU_DIET, {
    variables: { slug },
    fetchPolicy: "no-cache",
  })
  const forYouQuery = useQuery(GUEST_FOR_YOU, {
    variables: { slug },
    skip: !session,
    // Their allergies may have changed since.
    fetchPolicy: "network-only",
  })
  const pausesQuery = useQuery(GUEST_PAUSES, { variables: { slug } })
  // Not cached: its venue has no id, so it would replace the one above.
  const waitsQuery = useQuery(GUEST_WAITS, {
    variables: { slug, token },
    fetchPolicy: "no-cache",
  })
  const lastRound = useQuery(MY_LAST_ROUND, {
    variables: { slug, token: token ?? "" },
    skip: !session || !token,
    fetchPolicy: "cache-and-network",
  })
  const recentOrders = useQuery(MY_RECENT_ORDERS, {
    variables: { slug },
    skip: !session,
    fetchPolicy: "cache-and-network",
  })
  const client = useApolloClient()
  // An extra as well: without points, or an answer, nothing shows.
  const loyaltyQuery = useQuery(GUEST_LOYALTY, { variables: { slug } })
  const loyalty = loyaltyQuery.data?.guestLoyalty ?? null
  const [joinLoyalty] = useMutation(JOIN_LOYALTY)
  const orderPoints = useQuery(MY_ORDER_POINTS, {
    variables: { slug },
    skip: !ordersOpen || !session || !loyalty,
    fetchPolicy: "cache-and-network",
  })
  const orders = recentOrders.data?.myRecentOrders ?? []
  const following = orders.some((order) => isInProgress(order, now))
  const { startPolling, stopPolling } = recentOrders
  useEffect(() => {
    if (!following) return
    startPolling(ORDER_POLL_MS)
    return stopPolling
  }, [following, startPolling, stopPolling])
  const [startVisit, visitState] = useMutation(START_TABLE_VISIT)

  const refetchVenue = venueQuery.refetch
  const refetchMenu = menuQuery.refetch
  const refetchWaits = waitsQuery.refetch
  const refetchDiet = dietQuery.refetch
  const refetchPauses = pausesQuery.refetch
  const refetchLoyalty = loyaltyQuery.refetch
  /** What can be ordered changes during service. What is on screen stays if this fails. */
  const refresh = useCallback(() => {
    refetchVenue().catch(() => undefined)
    refetchMenu().catch(() => undefined)
    refetchWaits().catch(() => undefined)
    refetchDiet().catch(() => undefined)
    refetchPauses().catch(() => undefined)
    refetchLoyalty().catch(() => undefined)
  }, [
    refetchVenue,
    refetchMenu,
    refetchWaits,
    refetchDiet,
    refetchPauses,
    refetchLoyalty,
  ])
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === "visible") refresh()
    }
    document.addEventListener("visibilitychange", onReturn)
    return () => document.removeEventListener("visibilitychange", onReturn)
  }, [refresh])

  const venue = venueQuery.data?.guestVenue
  const restaurantName = venue?.restaurant.name
  useEffect(() => {
    if (restaurantName) document.title = `${restaurantName} · ${t("Order")}`
  }, [restaurantName, t])
  const pauses = pausesQuery.data?.guestPauses ?? NO_PAUSES
  const fullMenu = menuQuery.data?.guestMenu
  const menu = useMemo(
    () => fullMenu && withPauses(fullMenu, pauses),
    [fullMenu, pauses]
  )
  const [filter, setFilter] = useState(NO_FILTER)
  const allergies = useMemo(
    () => session?.account.allergies ?? [],
    [session?.account.allergies]
  )
  const diets = useMemo(
    () =>
      new Map(
        dietQuery.data?.guestMenu.items.map((item) => [item.id, item]) ?? []
      ),
    [dietQuery.data]
  )
  const dietChoices = useMemo(() => dietsOn(diets), [diets])
  const menuItems = useMemo(
    () =>
      withDiet(
        menu?.items ?? [],
        diets,
        allergies,
        {
          // Neither outlives what it depends on, or the menu would stay empty.
          diets: filter.diets.filter((code) => dietChoices.includes(code)),
          hideAllergens: filter.hideAllergens && allergies.length > 0,
        },
        t
      ),
    [menu, diets, allergies, filter, dietChoices, t]
  )
  const currency = venue?.restaurant.currency ?? "GHS"
  const tableMode = venue?.point?.kind === "TABLE"
  const inRoom = venue?.point?.kind === "ROOM"
  // Only asked in a room, so an API without room service is never asked.
  const roomChargeQuery = useQuery(ROOM_CHARGE_ALLOWED, {
    variables: { slug, token: token ?? "" },
    skip: !inRoom || !token,
  })
  const refetchOrders = recentOrders.refetch
  const roomCharges = useRoomCharges({
    slug,
    token,
    active: Boolean(inRoom && session),
    onAnswered: useCallback(
      () => void refetchOrders().catch(() => undefined),
      [refetchOrders]
    ),
  })
  const canOrder = Boolean(venue?.acceptingOrders && venue.point && token)
  const waits = canOrder ? (waitsQuery.data?.guestVenue.waits ?? []) : []
  // The wait may have changed while the guest was choosing.
  useEffect(() => {
    if (!cartOpen) return
    refetchWaits().catch(() => undefined)
    refetchPauses().catch(() => undefined)
    refetchLoyalty().catch(() => undefined)
  }, [cartOpen, refetchWaits, refetchPauses, refetchLoyalty])
  // Points belong to the account, which signing in or out changes.
  const accountId = session?.account.id
  const pointsFor = useRef(accountId)
  useEffect(() => {
    if (pointsFor.current === accountId) return
    pointsFor.current = accountId
    refetchLoyalty().catch(() => undefined)
  }, [accountId, refetchLoyalty])

  const reorderNames = useMemo(
    () =>
      new Set(
        (pastOrders.data?.myGuestOrders ?? []).flatMap((order) =>
          order.items.map((item) => item.name.toLowerCase())
        )
      ),
    [pastOrders.data]
  )

  const { categories, itemsByCategory, featured, hero } = useMemo(() => {
    // What the restaurant isn't serving goes last.
    const cats = [...(menu?.categories ?? [])].sort(
      (a, b) => Number(isOff(a)) - Number(isOff(b)) || a.sortOrder - b.sortOrder
    )
    const off = new Set(cats.filter((cat) => isOff(cat)).map((cat) => cat.id))
    const byCategory = new Map<string, GuestMenuItem[]>()
    const items = menuItems.map((item) =>
      off.has(item.categoryId) ? { ...item, categoryOff: true } : item
    )
    for (const item of items) {
      const list = byCategory.get(item.categoryId) ?? []
      list.push(item)
      byCategory.set(item.categoryId, list)
    }
    const shown = cats.filter((cat) => byCategory.get(cat.id)?.length)
    const reorder = items.filter(
      (item) => !item.categoryOff && reorderNames.has(item.name.toLowerCase())
    )
    const drinksCategory = shown.find(
      (cat) => DRINKS.test(cat.name) && !off.has(cat.id)
    )
    let rail: { title: string; items: GuestMenuItem[] } | null = null
    const isReorder = reorder.length > 0
    if (isReorder) rail = { title: t("Order again"), items: reorder }
    else if (drinksCategory)
      rail = {
        title: t("Start with a drink 👋"),
        items: byCategory.get(drinksCategory.id) ?? [],
      }
    else if (shown[0] && !off.has(shown[0].id))
      rail = {
        title: t("Start with {category}", {
          category: menuText(shown[0].name).toLowerCase(),
        }),
        items: byCategory.get(shown[0].id) ?? [],
      }
    return {
      categories: shown,
      itemsByCategory: byCategory,
      featured: rail
        ? { ...rail, isReorder, items: rail.items.slice(0, 10) }
        : null,
      hero:
        items.find((item) => item.imageUrl && item.available)?.imageUrl ??
        items.find((item) => item.imageUrl)?.imageUrl ??
        null,
    }
  }, [menu, menuItems, reorderNames, t, menuText])

  // Picks made before the guest changed their allergies or diet are never shown.
  const diet = JSON.stringify([
    session?.account.allergies,
    session?.account.dietaryPreferences,
    session?.account.allergyNotes,
  ])
  const pickedFor = useRef(diet)
  const refetchForYou = forYouQuery.refetch
  useEffect(() => {
    if (pickedFor.current === diet) return
    pickedFor.current = diet
    if (session) refetchForYou().catch(() => undefined)
  }, [diet, session, refetchForYou])
  const picksReady = session && !forYouQuery.loading && !forYouQuery.error

  const [trending, forYou] = useMemo(() => {
    const byId = new Map(menuItems.map((item) => [item.id, item]))
    const listed = (ids: string[] = []) =>
      ids.flatMap((id) => byId.get(id) ?? [])
    return [
      listed(trendingQuery.data?.guestTrendingItemIds),
      picksReady ? listed(forYouQuery.data?.guestForYou) : [],
    ]
  }, [menuItems, trendingQuery.data, forYouQuery.data, picksReady])

  const round = lastRound.data?.myLastRound
  const again = useMemo(
    () => (round && menu ? buildRound(round, menu) : null),
    [round, menu]
  )

  const refetchRound = lastRound.refetch
  const checkRound = useCallback(
    () => refetchRound().then(({ data }) => data?.myLastRound?.orderId ?? null),
    [refetchRound]
  )
  const sheetOpen =
    openItem !== null ||
    cartOpen ||
    tabOpen ||
    ordersOpen ||
    accountOpen ||
    pointsOpen ||
    signIn !== null
  const roundDue =
    round != null &&
    canOrder &&
    cart.count === 0 &&
    !sheetOpen &&
    // Until the orders load, this one may still be on its way.
    Boolean(recentOrders.data ?? recentOrders.error) &&
    isRoundDue(
      round,
      orders.find((order) => order.id === round.orderId)?.status,
      now
    )

  /** Checks stock first: the page may have been open since the last round. */
  const reviewRound = async () => {
    if (!round || !again) return
    const current = await menuQuery
      .refetch()
      .then(({ data }) => data?.guestMenu)
      .catch(() => undefined)
    const latest = current
      ? buildRound(round, withPauses(current, pauses))
      : again
    // Something has just sold out: the card now says what, so let them see it.
    if (latest.missing.some((name) => !again.missing.includes(name))) return
    for (const line of latest.lines) cart.add(line)
    setCartOpen(true)
  }

  const hasName = Boolean(session?.account.displayName?.trim())
  /** Asks for the guest's name once (no sign-up, no text message), then `then`. */
  const requireSignIn = (reason: string, then?: () => void) => {
    if (session && hasName) then?.()
    else setSignIn({ reason, then })
  }

  const openTab = () =>
    requireSignIn(
      guestText("Add your name to open a tab for your table."),
      async () => {
        if (!token) return
        try {
          await startVisit({ variables: { slug, token } })
        } catch {
          // The tab sheet shows what went wrong when it loads.
        }
        setTabOpen(true)
      }
    )

  const quickAdd = (item: GuestMenuItem) =>
    cart.add({
      menuItemId: item.id,
      name: item.name,
      unitPrice: item.price,
      imageUrl: item.imageUrl,
      quantity: 1,
      modifiers: [],
      notes: "",
    })

  /** Rejects when it didn't work, for the sheet to say why. */
  const joinPoints = async () => {
    await joinLoyalty({
      variables: { slug },
      update: (cache, { data }) => {
        if (data)
          cache.writeQuery({
            query: GUEST_LOYALTY,
            variables: { slug },
            data: { guestLoyalty: data.joinLoyalty },
          })
      },
    })
  }
  const confirmPhoneForPoints = () => {
    setPointsOpen(false)
    setSignIn({
      reason: guestText(
        "Your points are kept on your phone number. We'll text you a code to confirm it."
      ),
      phoneFirst: true,
      then: () => {
        void joinPoints()
          // The sheet still offers to join.
          .catch(() => undefined)
          .finally(() => {
            setPointsOpen(true)
            // Confirming may have moved the guest to the account they had.
            void client.refetchQueries({ include: "active" })
          })
      },
    })
  }

  /** One tap: puts a free item in the cart if it isn't there, then shows the price. */
  const claimReward = (reward: GuestReward) => {
    setRewardId(reward.id)
    setPointsOpen(false)
    const item = menuItems.find(({ id }) => id === reward.menuItemId)
    const inCart = cart.lines.some((line) => line.menuItemId === item?.id)
    if (!item || inCart) return setCartOpen(true)
    if (canQuickAdd(item)) {
      quickAdd(item)
      return setCartOpen(true)
    }
    setCartOpen(false)
    setFromCart("reward")
    setOpenItem(item)
  }

  if (venueQuery.error && !venue)
    return (
      <FullPageMessage
        title={t("This QR code isn't working")}
        body={t(errorMessage(venueQuery.error))}
      />
    )

  // Only a walk-in code can open a food hall, so nobody else waits for the answer.
  const maybeHall =
    venue?.point?.kind === "WALK_IN" && hallQuery.loading && !hallQuery.data

  if (!venue || !themeReady || maybeHall)
    return (
      <div className="mx-auto min-h-dvh max-w-lg animate-pulse bg-white">
        <div className="h-56 bg-neutral-200" />
        <div className="space-y-4 p-5">
          <div className="h-8 w-48 rounded-full bg-neutral-200" />
          <div className="h-4 w-32 rounded-full bg-neutral-100" />
          <div className="flex gap-3 pt-4">
            {[0, 1, 2].map((key) => (
              <div
                key={key}
                className="size-36 rounded-[12px] bg-neutral-100"
              />
            ))}
          </div>
        </div>
      </div>
    )

  if (token && hallQuery.data?.guestVenue.foodHall)
    return (
      <HallVenueScreen slug={slug} token={token} venue={venue} theme={theme} />
    )

  // The restaurant's own cover photo, or a dish from the menu until it sets one.
  const cover = venue.restaurant.coverUrl ?? hero
  const menuOpen =
    theme.paged && categories.some((category) => category.id === menuAt)

  const rails = [
    // Category photos already lead to the drinks, so only what they had before.
    theme.paged && !featured?.isReorder ? null : featured,
    { title: t("For you"), items: forYou },
    { title: t("Trending now"), items: trending },
  ].map((rail) =>
    rail && rail.items.length > 0 ? (
      <section key={rail.title} className="mt-6">
        <h2 className="mb-3 font-heading text-lg font-bold">{rail.title}</h2>
        <div className="guest-scroll-row -mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
          {rail.items.map((item, index) => (
            <FeaturedCard
              key={item.id}
              item={item}
              index={index}
              badge={badgeFor(item, reorderNames)}
              currency={currency}
              onOpen={() => setOpenItem(item)}
              canOrder={canOrder}
              onQuickAdd={
                canOrder && canQuickAdd(item) ? () => quickAdd(item) : null
              }
            />
          ))}
        </div>
      </section>
    ) : null
  )

  const dietFilter = (
    <DietFilter
      diets={dietChoices}
      hasAllergies={allergies.length > 0}
      filter={filter}
      onChange={setFilter}
    />
  )

  const renderItems = (items: GuestMenuItem[]) => (
    <ItemList
      items={items}
      theme={theme}
      currency={currency}
      canOrder={canOrder}
      badgeOf={(item) => badgeFor(item, reorderNames)}
      onOpen={setOpenItem}
      onQuickAdd={(item) =>
        canOrder && canQuickAdd(item) ? () => quickAdd(item) : null
      }
    />
  )

  return (
    <div className="relative mx-auto min-h-dvh max-w-lg bg-white pb-32 shadow-sm">
      {menuOpen && menuAt ? (
        <MenuPage
          categories={categories}
          itemsByCategory={itemsByCategory}
          openAt={menuAt}
          filters={dietFilter}
          onBack={() => window.history.back()}
          renderItems={renderItems}
        />
      ) : (
        <>
          <VenueCover
            cover={cover}
            logoUrl={venue.restaurant.logoUrl}
            name={venue.restaurant.name}
            compact={theme.paged}
          />

          <main className="relative -mt-7 rounded-t-[28px] bg-white px-5 pt-6">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="font-heading text-[28px] leading-tight font-bold tracking-tight">
                  {venue.restaurant.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-1 text-sm text-neutral-500">
                  {venue.point?.kind === "WALK_IN" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setDiningType((type) =>
                          type === "DINE_IN" ? "TAKEAWAY" : "DINE_IN"
                        )
                      }
                      className="inline-flex items-center gap-1 font-medium text-neutral-700"
                    >
                      {diningType === "DINE_IN" ? (
                        <ForkKnifeIcon className="size-4" />
                      ) : (
                        <BagIcon className="size-4" />
                      )}
                      {diningType === "DINE_IN" ? t("Eat here") : t("Takeaway")}
                      <CaretDownIcon weight="bold" className="size-3" />
                    </button>
                  ) : venue.point ? (
                    <span className="font-medium text-neutral-700">
                      {inRoom ? t("Room service") : t("Dine-in")}
                    </span>
                  ) : null}
                  {venue.point ? (
                    <>
                      <span aria-hidden>·</span>
                      {tableMode ? (
                        <button
                          type="button"
                          onClick={openTab}
                          className="inline-flex items-center gap-1 font-medium text-neutral-700"
                        >
                          {venue.point.label}
                          <CaretDownIcon weight="bold" className="size-3" />
                        </button>
                      ) : (
                        <span>{venue.point.label}</span>
                      )}
                    </>
                  ) : null}
                </div>
              </div>
              <LanguageSwitch />
              {orders.length > 0 ? (
                <button
                  type="button"
                  aria-label={t("Your orders")}
                  onClick={() => setOrdersOpen(true)}
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-neutral-100 text-neutral-800 transition active:scale-95"
                >
                  <ClockCounterClockwiseIcon
                    weight="bold"
                    className="size-[18px]"
                  />
                </button>
              ) : null}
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
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-full transition active:scale-95",
                  session
                    ? "bg-guest-accent text-guest-on-accent"
                    : "bg-neutral-100 text-neutral-800"
                )}
              >
                {session?.account.displayName ? (
                  <span className="text-sm font-semibold">
                    {session.account.displayName.charAt(0).toUpperCase()}
                  </span>
                ) : (
                  <UserIcon weight="bold" className="size-[18px]" />
                )}
              </button>
            </div>

            {venue.restaurant.description ? (
              <p className="mt-3 text-sm text-neutral-500">
                {venue.restaurant.description}
              </p>
            ) : null}

            <WaitLine waits={waits} className="mt-3" />
            {canOrder && pauseNotice(pauses) ? (
              <Notice>{pauseNotice(pauses, t, menuText)}</Notice>
            ) : null}

            {venue.point && token && !venue.acceptingOrders ? (
              <Notice>
                {venue.orderingPausedHere
                  ? t(
                      "Phone ordering is off here right now. Please order with staff. You can still browse and pay."
                    )
                  : t(
                      "Not taking phone orders right now. You can still browse."
                    )}
              </Notice>
            ) : null}

            {session ? <RefundNotice slug={slug} /> : null}

            {inRoom && token ? (
              <RoomCharges
                charges={roomCharges.charges}
                slug={slug}
                token={token}
                currency={currency}
                onChanged={roomCharges.refetch}
              />
            ) : null}

            <OrderStatusCard
              orders={ordersToShow(orders, now)}
              now={now}
              onOpen={() => setOrdersOpen(true)}
            />

            {loyalty ? (
              <PointsCard
                loyalty={loyalty}
                currency={currency}
                onOpen={() => setPointsOpen(true)}
              />
            ) : null}

            {again && canOrder && cart.count === 0 ? (
              <AnotherRound
                lines={again.lines}
                missing={again.missing}
                onReview={reviewRound}
              />
            ) : null}

            {menuQuery.error && !menu ? (
              <Notice>{t(errorMessage(menuQuery.error))}</Notice>
            ) : null}

            {dietFilter}

            {theme.paged ? null : rails}

            {categories.length > 0 ? (
              <section className={theme.paged ? "mt-6" : "mt-8"}>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="font-heading text-lg font-bold">
                    {t("Browse menu")}
                  </h2>
                  {tableMode && canOrder ? (
                    <button
                      type="button"
                      onClick={openTab}
                      disabled={visitState.loading}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-neutral-200 px-3.5 text-sm font-semibold shadow-sm transition active:scale-95"
                    >
                      <UsersThreeIcon weight="bold" className="size-4" />
                      {session ? t("Table tab") : t("Open a group tab")}
                    </button>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                  {categories.map((category, index) => (
                    <CategoryTile
                      key={category.id}
                      category={category}
                      items={itemsByCategory.get(category.id) ?? []}
                      index={index}
                      onOpen={() =>
                        theme.paged
                          ? openMenu(category.id)
                          : sections.current.get(category.id)?.scrollIntoView({
                              behavior: "smooth",
                              block: "start",
                            })
                      }
                    />
                  ))}
                </div>
              </section>
            ) : menuQuery.loading ? (
              <div className="mt-8 grid grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((key) => (
                  <div
                    key={key}
                    className="aspect-[3/2] animate-pulse rounded-[12px] bg-neutral-100"
                  />
                ))}
              </div>
            ) : menu?.items.length ? (
              <p className="mt-8 text-center text-neutral-500">
                {t("Nothing on the menu matches all of these.")}
              </p>
            ) : null}

            {theme.paged
              ? rails
              : categories.map((category) => (
                  <section
                    key={category.id}
                    ref={(element) => {
                      if (element) sections.current.set(category.id, element)
                      else sections.current.delete(category.id)
                    }}
                    className="mt-8 scroll-mt-4"
                  >
                    <h2 className="font-heading text-lg font-bold">
                      {menuText(category.name)}
                    </h2>
                    <CategoryOffNote category={category} />
                    {renderItems(itemsByCategory.get(category.id) ?? [])}
                  </section>
                ))}
          </main>
        </>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {tableMode && session && token && venue.onlinePaymentAllowed ? (
          <MenuSplitInvite
            slug={slug}
            token={token}
            currency={currency}
            onJoin={() => {
              setJoins((count) => count + 1)
              setTabOpen(true)
            }}
          />
        ) : null}
        {round && again ? (
          <RoundReminder
            orderId={round.orderId}
            due={roundDue}
            now={now}
            lines={again.lines}
            missing={again.missing}
            onCheck={checkRound}
            onReview={reviewRound}
          />
        ) : null}
        {cart.count > 0 ? (
          <OrderButton
            count={cart.count}
            total={cart.estimate}
            currency={currency}
            pill={theme.paged}
            onClick={() => setCartOpen(true)}
          />
        ) : tableMode && token ? (
          // Also before a guest has ordered: staff may have rung it up.
          <button
            type="button"
            onClick={() => (session ? setTabOpen(true) : openTab())}
            className="pointer-events-auto ml-auto flex h-12 items-center gap-2 rounded-full bg-white px-5 font-semibold shadow-xl ring-1 ring-black/5 transition active:scale-[0.98]"
          >
            <ReceiptIcon weight="bold" className="size-5" />
            {t("Tab & pay")}
          </button>
        ) : null}
      </div>

      <OrdersSheet
        open={ordersOpen}
        onOpenChange={setOrdersOpen}
        orders={orders}
        now={now}
        currency={currency}
        points={orderPoints.data?.myRecentOrders}
        loading={gettingOrder || (recentOrders.loading && orders.length === 0)}
        error={
          recentOrders.error && orders.length === 0
            ? errorMessage(recentOrders.error)
            : null
        }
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
        onClose={() => {
          setOpenItem(null)
          if (fromCart) setCartOpen(true)
          setFromCart(null)
        }}
        onAdd={(line) =>
          cart.add(
            fromCart === "suggested" ? { ...line, suggested: true } : line
          )
        }
      />
      {token ? (
        <CartSheet
          open={cartOpen}
          onOpenChange={setCartOpen}
          cart={cart}
          venue={venue}
          waits={waits}
          warningFor={(id) =>
            allergyWarning(diets.get(id), allergies, t)?.text ?? null
          }
          slug={slug}
          token={token}
          session={hasName ? session : null}
          diningType={diningType}
          onDiningTypeChange={setDiningType}
          onRequireSignIn={() => {
            setCartOpen(false)
            setSignIn({
              reason: guestText(
                "So the restaurant knows whose order it is. No sign-up needed."
              ),
              then: () => setCartOpen(true),
            })
          }}
          onEditProfile={() => setAccountOpen(true)}
          roomChargeAllowed={roomChargeQuery.data?.roomChargeAllowed}
          loyalty={loyalty}
          rewardId={rewardId}
          onUseReward={claimReward}
          onRemoveReward={() => setRewardId(null)}
          onOpenPoints={() => {
            setCartOpen(false)
            setPointsOpen(true)
          }}
          onRoomCharge={() => {
            setCartOpen(false)
            setRewardId(null)
            void refetchLoyalty().catch(() => undefined)
            // Its status shows at the top of the front page.
            homeScroll.current = 0
            if (menuOpen) window.history.back()
            else window.scrollTo({ top: 0, behavior: "smooth" })
            void roomCharges.refetch().catch(() => undefined)
          }}
          onRefused={() => {
            refresh()
            // The hotel may have just stopped taking room charges.
            if (inRoom) roomChargeQuery.refetch().catch(() => undefined)
          }}
          menuItems={safeToOffer(menuItems, session?.account.allergyNotes)}
          onChoose={(item) => {
            setCartOpen(false)
            setFromCart("suggested")
            setOpenItem(item)
          }}
          onPlaced={() => {
            setCartOpen(false)
            setRewardId(null)
            void refetchLoyalty().catch(() => undefined)
            setOrdersOpen(true)
            setGettingOrder(true)
            void recentOrders
              .refetch()
              .catch(() => undefined)
              .finally(() => setGettingOrder(false))
            void pastOrders.refetch()
            void lastRound.refetch()
            // Shows what has just sold out before another round is offered.
            void menuQuery.refetch()
          }}
        />
      ) : null}
      {tableMode && token && session ? (
        <TabSheet
          // Joining a split starts the sheet afresh, at this guest's share.
          key={joins}
          joinSplit={joins > 0}
          open={tabOpen}
          onOpenChange={setTabOpen}
          venue={venue}
          slug={slug}
          token={token}
        />
      ) : null}
      {session ? (
        <AccountSheet
          open={accountOpen}
          onOpenChange={setAccountOpen}
          session={session}
        />
      ) : null}
      {loyalty ? (
        <PointsSheet
          open={pointsOpen}
          onOpenChange={setPointsOpen}
          loyalty={loyalty}
          restaurantName={venue.restaurant.name}
          currency={currency}
          menuItems={menuItems}
          inUseId={rewardInUse(loyalty, rewardId, cart.lines)?.id ?? null}
          onJoin={joinPoints}
          onConfirmPhone={confirmPhoneForPoints}
          onUse={canOrder ? claimReward : undefined}
          onRemove={() => setRewardId(null)}
        />
      ) : null}
      <SignInSheet
        phoneFirst={signIn?.phoneFirst}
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

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {children}
    </p>
  )
}

export function FullPageMessage({
  title,
  body,
  action,
}: {
  title: string
  body: string
  action?: ReactNode
}) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-3 bg-white px-8 text-center">
      <QrCodeIcon className="size-12 text-neutral-300" />
      <h1 className="font-heading text-2xl font-bold">{title}</h1>
      <p className="text-neutral-500">{body}</p>
      {action}
    </div>
  )
}
