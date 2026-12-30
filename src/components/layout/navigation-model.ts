import type { Icon } from "@phosphor-icons/react"
import {
  ChartLineUpIcon,
  ChatTextIcon,
  CookingPotIcon,
  PackageIcon,
  ForkKnifeIcon,
  GearSixIcon,
  HouseIcon,
  ArmchairIcon,
  MoneyWavyIcon,
  PercentIcon,
  ReceiptIcon,
  TicketIcon,
  UsersThreeIcon,
  WalletIcon,
} from "@phosphor-icons/react"
import type { AccessTokenProfile } from "@/lib/auth-token"
import { hasPermission, sendsOffers } from "@/lib/permissions"
import { cooks, hasRole, manages, sellsAndCooks } from "@/lib/roles"
import type { RoleHolder } from "@/lib/roles"
import type { Permission } from "@/lib/permissions"
import { canManagePlan, pageFeatures } from "@/lib/plan-access"
import type { HasFeature } from "@/lib/plan-access"

/**
 * Staff don't see what the plan leaves out. Whoever manages the restaurant
 * still does, so they can find out what it is and upgrade.
 */
export function planShows(
  profile: AccessTokenProfile,
  to: string,
  has: HasFeature
) {
  const features = pageFeatures(to)
  return !features || has(...features) || canManagePlan(profile)
}

export function primaryNavigationFor(person: RoleHolder) {
  const overview = { label: "Overview", to: "/overview", icon: HouseIcon }
  // One entry for the orders page, whatever mix of roles someone holds.
  const links = sellsAndCooks(person)
    ? [
        { label: "Order & Kitchen", to: "/orders", icon: CookingPotIcon },
        overview,
      ]
    : [
        overview,
        cooks(person)
          ? { label: "Kitchen", to: "/orders", icon: CookingPotIcon }
          : { label: "Orders", to: "/orders", icon: ReceiptIcon },
      ]
  if (manages(person)) {
    links.push({
      label: "Performance",
      to: "/performance",
      icon: ChartLineUpIcon,
    })
  }
  return links
}

export const managementNavigation = [
  {
    label: "Tables",
    to: "/tables",
    icon: ArmchairIcon,
    permission: "ORDERS_CREATE",
  },
  {
    label: "Inventory",
    to: "/inventory",
    icon: PackageIcon,
    permission: "INVENTORY_VIEW",
  },
  {
    label: "Menu",
    to: "/menu",
    icon: ForkKnifeIcon,
    permission: "MENU_MANAGE",
  },
  {
    label: "Shift & cash",
    to: "/shift",
    icon: WalletIcon,
    permission: "SHIFTS_MANAGE",
  },
  {
    label: "Payments",
    to: "/payments",
    icon: MoneyWavyIcon,
    permission: "REPORTS_VIEW",
  },
  {
    label: "Team",
    to: "/team",
    icon: UsersThreeIcon,
    permission: "STAFF_MANAGE",
  },
  {
    label: "Customers",
    to: "/customers",
    icon: UsersThreeIcon,
    permission: "REPORTS_VIEW",
  },
  {
    label: "Offers",
    to: "/offers",
    icon: ChatTextIcon,
    permission: "OFFERS_SEND",
  },
  {
    label: "Taxes",
    to: "/taxes",
    icon: PercentIcon,
    permission: "SETTINGS_MANAGE",
  },
  {
    label: "Discounts",
    to: "/discounts",
    icon: TicketIcon,
    permission: "SETTINGS_MANAGE",
  },
  {
    label: "Settings",
    to: "/settings",
    icon: GearSixIcon,
    permission: "SETTINGS_MANAGE",
  },
] as const satisfies ReadonlyArray<{
  label: string
  to: string
  icon: Icon
  permission: Permission
}>

export function seesManagementItem(
  profile: AccessTokenProfile,
  item: (typeof managementNavigation)[number]
) {
  if (
    item.to === "/settings" ||
    item.to === "/customers" ||
    item.to === "/taxes" ||
    item.to === "/discounts"
  ) {
    return manages(profile)
  }
  // What the restaurant earns, and where it is paid.
  if (item.to === "/payments") return hasRole(profile, "OWNER")
  if (item.to === "/offers") return sendsOffers(profile)
  if (item.to === "/shift") return true
  // Anyone on the floor: whoever takes orders or payments.
  if (item.to === "/tables")
    return (
      hasPermission(profile, "ORDERS_CREATE") ||
      hasPermission(profile, "PAYMENTS_RECORD")
    )
  return hasPermission(profile, item.permission)
}
