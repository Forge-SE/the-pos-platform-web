import {
  managementNavigation,
  seesManagementItem,
} from "@/components/layout/navigation-model"
import type { AccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import type { HasFeature } from "@/lib/plan-access"
import { cooks, manages, opensShifts, sells } from "@/lib/roles"

export interface WalkthroughStep {
  id: string
  title: string
  body: string
  /** The navigation item to point at. */
  to?: string
}

/**
 * What to show someone, from the roles they hold and what they may do. A step
 * is left out when they can't open its screen or the plan doesn't include it.
 */
export function walkthroughStepsFor(
  profile: AccessTokenProfile,
  has: HasFeature
): WalkthroughStep[] {
  const sees = (to: string) =>
    managementNavigation.some(
      (item) => item.to === to && seesManagementItem(profile, item)
    )
  const takesOrders = sells(profile) && hasPermission(profile, "ORDERS_CREATE")
  const steps: WalkthroughStep[] = []

  if (opensShifts(profile) && hasPermission(profile, "SHIFTS_MANAGE"))
    steps.push({
      id: "shift",
      title: "Open the shift",
      body: "Orders need an open shift. Enter the cash in the drawer to open it, and count the cash again when you close.",
      to: "/shift",
    })
  if (takesOrders)
    steps.push({
      id: "order",
      title: "Take an order",
      body: "Tap what the customer wants to add it to the bag. Open the bag to check the order.",
      to: "/orders",
    })
  if (takesOrders && hasPermission(profile, "PAYMENTS_RECORD"))
    steps.push({
      id: "payment",
      title: "Take the payment",
      body: "In the bag, choose how the customer is paying, then place the order.",
      to: "/orders",
    })
  if (cooks(profile))
    steps.push({
      id: "tickets",
      title: "Follow the kitchen tickets",
      body: hasPermission(profile, "ORDERS_ADVANCE")
        ? "New orders appear by themselves. Use the button on a ticket to start cooking, mark it ready, then complete it."
        : "New orders appear by themselves, and you can see how far along each one is.",
      to: "/orders",
    })
  if (sees("/menu"))
    steps.push({
      id: "menu",
      title: "Set up the menu",
      body: "Add dishes and prices, and switch off anything that has run out.",
      to: "/menu",
    })
  if (sees("/team"))
    steps.push({
      id: "team",
      title: "Add your team",
      body: "Give each person an account and their roles. They choose their own PIN the first time they sign in.",
      to: "/team",
    })
  if (
    manages(profile) &&
    hasPermission(profile, "SETTINGS_MANAGE") &&
    has("QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING")
  )
    steps.push({
      id: "qr",
      title: "Let guests order by QR",
      body: "In Settings, open QR ordering to create your codes and print them.",
      to: "/settings",
    })
  if (
    manages(profile) &&
    hasPermission(profile, "REPORTS_VIEW") &&
    has("PERFORMANCE")
  )
    steps.push({
      id: "reports",
      title: "See how you’re doing",
      body: "Performance shows your sales, best sellers and shifts for the dates you pick.",
      to: "/performance",
    })

  if (!steps.length) return []
  return [
    {
      id: "welcome",
      title: "Welcome to Ovaal",
      body: "Here is a quick look at what you’ll use. Skip it whenever you like, and find it again in your profile menu.",
    },
    ...steps,
  ]
}
