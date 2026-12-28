/**
 * Every product event the browser sends to PostHog, with its properties.
 *
 * Business facts (orders, payments, shifts, refunds, logins) are sent by the
 * API, where they cannot be lost. Events here describe what people do in the
 * UI and what the device goes through: going offline, syncing, retrying.
 *
 * Names are snake_case past tense. Amounts are in pesewas (`*_pesewas`).
 * Never add personal data: no customer names, phone numbers, emails or
 * free text. IDs and categories only.
 */
export interface ClientEvents {
  app_went_offline: { queued_orders: number }
  app_came_online: { offline_seconds: number | null; queued_orders: number }
  offline_order_queued: {
    item_count: number
    amount_pesewas: number
    queued_orders: number
  }
  /** A sale the till could not queue because offline-orders-disabled is on. */
  offline_order_blocked: { item_count: number; amount_pesewas: number }
  offline_order_sync_attempted: {
    outcome: "synced" | "waiting_for_shift" | "conflict" | "failed"
    minutes_queued: number
  }
  momo_otp_prompted: Record<string, never>
  momo_otp_submitted: { accepted: boolean; outcome: string }
  momo_retry_started: {
    order_id: string
    changed_number: boolean
    changed_network: boolean
  }
  /** A guest opened a table's menu from its NFC tag, or its QR code or link. */
  guest_menu_opened: { restaurant_slug: string; opened_by: "tap" | "scan" }
  pwa_installed: Record<string, never>
}

export type ClientEventName = keyof ClientEvents
