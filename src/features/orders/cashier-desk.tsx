import { MotionList } from "@/components/motion/motion-list"
import { MotionValue } from "@/components/motion/motion-value"
import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { usePlanAccess } from "@/lib/plan-access"
import { CustomerLookup } from "@/features/orders/customer-lookup"
import {
  ManualMomoFields,
  canRecordManualMomo,
  useManualMomo,
} from "@/features/orders/manual-momo"
import { MomoPhoneInput } from "@/features/orders/momo-phone-input"
import {
  AT_PAUSED_MESSAGE,
  AtPausedNote,
  useAtPaused,
} from "@/features/orders/at-momo"
import { MomoOtpDialog, needsMomoOtp } from "@/features/orders/momo-otp-dialog"
import {
  TillPointsPanel,
  tillReward,
  useTillPoints,
} from "@/features/loyalty/till-points"
import type { TillPoints } from "@/features/loyalty/till-points"
import type { LoyaltyReward } from "@/features/loyalty/operations"
import { useMediaQuery } from "@/lib/use-media-query"
import { AdaptiveDialogPopup } from "@/components/mobile/adaptive-dialog-popup"
import { useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { Dialog } from "@base-ui/react/dialog"
import {
  ClockIcon,
  DeviceMobileIcon,
  MoneyIcon,
  BankIcon,
  WalletIcon,
  ArrowsOutIcon,
  ArrowsInIcon,
  MinusIcon,
  PlusIcon,
  ShoppingBagIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { NotificationButton } from "@/components/layout/notification-button"
import { useLanguage } from "@/components/language-provider"
import { MealPreparationTime } from "@/components/meal-preparation-time"
import { EmptyState, ErrorState } from "@/components/content-state"
import { Input } from "@/components/ui/input"
import { dismissToast, toast } from "@/components/ui/toaster"
import { CATEGORY_PAUSES, backAt, isOff } from "@/features/menu/category-pause"
import { POLL_INTERVAL } from "@/lib/polling"
import { CategoryCard } from "@/features/menu/category-card"
import { diningLabel } from "@/features/orders/labels"
import type { DiningType } from "@/features/orders/labels"
import { FLOOR_TABLES } from "@/features/qr-ordering/operations"
import { TablePicker } from "./table-picker"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
} from "@/features/menu/model"
import { CURRENT_SHIFT_QUERY } from "@/features/shifts/current-shift"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { hasErrorCode } from "@/lib/error-code"
import { KILL_SWITCHES, isKillSwitchOn, track } from "@/lib/analytics"
import {
  deviceId,
  enqueueOrder,
  readQueue,
  readMenuCache,
  writeMenuCache,
} from "@/features/offline/queue"
import { normalizeGhanaPhone } from "@/features/payouts/phone"
import { useUrlState } from "@/lib/url-state"
import { useRetryKey } from "@/lib/retry-key"
import { uiAction } from "@/lib/analytics/ui-actions"
import { CashierLiveOrders } from "./cashier-live-orders"
import { StationAlarm } from "./station-alarm"
import {
  QuickOptions,
  hasQuickOptions,
  startingSelection,
  toggleOption,
} from "./quick-options"
import type { Selection } from "./quick-options"
import { ReceiptDialog } from "./receipt-dialog"
import {
  FavouriteButton,
  OfferStrip,
  favouritesFirst,
  offersFor,
  useTillUpsells,
} from "./till-upsells"

interface ModifierOption {
  id: string
  name: string
  priceDelta: number
  active: boolean
  imageUrl?: string | null
}

interface ModifierGroup {
  id: string
  name: string
  minSelections: number
  maxSelections: number
  options: ModifierOption[]
}

interface CounterItem {
  id: string
  categoryId: string
  name: string
  description: string | null
  price: number
  preparationTimeMinutes: number | null
  available?: boolean
  imageUrl: string | null
  modifierGroups: ModifierGroup[]
}

interface CounterMenu {
  menuCategories: Array<{
    id: string
    name: string
    sortOrder: number
    color?: string | null
    off?: boolean
    offUntil?: string | null
  }>
  menuItems: CounterItem[]
}

interface BagLine {
  key: string
  item: CounterItem
  quantity: number
  optionIds: string[]
  summary: string
  notes: string
  unitPrice: number
  /** Added from a prompt, for the upsell report. */
  suggested?: boolean
}

const MENU_QUERY = gql`
  query CounterMenu {
    menuCategories {
      id
      name
      sortOrder
      color
      off
      offUntil
    }
    menuItems {
      id
      categoryId
      name
      description
      price
      preparationTimeMinutes
      available
      imageUrl
      modifierGroups {
        id
        name
        minSelections
        maxSelections
        options {
          id
          name
          priceDelta
          active
          imageUrl
        }
      }
    }
  }
`

const PRICING_ESTIMATE = gql`
  query CounterPricingEstimate($subtotal: Int!, $discountCode: String) {
    pricingEstimate(subtotal: $subtotal, discountCode: $discountCode) {
      subtotal
      discount
      taxAmount
      taxLines {
        name
        amount
        inclusive
      }
      total
    }
  }
`

/** Asked only when a reward is chosen. */
const REWARD_ESTIMATE = gql`
  query CounterRewardEstimate(
    $subtotal: Int!
    $discountCode: String
    $rewardId: ID
  ) {
    pricingEstimate(
      subtotal: $subtotal
      discountCode: $discountCode
      rewardId: $rewardId
    ) {
      subtotal
      discount
      rewardDiscount
      taxAmount
      taxLines {
        name
        amount
        inclusive
      }
      total
    }
  }
`

const CREATE_ORDER = gql`
  mutation CreateCounterOrder($input: CreateOrderInput!) {
    createOrder(input: $input) {
      id
      ticketNumber
      total
    }
  }
`

const RECORD_PAYMENT = gql`
  mutation RecordCounterPayment($input: RecordPaymentInput!) {
    recordPayment(input: $input) {
      id
      receiptDeliveryStatus
    }
  }
`

const INITIATE_MOMO = gql`
  mutation InitiateCounterMomo($input: InitiateMomoPaymentInput!) {
    initiateMomoPayment(input: $input) {
      id
      reference
      status
      providerStatus
      displayText
      failureReason
      receiptDeliveryStatus
    }
  }
`

const tipPresets = [
  { id: "none", label: "None", amount: 0 },
  { id: "2", label: "GHS 2", amount: 200 },
  { id: "5", label: "GHS 5", amount: 500 },
  { id: "10", label: "GHS 10", amount: 1000 },
] as const

type PayMethod = "CASH" | "MOMO" | "MOMO_MANUAL" | "TRANSFER"

/** Every sale starts on Cash; the cashier switches when a guest pays by MoMo. */
const DEFAULT_PAY_METHOD: PayMethod = "CASH"

const payMethodLabels: Record<PayMethod, string> = {
  CASH: "Cash",
  TRANSFER: "Transfer",
  MOMO: "Mobile money",
  MOMO_MANUAL: "MoMo to our number",
}

const networks = [
  { id: "MTN" as const, label: "MTN" },
  { id: "VODAFONE" as const, label: "Telecel" },
  { id: "AIRTELTIGO" as const, label: "AT" },
]

function lineKey(itemId: string, optionIds: string[], notes: string) {
  return `${itemId}:${[...optionIds].sort().join(",")}:${notes.trim()}`
}

function optionPrice(item: CounterItem, optionIds: string[]) {
  const options = item.modifierGroups.flatMap((group) => group.options)
  return optionIds.reduce((sum, id) => {
    const option = options.find((candidate) => candidate.id === id)
    return sum + (option?.priceDelta ?? 0)
  }, 0)
}

function optionSummary(item: CounterItem, optionIds: string[]) {
  const options = item.modifierGroups.flatMap((group) => group.options)
  return optionIds
    .map((id) => options.find((option) => option.id === id)?.name)
    .filter(Boolean)
    .join(" · ")
}

function groupMode(group: ModifierGroup): "radio" | "cards" | "chips" {
  if (group.maxSelections <= 1) return "radio"
  const priced = group.options.some((option) => option.priceDelta !== 0)
  return priced ? "cards" : "chips"
}

export function CashierDesk({
  switcher,
  active = true,
  paired = false,
}: {
  switcher?: ReactNode
  active?: boolean
  /** Shares the screen with the live queue, so it fills only its own side. */
  paired?: boolean
} = {}) {
  const { t } = useLanguage()
  const [fullscreenParam, setFullscreenParam] = useUrlState("fullscreen")
  const fullscreen = fullscreenParam === "1"
  const ownsFullscreen = useRef(false)
  const { data, loading, error, refetch } = useQuery<CounterMenu>(MENU_QUERY, {
    fetchPolicy: "cache-and-network",
    nextFetchPolicy: "cache-and-network",
    notifyOnNetworkStatusChange: true,
  })
  // Lands in the cache, so the menu above updates without loading it again.
  useQuery(CATEGORY_PAUSES, { pollInterval: POLL_INTERVAL.STATUS })
  const compact = useMediaQuery("(max-width: 1023px)")
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine
  )
  const wasSellingOnline = useRef(active && online)
  useEffect(() => {
    const sellingOnline = active && online
    if (sellingOnline && !wasSellingOnline.current) {
      void refetch().catch(() => undefined)
    }
    wasSellingOnline.current = sellingOnline
  }, [active, online, refetch])
  const [cachedMenu, setCachedMenu] = useState<CounterMenu | null>(() =>
    readMenuCache<CounterMenu>()
  )
  const { data: shiftData } = useQuery<{
    currentShift: { id: string } | null
  }>(CURRENT_SHIFT_QUERY, {
    // ShiftBanner (always mounted) polls this query; we only read its cache.
    fetchPolicy: "cache-first",
    notifyOnNetworkStatusChange: false,
  })
  const [createOrder, { loading: creating }] = useMutation(CREATE_ORDER)
  const [recordPayment, { loading: recording }] = useMutation(RECORD_PAYMENT)
  const [initiateMomo, { loading: charging }] = useMutation(INITIATE_MOMO)
  const orderKey = useRetryKey()
  const paymentKey = useRetryKey()
  const manual = useManualMomo()

  const [categoryId, setCategoryId] = useState("all")
  const [search, setSearch] = useState("")
  const [customizing, setCustomizing] = useState<{
    item: CounterItem
    selection?: Selection
    suggested?: boolean
  } | null>(null)
  // Changing it clears the options tapped on the tiles.
  const [tilesKey, setTilesKey] = useState(0)
  const [bagOpen, setBagOpen] = useState(false)
  const [lines, setLines] = useState<BagLine[]>([])
  const [diningType, setDiningType] = useState<DiningType>("TAKEAWAY")
  const [tableId, setTableId] = useState<string | null>(null)
  // Loaded up front so tables can still be chosen if the till goes offline.
  const { has } = usePlanAccess()
  useQuery(FLOOR_TABLES, { skip: !has("FLOOR_PLAN", "QR_TABLE_ORDERING") })
  const [tipChoice, setTipChoice] = useState("none")
  const [customTip, setCustomTip] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [smsConsent, setSmsConsent] = useState(false)
  const [offersConsent, setOffersConsent] = useState(false)
  const [joinPoints, setJoinPoints] = useState(false)
  const [rewardId, setRewardId] = useState<string | null>(null)
  const [deliveryAddress, setDeliveryAddress] = useState("")
  const [deliveryFee, setDeliveryFee] = useState("")
  const [tender, setTender] = useState("")
  const [discountCode, setDiscountCode] = useState("")
  const [appliedDiscountCode, setAppliedDiscountCode] = useState("")
  const [payMethod, setPayMethod] = useState<PayMethod>(DEFAULT_PAY_METHOD)
  const [network, setNetwork] = useState<(typeof networks)[number]["id"]>("MTN")
  const atPaused = useAtPaused()
  const [walletPhone, setWalletPhone] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [otpRequest, setOtpRequest] = useState<{
    reference: string
    network: (typeof networks)[number]["id"]
    ticketNumber: string
  } | null>(null)

  useEffect(() => {
    function syncConnection() {
      setOnline(navigator.onLine)
    }
    window.addEventListener("online", syncConnection)
    window.addEventListener("offline", syncConnection)
    return () => {
      window.removeEventListener("online", syncConnection)
      window.removeEventListener("offline", syncConnection)
    }
  }, [])
  useEffect(() => {
    if (data) {
      writeMenuCache(data)
      setCachedMenu(data)
    }
  }, [data])
  // Stale-while-revalidate: draw the last menu this till saw at once, and let
  // the network result replace it when it lands. Prices shown here are only a
  // preview; the server prices every order, and checkout waits for the live
  // pricing estimate while online.
  const menuSource = data ?? cachedMenu

  useEffect(() => {
    const syncFullscreen = () => {
      if (!document.fullscreenElement && ownsFullscreen.current) {
        ownsFullscreen.current = false
        setFullscreenParam(null)
      }
    }
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !document.fullscreenElement &&
        !bagOpen &&
        !customizing
      )
        setFullscreenParam(null)
    }
    document.addEventListener("fullscreenchange", syncFullscreen)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen)
      document.removeEventListener("keydown", escape)
    }
  }, [bagOpen, customizing, setFullscreenParam])

  useEffect(
    () => () => {
      if (ownsFullscreen.current && document.fullscreenElement)
        void document.exitFullscreen().catch(() => undefined)
    },
    []
  )

  async function toggleFullscreen() {
    if (fullscreen) {
      setFullscreenParam(null)
      if (document.fullscreenElement && ownsFullscreen.current)
        await document.exitFullscreen().catch(() => undefined)
      ownsFullscreen.current = false
    } else {
      setFullscreenParam("1")
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        try {
          await document.documentElement.requestFullscreen()
          ownsFullscreen.current = true
        } catch {
          // Keep the expanded workspace when browser fullscreen is unavailable.
        }
      }
    }
  }

  const upsells = useTillUpsells()
  const { ready: upsellsReady, favouriteItemIds } = upsells
  // Starring a dish doesn't move it while the cashier is still looking at it.
  const [leading, setLeading] = useState<string[]>([])
  const favourites = useRef(favouriteItemIds)
  favourites.current = favouriteItemIds
  useEffect(() => {
    setLeading(favourites.current)
  }, [upsellsReady, categoryId, tilesKey])
  const [offersHidden, setOffersHidden] = useState(false)
  // On a phone the last "added" message would cover the dialog's add button.
  const addedToast = useRef<string | null>(null)
  useEffect(() => {
    if (customizing && addedToast.current) dismissToast(addedToast.current)
  }, [customizing])

  const categories = menuSource?.menuCategories ?? []
  const chosen = categories.find((category) => category.id === categoryId)
  const offIds = categories
    .filter((category) => isOff(category))
    .map((category) => category.id)
    .join()
  const sellable = useMemo(
    () =>
      (menuSource?.menuItems ?? []).filter(
        (item) => item.available !== false && !offIds.includes(item.categoryId)
      ),
    [menuSource?.menuItems, offIds]
  )
  const items = useMemo(() => {
    const query = search.trim().toLowerCase()
    const shown = sellable.filter((item) => {
      const inCategory = categoryId === "all" || item.categoryId === categoryId
      const matches =
        !query ||
        item.name.toLowerCase().includes(query) ||
        (item.description ?? "").toLowerCase().includes(query)
      return inCategory && matches
    })
    return favouritesFirst(shown, leading)
  }, [categoryId, sellable, search, leading])
  const offers = offersHidden
    ? []
    : offersFor(
        lines.map((line) => line.item),
        upsells.pairings,
        sellable,
        favouriteItemIds
      )

  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0
  )
  const tip =
    tipChoice === "percent"
      ? Math.round(subtotal * 0.1)
      : tipChoice === "custom"
        ? (cedisToPesewas(customTip) ?? 0)
        : (tipPresets.find((preset) => preset.id === tipChoice)?.amount ?? 0)
  const tillPoints = useTillPoints(contactPhone, online)
  const reward = smsConsent
    ? tillReward(
        tillPoints,
        rewardId,
        lines.map((line) => line.item.id)
      )
    : null
  const pricing = useQuery<{
    pricingEstimate: {
      subtotal: number
      discount: number
      rewardDiscount?: number
      taxAmount: number
      taxLines: Array<{ name: string; amount: number; inclusive: boolean }>
      total: number
    }
  }>(reward ? REWARD_ESTIMATE : PRICING_ESTIMATE, {
    variables: {
      subtotal,
      discountCode: appliedDiscountCode || null,
      ...(reward ? { rewardId: reward.id } : {}),
    },
    skip: lines.length === 0,
    fetchPolicy: "network-only",
  })
  const estimate = pricing.data?.pricingEstimate
  const deliveryFeePesewas =
    diningType === "DELIVERY" ? (cedisToPesewas(deliveryFee) ?? 0) : 0
  const due =
    (estimate?.total ?? subtotal) + Math.max(tip, 0) + deliveryFeePesewas
  const shiftId = shiftData?.currentShift?.id ?? null
  const busy = creating || recording || charging || manual.loading

  function addLine(
    item: CounterItem,
    optionIds: string[],
    notes: string,
    suggested = false
  ) {
    // Hiding the prompts lasts until the cashier adds the next dish.
    if (!suggested) setOffersHidden(false)
    const kitchenNotes = notes.trim()
    const key = lineKey(item.id, optionIds, kitchenNotes)
    setLines((current) => {
      const existing = current.find((line) => line.key === key)
      if (existing) {
        return current.map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + 1 } : line
        )
      }
      return [
        ...current,
        {
          key,
          item,
          quantity: 1,
          optionIds,
          summary: optionSummary(item, optionIds),
          notes: kitchenNotes,
          unitPrice: item.price + optionPrice(item, optionIds),
          ...(suggested ? { suggested } : {}),
        },
      ]
    })
    setCustomizing(null)
    // Keep the menu in view so the next item is one tap away; the Bag
    // button's count updates, and the cashier opens the bag to pay.
    addedToast.current = toast({
      title: `${item.name} added`,
      status: "success",
    })
  }

  function setQuantity(key: string, quantity: number) {
    setLines((current) =>
      quantity < 1
        ? current.filter((line) => line.key !== key)
        : current.map((line) =>
            line.key === key ? { ...line, quantity } : line
          )
    )
  }

  /** Nothing from one customer's sale may carry over to the next. */
  function startNextSale() {
    setTilesKey((key) => key + 1)
    setLines([])
    setTableId(null)
    setCustomerName("")
    setContactPhone("")
    setSmsConsent(false)
    setOffersConsent(false)
    setJoinPoints(false)
    setRewardId(null)
    setDeliveryAddress("")
    setDeliveryFee("")
    setDiscountCode("")
    setAppliedDiscountCode("")
    setWalletPhone("")
    manual.reset()
    setTipChoice("none")
    setCustomTip("")
    setTender("")
    setPayMethod(DEFAULT_PAY_METHOD)
    setBagOpen(false)
  }

  /** Loads the menu again and puts today's prices on what is in the bag. */
  async function reloadPrices() {
    const [fresh] = await Promise.all([refetch(), pricing.refetch()])
    const dishes = fresh.data?.menuItems ?? []
    setLines((current) =>
      current.map((line) => {
        const item = dishes.find(({ id }) => id === line.item.id)
        if (!item) return line
        return {
          ...line,
          item,
          summary: optionSummary(item, line.optionIds),
          unitPrice: item.price + optionPrice(item, line.optionIds),
        }
      })
    )
  }

  async function placeOrder() {
    setFormError(null)
    if (!shiftId) {
      setFormError("Open a shift before taking orders.")
      return
    }
    if (!lines.length) {
      setFormError("Add a dish to the bag first.")
      return
    }
    if (tipChoice === "custom" && cedisToPesewas(customTip) === null) {
      setFormError("Enter the tip in cedis, like 1.50.")
      return
    }
    const guestPhone = contactPhone.trim()
      ? normalizeGhanaPhone(contactPhone)
      : null
    if (contactPhone.trim() && !guestPhone) {
      setFormError("Enter a Ghana phone number, like 024 123 4567.")
      return
    }
    if (guestPhone && !smsConsent) {
      setFormError("Ask for consent before saving a customer phone number.")
      return
    }
    if (diningType === "DELIVERY" && !deliveryAddress.trim()) {
      setFormError("Enter the delivery address before placing this order.")
      return
    }
    if (
      diningType === "DELIVERY" &&
      deliveryFee.trim() &&
      cedisToPesewas(deliveryFee) === null
    ) {
      setFormError("Enter the delivery fee in cedis, like 10.00.")
      return
    }
    if (tender.trim() && cedisToPesewas(tender) === null) {
      setFormError("Enter the amount received in cedis, like 20.00.")
      return
    }
    if (online && (pricing.loading || pricing.error || !estimate)) {
      setFormError(
        "Wait for pricing to load, or retry the tax and discount calculation."
      )
      return
    }
    const wallet =
      payMethod === "MOMO"
        ? normalizeGhanaPhone(walletPhone || contactPhone)
        : null
    if (payMethod === "MOMO" && due > 0 && !wallet) {
      setFormError(
        "Enter the MoMo wallet number that should receive the prompt."
      )
      return
    }
    // Said before the order is created, so it isn't left waiting for payment.
    if (
      payMethod === "MOMO" &&
      network === "AIRTELTIGO" &&
      atPaused &&
      due > 0
    ) {
      setFormError(t(AT_PAUSED_MESSAGE))
      return
    }
    const manualProblem = payMethod === "MOMO_MANUAL" ? manual.problem() : null
    if (manualProblem && due > 0) {
      setFormError(t(manualProblem))
      return
    }
    if (!online && payMethod !== "CASH" && due > 0) {
      setFormError(
        "Electronic payments are unavailable while this till is offline. Take cash, and it will sync when the connection returns."
      )
      return
    }
    if (!online && appliedDiscountCode) {
      setFormError(
        "Discount codes need a connection. Remove the code or wait until the till is back online."
      )
      return
    }
    const notes = null
    // Left out unless ticked: no answer changes nothing.
    const offers = guestPhone && offersConsent ? { marketingConsent: true } : {}
    // Left out rather than null, so an order without a table is sent as before.
    const table = diningType === "DINE_IN" && tableId ? { tableId } : {}
    if (!online) {
      if (!has("OFFLINE_SELLING")) {
        setFormError(
          "Selling offline isn't in your plan. Take this order once the till is back online."
        )
        return
      }
      if (isKillSwitchOn(KILL_SWITCHES.offlineOrders)) {
        track("offline_order_blocked", {
          item_count: lines.reduce((sum, line) => sum + line.quantity, 0),
          amount_pesewas: due,
        })
        setFormError(
          "Offline orders are switched off for this restaurant right now. Take this order once the till is back online."
        )
        return
      }
      const profile = getAccessTokenProfile()
      if (!profile) {
        setFormError("Sign in again before queueing an offline order.")
        return
      }
      const idempotencyKey = crypto.randomUUID()
      const createdOfflineAt = new Date().toISOString()
      const amount = tender.trim() ? (cedisToPesewas(tender) ?? due) : due
      enqueueOrder({
        idempotencyKey,
        paymentKey: crypto.randomUUID(),
        userId: profile.sub,
        deviceId: deviceId(),
        createdOfflineAt,
        shiftId,
        amount: Math.max(amount, 0),
        status: "queued",
        input: {
          idempotencyKey,
          shiftId,
          diningType,
          ...table,
          channel: "counter",
          deliveryAddress:
            diningType === "DELIVERY" ? deliveryAddress.trim() : null,
          deliveryFee: diningType === "DELIVERY" ? deliveryFeePesewas : 0,
          customerName: customerName.trim() || null,
          customerPhone: guestPhone,
          customerConsent: guestPhone ? true : null,
          ...offers,
          tip,
          notes,
          deviceId: deviceId(),
          createdOfflineAt,
          // The price this till charged from its cached menu. The server
          // reprices at sync and records any difference as a variance.
          offlineTotal: due,
          items: lines.map((line) => ({
            menuItemId: line.item.id,
            quantity: line.quantity,
            modifierOptionIds: line.optionIds,
            notes: line.notes || null,
            ...(line.suggested ? { suggested: true } : {}),
          })),
        },
      })
      track("offline_order_queued", {
        item_count: lines.reduce((sum, line) => sum + line.quantity, 0),
        amount_pesewas: due,
        queued_orders: readQueue().length,
      })
      toast({
        title: "Cash order is queued for sync",
        description:
          "It stays on this device until the connection returns, then syncs once.",
        status: "success",
      })
      startNextSale()
      return
    }
    try {
      const orderInput = {
        shiftId,
        diningType,
        ...table,
        channel: "counter",
        deliveryAddress:
          diningType === "DELIVERY" ? deliveryAddress.trim() : null,
        deliveryFee: diningType === "DELIVERY" ? deliveryFeePesewas : 0,
        customerName: customerName.trim() || null,
        customerPhone: guestPhone,
        customerConsent: guestPhone ? true : null,
        ...offers,
        // Left out unless used, so an order without points is sent as before.
        ...(guestPhone && joinPoints && tillPoints.points === null
          ? { joinLoyalty: true }
          : {}),
        ...(reward ? { rewardId: reward.id } : {}),
        discountCode: appliedDiscountCode || null,
        tip,
        notes,
        items: lines.map((line) => ({
          menuItemId: line.item.id,
          quantity: line.quantity,
          modifierOptionIds: line.optionIds,
          notes: line.notes || null,
          ...(line.suggested ? { suggested: true } : {}),
        })),
      }
      // A retry of the same bag reuses its key, so a lost response replays the
      // first order (and payment) instead of creating a second one.
      const created = await createOrder({
        variables: {
          input: {
            ...orderInput,
            idempotencyKey: orderKey.keyFor(orderInput),
            // What the cashier sees. The server refuses any other total. It
            // isn't part of the key, so a retry still finds the first order.
            expectedTotal: due,
          },
        },
      }).catch(async (refused: unknown) => {
        // Probably a price that changed while this till was open.
        if (hasErrorCode(refused, "CONFLICT"))
          await reloadPrices().catch(() => undefined)
        throw refused
      })
      const order = (
        created.data as
          | {
              createOrder?: { id: string; ticketNumber: string; total: number }
            }
          | undefined
      )?.createOrder
      if (!order) throw new Error("The order was not created.")
      const tendered =
        payMethod !== "CASH"
          ? order.total
          : tender.trim()
            ? cedisToPesewas(tender)
            : order.total
      if (order.total === 0) {
        toast({
          title: "No payment due",
          description: "Order placed. No payment is required.",
          status: "success",
        })
        setReceiptOrderId(order.id)
        setReceiptOpen(false)
      } else if (!tendered || tendered <= 0) {
        throw new Error("Enter the amount received.")
      } else if (payMethod === "MOMO_MANUAL") {
        const recorded = await manual.record(order.id, order.total)
        toast({
          title: `Order ${order.ticketNumber}: ${t("Paid (manual)")}`,
          description:
            recorded?.receiptDeliveryStatus === "FAILED"
              ? `Payment saved: ${formatMoney(order.total)}. Receipt delivery needs a retry; open the digital receipt to print.`
              : `Total ${formatMoney(order.total)}. Receipt ready to print.`,
          status: "success",
        })
        setReceiptOrderId(order.id)
        setReceiptOpen(false)
      } else if (payMethod !== "MOMO") {
        const paymentInput = {
          orderId: order.id,
          method: payMethod,
          amount: tendered,
          receiptChannel: "PRINT",
        }
        const recorded = await recordPayment({
          variables: {
            input: {
              ...paymentInput,
              idempotencyKey: paymentKey.keyFor(paymentInput),
            },
          },
        })
        toast({
          title: `${payMethod === "CASH" ? "Cash" : "Transfer"} order ${order.ticketNumber} is in`,
          description:
            (
              recorded.data as
                | { recordPayment?: { receiptDeliveryStatus: string } }
                | undefined
            )?.recordPayment?.receiptDeliveryStatus === "FAILED"
              ? `Payment saved: ${formatMoney(order.total)}. Receipt delivery needs a retry; open the digital receipt to print.`
              : tendered > order.total
                ? `Total ${formatMoney(order.total)}. Change due ${formatMoney(tendered - order.total)}.`
                : `Total ${formatMoney(order.total)}. Receipt ready to print.`,
          status: "success",
        })
        setReceiptOrderId(order.id)
        setReceiptOpen(false)
      } else {
        const momoInput = {
          orderId: order.id,
          phone: wallet,
          provider: network,
          amount: tendered,
          receiptChannel: "SMS",
        }
        const charged = await initiateMomo({
          variables: {
            input: {
              ...momoInput,
              idempotencyKey: paymentKey.keyFor(momoInput),
            },
          },
        })
        const attempt = (
          charged.data as
            | {
                initiateMomoPayment?: {
                  reference?: string
                  providerStatus?: string | null
                  displayText?: string | null
                  failureReason?: string | null
                  receiptDeliveryStatus?: string
                  status?: string
                }
              }
            | null
            | undefined
        )?.initiateMomoPayment
        if (attempt?.reference && needsMomoOtp(attempt)) {
          setOtpRequest({
            reference: attempt.reference,
            network,
            ticketNumber: order.ticketNumber,
          })
        } else
          toast({
            title: `Order ${order.ticketNumber} placed`,
            description:
              (attempt?.status === "SUCCESS" &&
              attempt.receiptDeliveryStatus === "FAILED"
                ? "Payment saved. Receipt delivery needs a retry; view the digital receipt from order history."
                : null) ||
              attempt?.displayText ||
              attempt?.failureReason ||
              "MoMo prompt sent.",
            status: "success",
          })
      }
      orderKey.reset()
      paymentKey.reset()
      startNextSale()
    } catch (caught) {
      setFormError(mutationMessage(caught, "The order could not be placed."))
    }
  }

  return (
    <div
      className={
        paired
          ? "flex h-full min-h-0 flex-col"
          : fullscreen
            ? "grid h-dvh min-h-0 grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]"
            : "content-page cashier-counter-page"
      }
    >
      {fullscreen && !paired && (
        <div className="hidden min-h-0 lg:contents">
          <CashierLiveOrders />
        </div>
      )}
      <div
        className={
          fullscreen || paired
            ? "flex min-h-0 min-w-0 flex-1 flex-col"
            : "content-region flex max-h-[calc(100dvh-var(--mobile-header-height)-var(--mobile-nav-clearance)-var(--mobile-notice-offset,0px))] flex-col lg:max-h-[calc(100svh-1rem)]"
        }
      >
        <header className="flex flex-wrap items-center justify-between gap-4 px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-[-0.04em] text-balance sm:text-4xl">
              {t("Counter")}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t(
                has("TILL_MOMO")
                  ? "Build the bag, then take cash or send a MoMo prompt."
                  : "Build the bag, then take payment."
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            {receiptOrderId && (
              <Button
                variant="outline"
                onClick={() => setReceiptOpen(true)}
                {...uiAction("last_receipt_opened")}
              >
                Last receipt
              </Button>
            )}
            <Button
              onClick={() => setBagOpen(true)}
              className="shrink-0"
              {...uiAction("bag_opened")}
            >
              <ShoppingBagIcon aria-hidden="true" data-icon="inline-start" />
              {t("Bag")}
              <MotionValue
                value={lines.reduce((sum, line) => sum + line.quantity, 0)}
                className="tabular-nums"
              />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={fullscreen ? "Exit fullscreen (Esc)" : "Enter fullscreen"}
              aria-pressed={fullscreen}
              {...uiAction("fullscreen_toggled")}
              onClick={() => void toggleFullscreen()}
            >
              {fullscreen ? (
                <ArrowsInIcon aria-hidden="true" />
              ) : (
                <ArrowsOutIcon aria-hidden="true" />
              )}
            </Button>
            {active && (!compact || fullscreen) && <StationAlarm inline />}
            {active && (!compact || fullscreen) && <NotificationButton />}
          </div>
        </header>

        <div className="content-region min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search the menu"
              aria-label="Search the menu"
              className="w-full sm:max-w-sm"
            />
            {!fullscreen && switcher}
          </div>
          {compact ? (
            <div className="mt-4">
              <MobileTabs
                label="Menu categories"
                value={categoryId}
                onChange={setCategoryId}
                items={[
                  { id: "all", label: t("All") },
                  ...categories.map((category) => ({
                    id: category.id,
                    label: isOff(category)
                      ? `${category.name} · ${t("Off")}`
                      : category.name,
                  })),
                ]}
              />
            </div>
          ) : (
            <div
              aria-label="Menu categories"
              className="mobile-counter-categories mt-4 flex gap-3 overflow-x-auto p-1 pb-3"
            >
              <CategoryCard
                name="All"
                color="#005B36"
                count={data?.menuItems.length ?? 0}
                active={categoryId === "all"}
                onClick={() => setCategoryId("all")}
              />
              {categories.map((category) => (
                <CategoryCard
                  key={category.id}
                  name={category.name}
                  color={category.color}
                  off={isOff(category)}
                  count={
                    data?.menuItems.filter(
                      (item) => item.categoryId === category.id
                    ).length ?? 0
                  }
                  active={categoryId === category.id}
                  onClick={() => setCategoryId(category.id)}
                />
              ))}
            </div>
          )}

          {error && !menuSource ? (
            <ErrorState
              title="The menu could not be loaded."
              onRetry={refetch}
            />
          ) : loading && !menuSource ? (
            <div className="mobile-counter-menu mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="h-72 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none"
                />
              ))}
            </div>
          ) : items.length === 0 && isOff(chosen) ? (
            <EmptyState
              title={`${chosen?.name} ${t("is turned off")}`}
              description={
                chosen?.offUntil
                  ? `${t("It comes back on by itself:")} ${backAt(chosen.offUntil)}`
                  : t("A manager can turn it back on from the Menu page.")
              }
            />
          ) : items.length === 0 ? (
            <EmptyState
              title="No dishes match this counter."
              description="Try a different search or category. If the menu is empty, ask a manager to add dishes."
              action={
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => {
                    setSearch("")
                    setCategoryId("all")
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <ul
              className={`mobile-counter-menu mt-4 grid gap-4 ${paired ? "xl:grid-cols-2 2xl:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-3"}`}
            >
              {items.map((item) => {
                const category = categories.find(
                  (entry) => entry.id === item.categoryId
                )
                return (
                  <li
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card"
                  >
                    <div
                      // Shorter above option buttons, to keep Add in reach.
                      className={`relative shrink-0 overflow-hidden bg-muted ${hasQuickOptions(item.modifierGroups) ? "h-20" : "aspect-video"}`}
                    >
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt=""
                          className="absolute inset-0 size-full object-cover outline outline-black/10"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center text-3xl font-semibold text-secondary/40">
                          {item.name.slice(0, 1)}
                        </div>
                      )}
                      {category && (
                        <span className="absolute top-3 left-3 rounded-full bg-card/95 px-2.5 py-1 text-[11px] font-semibold">
                          {category.name}
                        </span>
                      )}
                      {upsellsReady && (
                        <FavouriteButton
                          name={item.name}
                          favourite={favouriteItemIds.includes(item.id)}
                          onChange={(favourite) =>
                            void upsells.setFavourite(item.id, favourite)
                          }
                        />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="min-w-0 text-base font-semibold tracking-[-0.02em]">
                          {item.name}
                        </h2>
                        <MealPreparationTime
                          minutes={item.preparationTimeMinutes}
                          appearance="lime"
                        />
                      </div>
                      {item.description && (
                        <p className="line-clamp-2 text-sm text-muted-foreground">
                          {item.description}
                        </p>
                      )}
                      <div className="mt-auto flex flex-col gap-3 pt-1">
                        <p className="text-lg font-semibold tabular-nums">
                          {formatMoney(item.price)}
                        </p>
                        {hasQuickOptions(item.modifierGroups) ? (
                          <QuickOptions
                            key={tilesKey}
                            item={item}
                            onAdd={(optionIds) => addLine(item, optionIds, "")}
                            onMore={(selection) =>
                              setCustomizing({ item, selection })
                            }
                          />
                        ) : (
                          <Button
                            className="h-11 w-full px-5"
                            onClick={() =>
                              // Nothing to choose: add it straight away.
                              item.modifierGroups.length === 0
                                ? addLine(item, [], "")
                                : setCustomizing({ item })
                            }
                            {...uiAction(
                              item.modifierGroups.length === 0
                                ? "item_added_to_order"
                                : "menu_item_opened"
                            )}
                          >
                            <PlusIcon
                              aria-hidden="true"
                              data-icon="inline-start"
                            />
                            {item.modifierGroups.length === 0
                              ? "Add to order"
                              : "Choose options"}
                          </Button>
                        )}
                        {item.modifierGroups.length === 0 && (
                          <Button
                            variant="ghost"
                            className="-mt-1 h-11 w-full text-sm"
                            onClick={() => setCustomizing({ item })}
                            {...uiAction("menu_item_opened")}
                          >
                            Add with a kitchen note
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <OfferStrip
          offers={offers}
          onAdd={(item) =>
            item.modifierGroups.some((group) => group.minSelections > 0)
              ? setCustomizing({ item, suggested: true })
              : addLine(item, [], "", true)
          }
          onDismiss={() => setOffersHidden(true)}
        />

        {customizing && active && (
          <CustomizeDialog
            item={customizing.item}
            selection={customizing.selection}
            onClose={() => setCustomizing(null)}
            onAdd={(optionIds, notes) => {
              addLine(customizing.item, optionIds, notes, customizing.suggested)
              setTilesKey((key) => key + 1)
            }}
          />
        )}

        <BagDrawer
          side={paired ? "left" : "right"}
          open={bagOpen && active}
          onOpenChange={setBagOpen}
          lines={lines}
          diningType={diningType}
          onDiningType={setDiningType}
          tableId={tableId}
          onTable={setTableId}
          online={online}
          tipChoice={tipChoice}
          onTipChoice={setTipChoice}
          customTip={customTip}
          onCustomTip={setCustomTip}
          tip={Math.max(tip, 0)}
          subtotal={subtotal}
          due={due}
          pricingPending={online && lines.length > 0 && !estimate}
          discount={estimate?.discount ?? 0}
          rewardDiscount={reward ? (estimate?.rewardDiscount ?? 0) : 0}
          tillPoints={tillPoints}
          joinPoints={joinPoints}
          onJoinPoints={setJoinPoints}
          earns={
            tillPoints.program
              ? Math.max(
                  0,
                  Math.floor(
                    (estimate?.total ?? subtotal) /
                      tillPoints.program.spendPerPoint
                  )
                )
              : 0
          }
          reward={reward}
          onReward={(next) => {
            setRewardId(next?.id ?? null)
            if (
              !next?.menuItemId ||
              lines.some((line) => line.item.id === next.menuItemId)
            )
              return
            const item = sellable.find(({ id }) => id === next.menuItemId)
            if (!item)
              setFormError(`${next.itemName ?? next.name} is sold out.`)
            else if (
              item.modifierGroups.some((group) => group.minSelections > 0)
            )
              setCustomizing({ item })
            else addLine(item, [], "")
          }}
          taxAmount={estimate?.taxAmount ?? 0}
          taxLines={estimate?.taxLines ?? []}
          customerName={customerName}
          onCustomerName={setCustomerName}
          contactPhone={contactPhone}
          onContactPhone={(phone) => {
            setContactPhone(phone)
            // They agreed for the number that was there.
            setOffersConsent(false)
            setJoinPoints(false)
            setRewardId(null)
          }}
          smsConsent={smsConsent}
          onSmsConsent={setSmsConsent}
          offersConsent={offersConsent}
          onOffersConsent={setOffersConsent}
          deliveryFee={deliveryFee}
          onDeliveryFee={setDeliveryFee}
          tender={tender}
          onTender={setTender}
          deliveryAddress={deliveryAddress}
          onDeliveryAddress={setDeliveryAddress}
          discountCode={discountCode}
          onDiscountCode={setDiscountCode}
          appliedDiscountCode={appliedDiscountCode}
          onApplyDiscount={() =>
            setAppliedDiscountCode(discountCode.trim().toUpperCase())
          }
          payMethod={payMethod}
          offline={!online}
          onPayMethod={setPayMethod}
          network={network}
          onNetwork={setNetwork}
          walletPhone={walletPhone}
          onWalletPhone={setWalletPhone}
          manual={manual}
          onQuantity={setQuantity}
          onClear={() => setLines([])}
          onPlace={placeOrder}
          busy={busy}
          error={
            formError ??
            (pricing.error
              ? mutationMessage(
                  pricing.error,
                  "Could not apply that discount code."
                )
              : null)
          }
        />

        <ReceiptDialog
          orderId={receiptOrderId}
          open={receiptOpen && active}
          onOpenChange={setReceiptOpen}
        />
        {otpRequest && active && (
          <MomoOtpDialog
            key={otpRequest.reference}
            reference={otpRequest.reference}
            network={otpRequest.network}
            title={`Order ${otpRequest.ticketNumber}: enter the one-time code`}
            onClose={() => setOtpRequest(null)}
          />
        )}
      </div>
    </div>
  )
}

function CustomizeDialog({
  item,
  selection,
  onClose,
  onAdd,
}: {
  item: CounterItem
  /** What was already chosen on the tile. */
  selection?: Selection
  onClose: () => void
  onAdd: (optionIds: string[], notes: string) => void
}) {
  const [kitchenNotes, setKitchenNotes] = useState("")
  const [selected, setSelected] = useState<Selection>(
    () => selection ?? startingSelection(item.modifierGroups)
  )

  const optionIds = Object.values(selected).flat()
  const unit = item.price + optionPrice(item, optionIds)
  const missing = item.modifierGroups.find(
    (group) => selected[group.id].length < group.minSelections
  )

  function toggle(group: ModifierGroup, optionId: string) {
    setSelected((current) => ({
      ...current,
      [group.id]: toggleOption(group, current[group.id] ?? [], optionId),
    }))
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="motion-backdrop fixed inset-0 z-50 bg-black/40" />
        <AdaptiveDialogPopup className="fixed top-1/2 left-1/2 z-50 flex max-h-[min(92svh,760px)] w-[min(32rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-lg">
          <div className="relative h-36 shrink-0 bg-muted">
            {item.imageUrl && (
              <img
                src={item.imageUrl}
                alt=""
                className="size-full object-cover outline outline-black/10"
              />
            )}
            <Dialog.Close
              aria-label="Close"
              className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-card/95"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <Dialog.Title className="text-xl font-semibold tracking-[-0.03em]">
              {item.name}
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted-foreground">
              Base {formatMoney(item.price)}
            </Dialog.Description>
            <MealPreparationTime minutes={item.preparationTimeMinutes} />
            <div className="mt-5 space-y-5">
              {item.modifierGroups.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  This dish is served as listed.
                </p>
              )}
              {item.modifierGroups.map((group, index) => (
                <fieldset key={group.id}>
                  <legend className="flex w-full items-center justify-between gap-3 text-xs font-semibold tracking-[0.08em] uppercase">
                    <span>
                      {index + 1}. {group.name}
                    </span>
                    <span
                      className={
                        group.minSelections > 0
                          ? "text-destructive"
                          : "text-muted-foreground"
                      }
                    >
                      {group.minSelections > 0 ? "Required" : "Optional"}
                    </span>
                  </legend>
                  <GroupOptions
                    group={group}
                    selected={selected[group.id] ?? []}
                    onToggle={(optionId) => toggle(group, optionId)}
                  />
                </fieldset>
              ))}
              <label className="block">
                <span className="text-xs font-semibold tracking-[0.08em] uppercase">
                  Special kitchen notes
                </span>
                <textarea
                  value={kitchenNotes}
                  onChange={(event) => setKitchenNotes(event.target.value)}
                  placeholder="e.g. Extra hot shito on the side, cut chicken into smaller pieces..."
                  className="mt-2 min-h-20 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring"
                />
              </label>
            </div>
          </div>
          <div className="border-t border-border/70 p-4">
            <Button
              className="h-11 w-full px-5"
              disabled={Boolean(missing)}
              onClick={() => onAdd(optionIds, kitchenNotes)}
              {...uiAction("item_added_to_order")}
            >
              Add to order
              <span className="tabular-nums">{formatMoney(unit)}</span>
            </Button>
          </div>
        </AdaptiveDialogPopup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function GroupOptions({
  group,
  selected,
  onToggle,
}: {
  group: ModifierGroup
  selected: string[]
  onToggle: (optionId: string) => void
}) {
  const mode = groupMode(group)
  if (mode === "chips") {
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        {group.options.map((option) => {
          const on = selected.includes(option.id)
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(option.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] active:scale-[0.96] motion-reduce:active:scale-100 ${on ? "border-secondary bg-secondary text-secondary-foreground" : "border-border bg-card"}`}
            >
              {option.imageUrl && (
                <img
                  src={option.imageUrl}
                  alt=""
                  className="size-5 rounded-full object-cover"
                />
              )}
              {option.name}
            </button>
          )
        })}
      </div>
    )
  }
  if (mode === "cards") {
    return (
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {group.options.map((option) => {
          const on = selected.includes(option.id)
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(option.id)}
              className={`rounded-xl border px-3 py-3 text-left transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] active:scale-[0.96] motion-reduce:active:scale-100 ${on ? "border-secondary bg-primary/20" : "border-border bg-card"}`}
            >
              <span className="flex items-start gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border text-[10px] ${on ? "border-secondary bg-secondary text-secondary-foreground" : "border-input"}`}
                >
                  {on ? "✓" : ""}
                </span>
                {option.imageUrl && (
                  <img
                    src={option.imageUrl}
                    alt=""
                    className="size-8 rounded-md object-cover"
                  />
                )}
                {option.name}
              </span>
              <span className="mt-2 block pl-6 text-xs font-medium text-secondary">
                {option.priceDelta > 0
                  ? `+${formatMoney(option.priceDelta)}`
                  : "Included"}
              </span>
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <div className="mt-3 grid gap-2">
      {group.options.map((option) => {
        const on = selected.includes(option.id)
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(option.id)}
            className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left text-sm transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] active:scale-[0.96] motion-reduce:active:scale-100 ${on ? "border-secondary bg-primary/20" : "border-border bg-card"}`}
          >
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`flex size-4 items-center justify-center rounded-full border ${on ? "border-secondary" : "border-input"}`}
              >
                {on && <span className="size-2 rounded-full bg-secondary" />}
              </span>
              {option.imageUrl && (
                <img
                  src={option.imageUrl}
                  alt=""
                  className="size-8 rounded-md object-cover"
                />
              )}
              {option.name}
            </span>
            <span
              className={`shrink-0 text-xs font-medium ${option.priceDelta > 0 ? "text-secondary" : "text-muted-foreground"}`}
            >
              {option.priceDelta > 0
                ? `+${formatMoney(option.priceDelta)}`
                : "Included"}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function BagDrawer(props: {
  /** Opens away from the live queue when both are on screen. */
  side: "left" | "right"
  open: boolean
  onOpenChange: (open: boolean) => void
  lines: BagLine[]
  diningType: DiningType
  onDiningType: (value: DiningType) => void
  tableId: string | null
  onTable: (tableId: string | null) => void
  online: boolean
  tipChoice: string
  onTipChoice: (value: string) => void
  customTip: string
  onCustomTip: (value: string) => void
  tip: number
  subtotal: number
  due: number
  /** Taxes and discounts are still being worked out; `due` is only the subtotal. */
  pricingPending: boolean
  discount: number
  /** The part of the discount that points paid for. */
  rewardDiscount: number
  tillPoints: TillPoints
  joinPoints: boolean
  onJoinPoints: (value: boolean) => void
  earns: number
  reward: LoyaltyReward | null
  onReward: (reward: LoyaltyReward | null) => void
  taxAmount: number
  taxLines: Array<{ name: string; amount: number; inclusive: boolean }>
  customerName: string
  onCustomerName: (value: string) => void
  contactPhone: string
  onContactPhone: (value: string) => void
  smsConsent: boolean
  onSmsConsent: (value: boolean) => void
  offersConsent: boolean
  onOffersConsent: (value: boolean) => void
  deliveryFee: string
  onDeliveryFee: (value: string) => void
  tender: string
  onTender: (value: string) => void
  deliveryAddress: string
  onDeliveryAddress: (value: string) => void
  discountCode: string
  onDiscountCode: (value: string) => void
  appliedDiscountCode: string
  onApplyDiscount: () => void
  payMethod: PayMethod
  offline: boolean
  onPayMethod: (value: PayMethod) => void
  network: (typeof networks)[number]["id"]
  onNetwork: (value: (typeof networks)[number]["id"]) => void
  walletPhone: string
  onWalletPhone: (value: string) => void
  manual: ReturnType<typeof useManualMomo>
  onQuantity: (key: string, quantity: number) => void
  onClear: () => void
  onPlace: () => void
  busy: boolean
  error: string | null
}) {
  const [transferConfirmed, setTransferConfirmed] = useState(false)
  const { has } = usePlanAccess()
  const { t } = useLanguage()
  const atPaused = useAtPaused()
  const canManual = canRecordManualMomo(getAccessTokenProfile())
  const { setConfirmed: setManualConfirmed } = props.manual
  useEffect(() => {
    setTransferConfirmed(false)
    setManualConfirmed(false)
  }, [props.open, props.payMethod, props.due, setManualConfirmed])
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="motion-backdrop fixed inset-0 z-50 bg-black/40" />
        <AdaptiveDialogPopup
          side={props.side}
          className={`fixed inset-y-0 z-50 flex w-full max-w-md flex-col border-border/70 bg-card shadow-lg ${props.side === "left" ? "left-0 border-r" : "right-0 border-l"}`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-border/70 px-4 py-4">
            <div>
              <Dialog.Title className="text-lg font-semibold tracking-[-0.03em]">
                Your bag
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted-foreground">
                {props.lines.length === 0
                  ? "Nothing here yet."
                  : (() => {
                      const count = props.lines.reduce(
                        (sum, line) => sum + line.quantity,
                        0
                      )
                      return `${count} ${count === 1 ? "item" : "items"} ready`
                    })()}
              </Dialog.Description>
            </div>
            <div className="flex items-center gap-2">
              {props.lines.length > 0 && (
                <button
                  type="button"
                  onClick={props.onClear}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear all
                </button>
              )}
              <Dialog.Close
                aria-label="Close bag"
                className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
              >
                <XIcon aria-hidden="true" className="size-4" />
              </Dialog.Close>
            </div>
          </div>
          <div className="content-region min-h-0 flex-1 overflow-y-auto px-5 py-4 [&>section]:mb-4 [&>section]:rounded-xl [&>section]:border [&>section]:border-dotted [&>section]:border-border [&>section]:p-4">
            <section aria-label="Service mode">
              <div
                className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1"
                role="radiogroup"
                aria-label="Service mode"
              >
                {(["TAKEAWAY", "DINE_IN", "DELIVERY"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={props.diningType === value}
                    onClick={() => props.onDiningType(value)}
                    className={`h-10 rounded-full text-sm font-medium transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-ring ${props.diningType === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {diningLabel(value)}
                  </button>
                ))}
              </div>
              {props.diningType === "DINE_IN" &&
                has("FLOOR_PLAN", "QR_TABLE_ORDERING") && (
                  <TablePicker
                    value={props.tableId}
                    onChange={props.onTable}
                    online={props.online}
                  />
                )}
            </section>
            {props.lines.length === 0 ? (
              <EmptyState
                title="Your bag is empty."
                description="Add a dish to start the order."
                action={
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => props.onOpenChange(false)}
                  >
                    Browse menu
                  </Button>
                }
              />
            ) : (
              <MotionList className="space-y-3 py-5">
                {props.lines.map((line) => (
                  <li
                    key={line.key}
                    data-motion-id={line.key}
                    className="rounded-xl border border-border/70 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-lg font-semibold text-muted-foreground">
                          {line.item.imageUrl ? (
                            <img
                              src={line.item.imageUrl}
                              alt=""
                              className="size-full object-cover outline outline-black/10"
                            />
                          ) : (
                            line.item.name.slice(0, 1)
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">
                            {line.item.name}
                          </p>
                          {line.summary && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {line.summary}
                            </p>
                          )}
                          {line.notes && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {line.notes}
                            </p>
                          )}
                        </div>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">
                        {formatMoney(line.unitPrice * line.quantity)}
                      </p>
                    </div>
                    <div className="mt-3 flex w-full items-center justify-between gap-2 rounded-full border border-border p-1">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          props.onQuantity(line.key, line.quantity - 1)
                        }
                        className="flex size-8 items-center justify-center rounded-full border border-border"
                      >
                        {line.quantity === 1 ? (
                          <TrashIcon className="size-3.5" />
                        ) : (
                          <MinusIcon className="size-3.5" />
                        )}
                      </button>
                      <MotionValue
                        value={line.quantity}
                        className="w-6 text-center text-sm tabular-nums"
                      />
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() =>
                          props.onQuantity(line.key, line.quantity + 1)
                        }
                        className="flex size-8 items-center justify-center rounded-full border border-border"
                      >
                        <PlusIcon className="size-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </MotionList>
            )}

            <section>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Kitchen tip</h2>
                <span className="text-sm font-semibold text-secondary tabular-nums">
                  +{formatMoney(props.tip)}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {tipPresets.map((preset) => (
                  <TipChip
                    key={preset.id}
                    active={props.tipChoice === preset.id}
                    onClick={() => props.onTipChoice(preset.id)}
                  >
                    {preset.label}
                  </TipChip>
                ))}
                <TipChip
                  active={props.tipChoice === "custom"}
                  onClick={() => props.onTipChoice("custom")}
                >
                  Custom
                </TipChip>
              </div>
              {props.tipChoice === "custom" && (
                <Input
                  inputMode="decimal"
                  value={props.customTip}
                  onChange={(event) => {
                    props.onCustomTip(event.target.value)
                    props.onTipChoice("custom")
                  }}
                  placeholder="Custom GHS"
                  aria-label="Custom tip in cedis"
                  className="mt-3"
                />
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                Customer details
              </h2>
              {has("CUSTOMERS") ? (
                <CustomerLookup
                  offline={props.offline}
                  value={props.customerName}
                  onChange={props.onCustomerName}
                  onSelect={(customer) => {
                    props.onCustomerName(customer.name)
                    props.onContactPhone(customer.phone)
                    props.onSmsConsent(customer.consentStatus === "granted")
                  }}
                />
              ) : (
                <Input
                  value={props.customerName}
                  onChange={(event) => props.onCustomerName(event.target.value)}
                  placeholder="Full name (optional)"
                  aria-label="Customer name"
                />
              )}
              <Input
                value={props.contactPhone}
                onChange={(event) => props.onContactPhone(event.target.value)}
                placeholder="Contact phone (optional)"
                aria-label="Contact phone"
                inputMode="tel"
              />
              <label className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={props.smsConsent}
                  onChange={(event) => props.onSmsConsent(event.target.checked)}
                />
                Customer agrees to receive order and receipt messages on this
                number.
              </label>
              {props.contactPhone.trim() && (
                <label className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={props.offersConsent}
                    onChange={(event) =>
                      props.onOffersConsent(event.target.checked)
                    }
                  />
                  Customer also wants offers from us by text.
                </label>
              )}
              <TillPointsPanel
                till={props.tillPoints}
                consent={props.smsConsent}
                joining={props.joinPoints}
                onJoining={props.onJoinPoints}
                earns={props.earns}
                reward={props.reward}
                onReward={props.onReward}
              />
              {props.diningType === "DELIVERY" && (
                <Input
                  value={props.deliveryFee}
                  onChange={(event) => props.onDeliveryFee(event.target.value)}
                  placeholder="Delivery fee in cedis"
                  aria-label="Delivery fee in cedis"
                  inputMode="decimal"
                />
              )}
              {props.diningType === "DELIVERY" && (
                <Input
                  value={props.deliveryAddress}
                  onChange={(event) =>
                    props.onDeliveryAddress(event.target.value)
                  }
                  placeholder="Delivery address"
                  aria-label="Delivery address"
                  autoComplete="street-address"
                  maxLength={300}
                  required
                />
              )}
            </section>
            <section className="space-y-3">
              <h2 className="text-sm font-semibold">Payment</h2>
              {has("DISCOUNTS") && (
                <div className="flex gap-2">
                  <Input
                    value={props.discountCode}
                    onChange={(event) =>
                      props.onDiscountCode(event.target.value)
                    }
                    placeholder="Discount code"
                    aria-label="Discount code"
                    className="uppercase"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={props.onApplyDiscount}
                    {...uiAction("discount_code_applied")}
                    disabled={!props.discountCode.trim()}
                  >
                    Apply
                  </Button>
                </div>
              )}
              {props.appliedDiscountCode &&
                props.discount > props.rewardDiscount && (
                  <p className="text-xs text-secondary">
                    {props.appliedDiscountCode} applied successfully.
                  </p>
                )}
              <div
                className={
                  canManual && has("TILL_MOMO")
                    ? "grid grid-cols-2 gap-2"
                    : "grid auto-cols-fr grid-flow-col gap-2"
                }
                role="group"
                aria-label="Payment method"
              >
                {(
                  [
                    { id: "CASH", icon: MoneyIcon },
                    { id: "TRANSFER", icon: BankIcon },
                    { id: "MOMO", icon: WalletIcon },
                    { id: "MOMO_MANUAL", icon: DeviceMobileIcon },
                  ] as const
                )
                  .filter(
                    ({ id }) =>
                      (id !== "MOMO" || has("TILL_MOMO")) &&
                      (id !== "MOMO_MANUAL" || canManual)
                  )
                  .map(({ id, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={props.payMethod === id}
                      disabled={props.offline && id !== "CASH"}
                      onClick={() => props.onPayMethod(id)}
                      {...uiAction("payment_method_selected", {
                        payment_method: id,
                      })}
                      className={`flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${props.payMethod === id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                    >
                      <Icon aria-hidden="true" className="size-5" />
                      {t(payMethodLabels[id])}
                    </button>
                  ))}
              </div>
              {props.payMethod === "TRANSFER" && (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={transferConfirmed}
                    onChange={(event) =>
                      setTransferConfirmed(event.target.checked)
                    }
                    className="mt-1"
                  />
                  I have confirmed the transfer was received in the restaurant
                  account.
                </label>
              )}
              {props.payMethod === "MOMO_MANUAL" && (
                <ManualMomoFields
                  manual={props.manual}
                  amount={props.due}
                  disabled={props.busy}
                />
              )}
              {props.payMethod === "CASH" && (
                <Input
                  value={props.tender}
                  onChange={(event) => props.onTender(event.target.value)}
                  placeholder="Amount received, leave blank for the full total"
                  aria-label="Amount received in cedis"
                  inputMode="decimal"
                />
              )}
              {props.payMethod === "CASH" &&
                (cedisToPesewas(props.tender) ?? 0) > props.due && (
                  <div
                    className="flex justify-between text-sm font-semibold text-primary"
                    role="status"
                  >
                    <span>Change due</span>
                    <span>
                      {formatMoney(
                        (cedisToPesewas(props.tender) ?? 0) - props.due
                      )}
                    </span>
                  </div>
                )}
              {props.offline && (
                <p className="text-xs text-muted-foreground">
                  Transfer and MoMo stay off while this till is offline. Cash is
                  saved on this device and sent once, when the connection
                  returns.
                </p>
              )}
              {props.payMethod === "MOMO" && (
                <div className="space-y-2 rounded-xl bg-muted/50 p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    MoMo network
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {networks.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        aria-pressed={props.network === entry.id}
                        disabled={entry.id === "AIRTELTIGO" && atPaused}
                        onClick={() => props.onNetwork(entry.id)}
                        className={`flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl p-2 text-xs font-medium disabled:opacity-50 ${props.network === entry.id ? "bg-primary text-primary-foreground" : "bg-card"}`}
                      >
                        <span className="flex h-8 w-12 items-center justify-center rounded-md bg-white p-1">
                          <img
                            src={`/payment-providers/${entry.id === "MTN" ? "mtn.svg" : entry.id === "VODAFONE" ? "telecel.png" : "at.png"}`}
                            alt=""
                            className="size-full object-contain"
                          />
                        </span>
                        {entry.label}
                      </button>
                    ))}
                  </div>
                  <AtPausedNote />
                  <MomoPhoneInput
                    value={props.walletPhone}
                    onChange={props.onWalletPhone}
                  />
                  <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <ClockIcon aria-hidden="true" className="size-3.5" />A
                    prompt is sent to confirm payment on the phone.
                  </p>
                </div>
              )}
            </section>
          </div>
          <div className="space-y-3 border-t border-border/70 px-4 py-4">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(props.subtotal)}</dd>
              </div>
              <div className="flex justify-between text-secondary">
                <dt>Kitchen tip</dt>
                <dd className="tabular-nums">+{formatMoney(props.tip)}</dd>
              </div>
              {props.discount > props.rewardDiscount && (
                <div className="flex justify-between text-muted-foreground">
                  <dt>Discount</dt>
                  <dd className="tabular-nums">
                    −{formatMoney(props.discount - props.rewardDiscount)}
                  </dd>
                </div>
              )}
              {props.reward && props.rewardDiscount > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <dt>{props.reward.name}</dt>
                  <dd className="tabular-nums">
                    −{formatMoney(props.rewardDiscount)}
                  </dd>
                </div>
              )}
              {props.taxLines.map((tax) => (
                <div
                  key={tax.name}
                  className="flex justify-between text-muted-foreground"
                >
                  <dt>
                    {tax.name}
                    {tax.inclusive ? " (included)" : ""}
                  </dt>
                  <dd className="tabular-nums">
                    {tax.inclusive ? "" : "+"}
                    {formatMoney(tax.amount)}
                  </dd>
                </div>
              ))}
              <div className="flex justify-between pt-1 text-base font-semibold">
                <dt>Total due</dt>
                <dd className="tabular-nums" aria-live="polite">
                  {props.pricingPending
                    ? "Calculating…"
                    : formatMoney(props.due)}
                </dd>
              </div>
            </dl>
            {props.error && (
              <p
                key={props.error}
                className="motion-enter text-sm text-destructive"
                role="alert"
              >
                {props.error}
              </p>
            )}
            <Button
              className="h-12 w-full"
              disabled={
                props.busy ||
                props.lines.length === 0 ||
                (props.payMethod === "TRANSFER" && !transferConfirmed) ||
                (props.payMethod === "MOMO_MANUAL" && !props.manual.confirmed)
              }
              onClick={props.onPlace}
              {...uiAction("order_placed", { payment_method: props.payMethod })}
            >
              {/* The method can be scrolled out of view, so name it here. */}
              {props.busy
                ? "Placing order…"
                : `Place order · ${payMethodLabels[props.payMethod]}`}
            </Button>
          </div>
        </AdaptiveDialogPopup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function TipChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-9 rounded-full px-3 text-sm font-medium ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
    >
      {children}
    </button>
  )
}
