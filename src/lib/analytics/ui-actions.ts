/**
 * Names for the buttons the product team tracks in PostHog.
 *
 * Autocapture masks element text, so without a label a click only shows up
 * as "second div in a form". Spreading `uiAction("order_placed")` onto a
 * button adds a `data-ph-capture-attribute-action` attribute, which PostHog
 * records as an `action` property on the click, without exposing any text.
 * In PostHog, filter autocapture events by `action` or build actions on it.
 *
 * Extra details become properties too: keep them to IDs and categories,
 * never customer data.
 */
export const UI_ACTIONS = [
  // Login
  "login_restaurant_code_submitted",
  "login_staff_selected",
  "login_pin_submitted",
  // Taking an order
  "menu_item_opened",
  "item_added_to_order",
  "bag_opened",
  "discount_code_applied",
  "payment_method_selected",
  "order_placed",
  "last_receipt_opened",
  "fullscreen_toggled",
  // Kitchen
  "kitchen_order_advanced",
  "queue_payment_opened",
  // After the sale
  "bill_opened",
  "receipt_printed",
  "receipt_delivery_retried",
  "order_comp_confirmed",
  "refund_submitted",
  // Shifts
  "shift_open_submitted",
  "shift_close_submitted",
] as const

export type UiAction = (typeof UI_ACTIONS)[number]

export function uiAction(
  action: UiAction,
  details: Record<string, string> = {}
): Record<string, string> {
  const attributes: Record<string, string> = {
    "data-ph-capture-attribute-action": action,
  }
  for (const [key, value] of Object.entries(details)) {
    attributes[`data-ph-capture-attribute-${key}`] = value
  }
  return attributes
}
