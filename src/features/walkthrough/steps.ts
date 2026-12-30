import {
  managementNavigation,
  seesManagementItem,
} from "@/components/layout/navigation-model"
import type { AccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import type { Permission } from "@/lib/permissions"
import type { HasFeature } from "@/lib/plan-access"
import { cooks, hasRole, manages, opensShifts, sells } from "@/lib/roles"

export interface WalkthroughStep {
  id: string
  title: string
  body: string
  /** The things worth knowing how to do there. */
  tips: string[]
  /** The navigation item to point at. */
  to?: string
}

/**
 * What to show someone, from the roles they hold and what they may do. A step
 * or a tip is left out when they can't do it or the plan doesn't include it.
 */
export function walkthroughStepsFor(
  profile: AccessTokenProfile,
  has: HasFeature
): WalkthroughStep[] {
  const can = (permission: Permission) => hasPermission(profile, permission)
  const sees = (to: string) =>
    managementNavigation.some(
      (item) => item.to === to && seesManagementItem(profile, item)
    )
  const boss = manages(profile)
  const takesOrders = sells(profile) && can("ORDERS_CREATE")
  const takesPayment = takesOrders && can("PAYMENTS_RECORD")
  const runsShift = opensShifts(profile) && can("SHIFTS_MANAGE")
  const qrOrdering = has("QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING")
  const steps: WalkthroughStep[] = []
  /** Tips given as `false` don't apply to this person. */
  const add = (
    id: string,
    to: string | undefined,
    title: string,
    body: string,
    ...tips: (string | false)[]
  ) =>
    steps.push({
      id,
      to,
      title,
      body,
      tips: tips.filter((tip): tip is string => tip !== false),
    })

  if (boss)
    add(
      "overview",
      "/overview",
      "Today at a glance",
      "Overview shows how the restaurant is doing right now.",
      "Today’s net revenue and number of orders.",
      "Orders still being prepared or ready to serve.",
      "Whether a shift is open."
    )
  if (runsShift)
    add(
      "shift",
      "/shift",
      "Open the shift",
      "Orders need an open shift. Enter the cash in the drawer to open it.",
      "Before closing, finish or void open orders and record every payment.",
      "Then count the notes and coins. Ovaal shows any difference from what it expects.",
      has("INVENTORY") &&
        "If your restaurant counts stock, count every item before the shift can close."
    )
  else if (boss)
    add(
      "shifts",
      "/shift",
      "Check shifts and cash",
      "Shift & cash shows the shift that is open now and the ones before it.",
      "Open a shift to see its orders and takings.",
      "Expected and counted cash show whether the drawer balanced."
    )
  if (takesOrders) {
    add(
      "order",
      "/orders",
      "Take an order",
      "Tap what the customer wants to add it to the bag.",
      "Search the menu, or pick a category.",
      "Dishes that are switched off don’t show here until they are switched back on.",
      "Open the bag to change quantities and to choose how the order is served."
    )
    add(
      "bag",
      "/orders",
      "Finish the bag",
      "Check the bag with the customer before you place the order.",
      "Add their name and phone number so you know whose order it is.",
      "For delivery, enter the address and the delivery fee.",
      has("DISCOUNTS") && "Enter a discount code if the customer has one."
    )
  }
  if (takesPayment)
    add(
      "payment",
      "/orders",
      "Take the payment",
      "In the bag, choose how the customer is paying, then place the order.",
      "For cash, enter the amount received and Ovaal works out the change.",
      has("OFFLINE_SELLING") &&
        "Without internet, take cash only. Those orders are sent when you’re back online.",
      "For an order placed earlier, use Take payment in the live orders."
    )
  if (takesOrders)
    add(
      "history",
      "/orders",
      "Follow orders and find old ones",
      "Every order stays on this screen after you place it.",
      cooks(profile)
        ? "Live orders shows what is new, being prepared and ready."
        : "Order status shows what is new, being prepared and ready.",
      "History lists past orders. Search by ticket number, dish or note.",
      "Open an order to see it and its receipt."
    )
  else if (boss && !sells(profile))
    add(
      "history",
      "/orders",
      "Find any order",
      cooks(profile)
        ? "On the orders screen, open History to see past orders."
        : "Orders keeps every order your team has taken.",
      "Search by ticket number, dish or note.",
      "Open an order to see it and its receipt."
    )
  if (cooks(profile))
    add(
      "tickets",
      "/orders",
      "Follow the kitchen tickets",
      can("ORDERS_ADVANCE")
        ? "New orders appear by themselves. Use the button on a ticket to start cooking, mark it ready, then complete it."
        : "New orders appear by themselves, and you can see how far along each one is.",
      !sells(profile) && "Search for a ticket or a dish.",
      !sells(profile) &&
        "Choose your station to see only its tickets, and turn on Large text to read from further away."
    )
  if (sees("/tables") && has("FLOOR_PLAN", "QR_TABLE_ORDERING"))
    add(
      "tables",
      "/tables",
      "Look after the tables",
      "Tables shows which are free, what is left to pay and who needs help.",
      "Open a table to see its orders.",
      "Requests for a waiter or the bill arrive here with a chime.",
      boss &&
        has("FLOOR_PLAN") &&
        "Use Edit floor plan to lay tables out the way your room looks."
    )
  if (sees("/menu"))
    add(
      "menu",
      "/menu",
      "Set up the menu",
      "Make categories, then add your dishes and their prices.",
      "Add choices, such as sizes or extras, to a dish.",
      "Switch off anything that has run out, and switch it back on later.",
      "Already have a menu in a spreadsheet, PDF or photo? Use Import a menu."
    )
  if (sees("/inventory") && has("INVENTORY"))
    add(
      "inventory",
      "/inventory",
      "Keep track of stock",
      "Inventory shows what you have and what is running low.",
      can("INVENTORY_MANAGE") && "Record deliveries, waste and counts.",
      can("INVENTORY_MANAGE") &&
        "Add a recipe to a meal so each sale takes its ingredients out of stock.",
      "The movement log shows where stock went."
    )
  if (sees("/team"))
    add(
      "team",
      "/team",
      "Add your team",
      "Give each person their own account, so you know who did what.",
      "Choose their roles. One person can hold more than one.",
      "They choose their own PIN the first time they sign in.",
      "Switch off the account of anyone who leaves."
    )
  if (boss && has("CUSTOMERS"))
    add(
      "customers",
      "/customers",
      "Know your customers",
      "Customers keeps the contact details and order history of your guests.",
      "Search by name or phone number.",
      "Open a customer to see what they have ordered."
    )
  if (boss && has("DISCOUNTS"))
    add(
      "discounts",
      "/discounts",
      "Run discounts",
      "Create a discount with a code your cashiers can apply.",
      "Set its value and when it runs.",
      "See how many times it has been used."
    )
  if (boss)
    add(
      "taxes",
      "/taxes",
      "Check your taxes",
      "Choose your business profile once, and tax is worked out on each new order.",
      "A change applies to new orders only. Past sales keep their tax."
    )
  if (sees("/payments"))
    add(
      "payments",
      "/payments",
      "Follow your money",
      "Payments lists every payment taken.",
      "Payouts shows what Paystack has sent you.",
      "Daily check compares the two, so you can spot anything missing."
    )
  if (boss && can("SETTINGS_MANAGE")) {
    add(
      "settings",
      "/settings",
      "Set up your restaurant",
      "Do these once in Settings.",
      "Add your name and logo. They appear on receipts and the sign-in screen.",
      hasRole(profile, "OWNER") &&
        "In Payouts, say where mobile money should go.",
      "In Alerts, choose what you want to be told about."
    )
    if (qrOrdering)
      add(
        "qr",
        "/settings",
        "Let guests order by QR",
        "In Settings, open QR ordering to create your codes and print them.",
        "Guests scan, order and pay from their own phone.",
        "Their orders arrive with the rest of yours."
      )
  }
  if (boss && can("REPORTS_VIEW") && has("PERFORMANCE"))
    add(
      "reports",
      "/performance",
      "See how you’re doing",
      "Performance shows your sales for the dates you pick.",
      "See revenue, best sellers and how each staff member is doing.",
      qrOrdering && "The QR ordering tab shows how guest ordering is going."
    )

  if (!steps.length) return []
  add(
    "preferences",
    undefined,
    "Make it yours",
    "Your profile menu has the rest.",
    "Change your language, light or dark mode, and your PIN.",
    "Choose Show me around to see this again."
  )
  return [
    {
      id: "welcome",
      title: "Welcome to Ovaal",
      body: "Here is a walk through what you’ll use, one screen at a time. Skip it whenever you like, and find it again in your profile menu.",
      tips: [],
    },
    ...steps,
  ]
}
