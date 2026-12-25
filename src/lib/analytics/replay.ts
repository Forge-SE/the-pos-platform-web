import type { CapturedNetworkRequest, PostHogConfig } from "posthog-js"

import type { RestaurantRole } from "@/lib/auth-token"

/**
 * Session replay rules: what gets recorded, and what never leaves the device.
 *
 * Privacy:
 * - Every input is masked (PINs, MoMo numbers, customer fields, prices typed).
 * - Text inside an element with the `ph-mask` class is masked. Put it on
 *   anything that shows a customer's name, phone number or address.
 * - Anything shaped like a phone number or email is masked wherever it
 *   appears, as a safety net for places that are not marked.
 * - Network requests are recorded as timings only: no headers, no bodies,
 *   and no query strings.
 *
 * Bandwidth: replays upload while they record, and tills often run on mobile
 * data. Only a sample of sessions is recorded, and never on connections that
 * ask to save data or are as slow as 2G.
 */

/** Share of eligible sessions to record. Errors start recording regardless. */
export const REPLAY_SAMPLE_RATE = clampRate(
  Number(import.meta.env.VITE_POSTHOG_REPLAY_SAMPLE_RATE ?? 0.15)
)

function clampRate(rate: number) {
  return Number.isFinite(rate) ? Math.min(Math.max(rate, 0), 1) : 0.15
}

const MASK_CLASS = "ph-mask"

// Runs of digits with the usual separators. Only runs with at least nine
// digits count as phone numbers (024 123 4567, +233 24 123 4567), so dates,
// times, prices and ticket numbers stay readable.
const DIGIT_RUN = /\+?\d[\d\s().-]{7,}\d/g
const MIN_PHONE_DIGITS = 9
// A date followed by a time ("2026-12-06 08:30") also adds up to nine digits.
const ISO_DATE = /\d{4}-\d{1,2}-\d{1,2}/

function looksLikePhoneNumber(run: string) {
  return (
    !ISO_DATE.test(run) && run.replace(/\D/g, "").length >= MIN_PHONE_DIGITS
  )
}
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g

function stars(text: string) {
  return text.replace(/\S/g, "*")
}

/** Decides what each piece of recorded text looks like in the replay. */
export function maskRecordedText(text: string, element?: HTMLElement): string {
  if (element?.closest(`.${MASK_CLASS}`)) return stars(text)
  return text
    .replace(DIGIT_RUN, (run) => (looksLikePhoneNumber(run) ? stars(run) : run))
    .replace(EMAIL, stars)
}

function stripQuery(url: string) {
  return url.split(/[?#]/)[0]
}

export function maskNetworkRequest(
  request: CapturedNetworkRequest
): CapturedNetworkRequest {
  return {
    ...request,
    name: stripQuery(request.name),
    requestHeaders: undefined,
    requestBody: null,
    responseHeaders: undefined,
    responseBody: null,
  }
}

export const replayOptions: PostHogConfig["session_recording"] = {
  sampleRate: REPLAY_SAMPLE_RATE,
  maskAllInputs: true,
  // Every text node goes through maskRecordedText, which keeps ordinary UI
  // text readable and masks marked or contact-shaped text.
  maskTextSelector: "*",
  maskTextFn: maskRecordedText,
  maskCapturedNetworkRequestFn: maskNetworkRequest,
  recordHeaders: false,
  recordBody: false,
}

interface NetworkInformation {
  saveData?: boolean
  effectiveType?: string
}

export interface ReplayContext {
  role: RestaurantRole | null
  /** Signed in to the ops console in this tab without a restaurant session. */
  opsOnly: boolean
  pathname: string
  connection?: NetworkInformation
}

/**
 * Whether this tab may be recorded at all. Sampling then picks which of
 * these sessions actually are.
 *
 * - The ops console shows every restaurant's data and is internal: never.
 * - The kitchen display and the counter's Ready screen run all day, and
 *   replays of them add little: never.
 * - Data-saver or 2G connections: never.
 */
export function mayRecord(context: ReplayContext): boolean {
  if (context.opsOnly || context.pathname.startsWith("/ops")) return false
  if (context.role === "KITCHEN" || context.pathname === "/ready") return false
  const connection = context.connection
  if (connection?.saveData) return false
  if (connection?.effectiveType && /(^|-)2g$/.test(connection.effectiveType))
    return false
  return true
}

export function currentConnection(): NetworkInformation | undefined {
  if (typeof navigator === "undefined") return undefined
  return (navigator as Navigator & { connection?: NetworkInformation })
    .connection
}
