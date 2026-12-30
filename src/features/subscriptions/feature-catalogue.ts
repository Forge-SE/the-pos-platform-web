import type { PlanFeature } from "@/lib/plan-access"

/** What each feature is called, and what it does, for owners and for ops. */
export const FEATURE_COPY: Record<
  PlanFeature,
  { label: string; description: string }
> = {
  DISCOUNTS: {
    label: "Discounts",
    description: "Promotions and discount codes at the till.",
  },
  INVENTORY: {
    label: "Stock",
    description: "Stock levels, recipes and shift stock counts.",
  },
  TILL_MOMO: {
    label: "Mobile money at the till",
    description: "Send a payment request to the customer's phone.",
  },
  OFFLINE_SELLING: {
    label: "Selling offline",
    description: "Take cash orders while the internet is down.",
  },
  FLOOR_PLAN: {
    label: "Floor plan",
    description: "See and arrange your tables on a map of the room.",
  },
  QR_TABLE_ORDERING: {
    label: "QR ordering at tables",
    description: "Guests scan a code on their table to order and pay.",
  },
  QR_WALK_IN_ORDERING: {
    label: "QR ordering for walk-ins",
    description: "Guests scan a code at the counter to order for pickup.",
  },
  CUSTOMERS: {
    label: "Customers",
    description:
      "Keep customer details, see what they order, and give loyalty points.",
  },
  ORDER_READY_SMS: {
    label: "Order-ready texts",
    description: "Text customers when their order is ready.",
  },
  OFFER_TEXTS: {
    label: "Offers by text",
    description: "Text offers to guests who agreed to get them.",
  },
  PERFORMANCE: {
    label: "Performance reports",
    description: "Sales, best sellers, busy times and staff results.",
  },
  DAILY_EMAIL: {
    label: "Daily sales email",
    description: "Yesterday's sales in your inbox every morning.",
  },
  ACCOUNTANT_EXPORT: {
    label: "Accountant export",
    description: "Download sales and tax files for your accountant.",
  },
  STAFF_PERMISSIONS: {
    label: "Custom staff permissions",
    description: "Choose what each person can see and do.",
  },
  PHONE_ORDERING: {
    label: "Phone ordering",
    description: "An assistant answers calls and takes orders.",
  },
}
