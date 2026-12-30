import type { Icon } from "@phosphor-icons/react"
import {
  ChartLineUpIcon,
  CookingPotIcon,
  HouseIcon,
  ReceiptIcon,
  ShoppingBagIcon,
  ClockCounterClockwiseIcon,
  WalletIcon,
} from "@phosphor-icons/react"
import {
  managementNavigation,
  planShows,
  seesManagementItem,
} from "../navigation-model"
import type { AccessTokenProfile } from "@/lib/auth-token"
import { cooks, manages, sells, sellsAndCooks } from "@/lib/roles"
import type { RoleHolder } from "@/lib/roles"
import type { HasFeature } from "@/lib/plan-access"

export interface MobileDestination {
  id: string
  label: string
  to: string
  icon: Icon
  desk?: "status" | "history"
  view?: "sell" | "kitchen"
}

const overview: MobileDestination = {
  id: "overview",
  label: "Overview",
  to: "/overview",
  icon: HouseIcon,
}
const performance: MobileDestination = {
  id: "performance",
  label: "Performance",
  to: "/performance",
  icon: ChartLineUpIcon,
}
const shift: MobileDestination = {
  id: "shift",
  label: "Shift",
  to: "/shift",
  icon: WalletIcon,
}

export function mobileNavigationFor(
  profile: AccessTokenProfile
): MobileDestination[] {
  if (sellsAndCooks(profile))
    return [
      {
        id: "orders",
        label: "Orders",
        to: "/orders",
        icon: CookingPotIcon,
        view: "kitchen",
      },
      {
        id: "history",
        label: "History",
        to: "/orders",
        icon: ClockCounterClockwiseIcon,
        desk: "history",
      },
      manages(profile) ? performance : shift,
    ]
  if (sells(profile))
    return [
      {
        id: "sell",
        label: "Sell",
        to: "/orders",
        icon: ShoppingBagIcon,
        view: "sell",
      },
      {
        id: "orders",
        label: "Orders",
        to: "/orders",
        icon: CookingPotIcon,
        desk: "status",
      },
      {
        id: "history",
        label: "History",
        to: "/orders",
        icon: ClockCounterClockwiseIcon,
        desk: "history",
      },
    ]
  if (cooks(profile) && !manages(profile))
    return [
      { id: "kitchen", label: "Kitchen", to: "/orders", icon: CookingPotIcon },
      shift,
    ]
  return [
    overview,
    {
      id: "orders",
      label: "Orders",
      to: "/orders",
      icon: ReceiptIcon,
      ...(cooks(profile) ? { desk: "history" as const } : {}),
    },
    performance,
  ]
}

export function mobileMoreNavigationFor(
  profile: AccessTokenProfile,
  has: HasFeature = () => true
): MobileDestination[] {
  const primaryPaths = new Set(
    mobileNavigationFor(profile).map((item) => item.to)
  )
  const destinations: MobileDestination[] = []
  if (!primaryPaths.has("/overview")) destinations.push(overview)
  if (manages(profile) && !primaryPaths.has("/performance"))
    destinations.push(performance)
  if (cooks(profile) && manages(profile) && !sells(profile))
    destinations.push({
      id: "kitchen",
      label: "Kitchen",
      to: "/orders",
      icon: CookingPotIcon,
      view: "kitchen",
    })
  for (const item of managementNavigation) {
    if (
      item.to === "/settings" ||
      primaryPaths.has(item.to) ||
      !seesManagementItem(profile, item) ||
      !planShows(profile, item.to, has)
    )
      continue
    destinations.push({ ...item, id: item.to })
  }
  return destinations
}

export function isMobileDestinationActive(
  item: MobileDestination,
  pathname: string,
  desk: string | null
) {
  if (pathname !== item.to) return false
  if (item.desk) return desk === item.desk
  if (item.view === "sell") return desk !== "status" && desk !== "history"
  if (item.view === "kitchen") return desk !== "history"
  return true
}

/** The shell owns the compact title; individual feature presenters own their content. */
export function mobileScreenTitle(
  pathname: string,
  desk: string | null,
  person: RoleHolder
) {
  if (pathname === "/orders") {
    if (sells(person)) {
      if (desk === "history") return "Orders"
      if (cooks(person)) return "Order & Kitchen"
      return desk === "status" ? "Order status" : "Counter"
    }
    if (!cooks(person)) return "Orders"
    return desk === "history" && manages(person) ? "Orders" : "Kitchen"
  }
  const titles: Record<string, string> = {
    "/overview": "Overview",
    "/performance": "Performance",
    "/tables": "Tables",
    "/inventory": "Inventory",
    "/menu": "Menu",
    "/shift": "Shift & cash",
    "/team": "Team",
    "/branches": "Branches",
    "/branches/menu": "Shared menu",
    "/branches/sales": "Item sales by branch",
    "/customers": "Customers",
    "/offers": "Offers",
    "/payments": "Payments",
    "/taxes": "Taxes",
    "/discounts": "Discounts",
    "/settings": "Settings",
  }
  return titles[pathname] ?? "Your workspace"
}
