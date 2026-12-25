import type { CaptureResult, PostHog } from "posthog-js"

import type { ClientEventName, ClientEvents } from "@/lib/analytics/events"
import {
  AUTH_TOKEN_CHANGED_EVENT,
  getAccessTokenProfile,
} from "@/lib/auth-token"
import { OPS_TOKEN_CHANGED_EVENT, getOpsToken } from "@/lib/ops-token"
import { deviceId } from "@/features/offline/queue"
import {
  currentConnection,
  mayRecord,
  replayOptions,
} from "@/lib/analytics/replay"

export type { ClientEventName, ClientEvents } from "@/lib/analytics/events"

export const RESTAURANT_GROUP = "restaurant"

/** Events sent before PostHog has loaded wait here, up to this many. */
const MAX_WAITING_EVENTS = 50

/** Errors thrown before PostHog has loaded wait here, up to this many. */
const MAX_WAITING_ERRORS = 20

let posthog: PostHog | null = null
let started = false
const flagListeners = new Set<() => void>()
const waiting: Array<[string, Record<string, unknown>]> = []
const waitingErrors: Array<[unknown, Record<string, unknown>]> = []

function holdUncaughtError(event: ErrorEvent) {
  captureError(event.error ?? event.message, { captured_before_load: true })
}

function holdUnhandledRejection(event: PromiseRejectionEvent) {
  captureError(event.reason, { captured_before_load: true })
}

/**
 * PostHog for the browser. Without VITE_POSTHOG_KEY (local development,
 * tests, previews) every function here does nothing.
 *
 * The SDK is about 130 kB gzipped, so it is downloaded once the page has
 * loaded and the browser is idle, never on the first screen's critical path.
 * Events tracked before then are held and sent once it arrives.
 *
 * Requests go to `/ingest` on our own origin, which the dev server, Vercel
 * and server.mjs forward to PostHog, so ad blockers do not drop them.
 */
export function initAnalytics(): void {
  if (started || !import.meta.env.VITE_POSTHOG_KEY) return
  if (typeof window === "undefined") return
  started = true

  window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, syncIdentity)
  window.addEventListener(OPS_TOKEN_CHANGED_EVENT, syncIdentity)
  window.addEventListener("appinstalled", () => track("pwa_installed", {}))
  // The SDK loads late, so errors from startup are held until it arrives.
  // After that, its own exception autocapture takes over.
  window.addEventListener("error", holdUncaughtError)
  window.addEventListener("unhandledrejection", holdUnhandledRejection)

  const load = () => void loadAnalytics()
  const whenIdle = () =>
    "requestIdleCallback" in window
      ? window.requestIdleCallback(load, { timeout: 10_000 })
      : setTimeout(load, 3_000)
  if (document.readyState === "complete") whenIdle()
  else window.addEventListener("load", whenIdle, { once: true })
}

/** Downloads and starts the SDK. Exported for tests; use initAnalytics. */
export async function loadAnalytics(): Promise<void> {
  const key = import.meta.env.VITE_POSTHOG_KEY
  if (posthog || !key) return
  try {
    const { default: sdk } = await import("posthog-js")
    sdk.init(key, {
      api_host: import.meta.env.VITE_POSTHOG_HOST ?? "/ingest",
      ui_host: import.meta.env.VITE_POSTHOG_UI_HOST ?? "https://us.posthog.com",
      defaults: "2026-05-30",
      // Sign-in is per tab (sessionStorage), and one device can run the till in
      // one tab and the kitchen screen in another. Keeping PostHog per tab too
      // stops one tab's staff member from taking over the other tab's events.
      persistence: "sessionStorage",
      person_profiles: "identified_only",
      capture_pageview: "history_change",
      capture_pageleave: true,
      // Clicks are counted by element, but their text and attributes can hold
      // customer names and numbers, so both are masked.
      autocapture: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
      // Replay starts only once this tab is known to be allowed to record
      // (see updateReplay), then sampling picks which sessions are kept.
      disable_session_recording: true,
      session_recording: replayOptions,
      capture_exceptions: {
        capture_unhandled_errors: true,
        capture_unhandled_rejections: true,
        // console.error is used for handled, expected problems.
        capture_console_errors: false,
      },
      disable_surveys: true,
      before_send: [
        stripQueryStrings,
        dropExpectedNetworkErrors,
        recordFromFirstError,
      ],
    })
    posthog = sdk
    // Flags load after init and reload when the restaurant group is set.
    sdk.onFeatureFlags(() => {
      for (const listener of flagListeners) listener()
    })
    // Local and preview traffic share the project, so every event says where
    // it came from. Set VITE_APP_ENV (e.g. "staging") to override the mode.
    sdk.register({
      environment: import.meta.env.VITE_APP_ENV ?? import.meta.env.MODE,
    })
    registerDevice()
    syncIdentity()
    // Stop recording if the till drops to a slow or data-saver connection.
    const connection = currentConnection() as EventTarget | undefined
    connection?.addEventListener("change", updateReplay)
    window.removeEventListener("error", holdUncaughtError)
    window.removeEventListener("unhandledrejection", holdUnhandledRejection)
    for (const [event, properties] of waiting.splice(0)) {
      sdk.capture(event, properties)
    }
    for (const [error, properties] of waitingErrors.splice(0)) {
      sdk.captureException(error, properties)
    }
  } catch (error) {
    // Offline before the SDK was cached, or blocked: the till carries on.
    console.warn("[posthog] could not load analytics", error)
  }
}

/**
 * Kill switches: PostHog flags that turn a feature off for some or all
 * restaurants without a deploy. Create each one in PostHog as a flag matched
 * on the "restaurant" group. A switch that is on means the feature is OFF.
 *
 * They fail open: until PostHog has loaded, without a project key, or for a
 * flag that does not exist, every switch is off and the feature works. The
 * last known values are kept for the tab, so they still apply offline.
 */
export const KILL_SWITCHES = {
  /** Stops the till from queueing new cash orders while offline. */
  offlineOrders: "offline-orders-disabled",
  /** Keeps queued offline orders on the device instead of syncing them. */
  offlineSync: "offline-sync-paused",
  /** Stops the till offering AT mobile money. The API refuses it too. */
  atMomo: "at-momo-disabled",
} as const

export type KillSwitch = (typeof KILL_SWITCHES)[keyof typeof KILL_SWITCHES]

export function isKillSwitchOn(flag: KillSwitch): boolean {
  try {
    return posthog?.isFeatureEnabled(flag) === true
  } catch {
    return false
  }
}

/** Calls the listener whenever flag values change. Returns an unsubscribe. */
export function onFlagsChange(listener: () => void): () => void {
  flagListeners.add(listener)
  return () => {
    flagListeners.delete(listener)
  }
}

/** Sends a product event. Never throws: analytics must not break the till. */
export function track<TEvent extends ClientEventName>(
  event: TEvent,
  properties: ClientEvents[TEvent]
): void {
  try {
    if (posthog) posthog.capture(event, properties)
    else if (started && waiting.length < MAX_WAITING_EVENTS)
      waiting.push([event, properties])
  } catch (error) {
    console.error(`[posthog] could not capture ${event}`, error)
  }
}

/**
 * Reports an error that was caught, such as one shown on the route error
 * page, to PostHog error tracking. Never throws.
 */
export function captureError(
  error: unknown,
  properties: Record<string, unknown> = {}
): void {
  try {
    if (posthog) posthog.captureException(error, properties)
    else if (started && waitingErrors.length < MAX_WAITING_ERRORS)
      waitingErrors.push([error, properties])
  } catch (failure) {
    console.error("[posthog] could not capture error", failure)
  }
}

/**
 * Keeps PostHog's person and restaurant in step with whoever is signed in to
 * this tab. Staff are people (by user id, never by name or phone), their
 * restaurant is the group, and signing out starts a fresh anonymous session
 * so the next person on a shared till is not mixed up with the last.
 */
export function syncIdentity(): void {
  if (!posthog) return
  try {
    const profile = getAccessTokenProfile()
    if (profile) {
      if (posthog.get_distinct_id() !== profile.sub) {
        posthog.identify(profile.sub, { role: profile.role })
      } else {
        posthog.setPersonProperties({ role: profile.role })
      }
      posthog.group(RESTAURANT_GROUP, profile.restaurantId)
      posthog.register({ is_internal: false })
      updateReplay()
      return
    }

    if (posthog.get_property("$user_state") === "identified") {
      posthog.reset()
      registerDevice()
    }
    // Platform staff use the ops console without a restaurant session. Mark
    // their events so dashboards can leave them out.
    posthog.register({ is_internal: Boolean(getOpsToken()) })
    updateReplay()
  } catch (error) {
    console.error("[posthog] could not sync identity", error)
  }
}

function replayAllowed(): boolean {
  const profile = getAccessTokenProfile()
  return mayRecord({
    role: profile?.role ?? null,
    opsOnly: !profile && Boolean(getOpsToken()),
    pathname: window.location.pathname,
    connection: currentConnection(),
  })
}

/**
 * Starts or stops session replay to match who is signed in and the
 * connection. Starting respects the sample rate, so most sessions that may
 * be recorded still are not.
 */
export function updateReplay(): void {
  if (!posthog) return
  try {
    const allowed = replayAllowed()
    if (allowed && !posthog.sessionRecordingStarted()) {
      posthog.startSessionRecording()
    } else if (!allowed && posthog.sessionRecordingStarted()) {
      posthog.stopSessionRecording()
    }
  } catch (error) {
    console.error("[posthog] could not update session replay", error)
  }
}

/**
 * A session that hits an error is worth watching even if sampling skipped
 * it, so the first error starts recording for the rest of the session.
 */
export function recordFromFirstError(event: CaptureResult | null) {
  if (event?.event !== "$exception" || !posthog) return event
  try {
    if (!posthog.sessionRecordingStarted() && replayAllowed()) {
      posthog.startSessionRecording({ sampling: true })
    }
  } catch {
    // Never let replay control get in the way of reporting the error.
  }
  return event
}

function registerDevice() {
  try {
    posthog?.register({ device_id: deviceId() })
  } catch {
    // Storage can be unavailable in private modes; the device id is optional.
  }
}

const URL_PROPERTIES = ["$current_url", "$referrer", "$prev_pageview_pathname"]

/**
 * Search params can hold a customer phone number or name typed into a
 * search box, so URLs reach PostHog without them.
 */
export function stripQueryStrings(event: CaptureResult | null) {
  if (!event?.properties) return event
  for (const key of URL_PROPERTIES) {
    const value: unknown = event.properties[key]
    if (typeof value === "string") {
      event.properties[key] = value.split(/[?#]/)[0]
    }
  }
  return event
}

/**
 * A till that loses its connection rejects every request with a network
 * error. That is offline mode working as designed, not a bug, so those
 * exceptions are dropped. Failed chunk loads ("Failed to fetch dynamically
 * imported module") do not match and are still reported.
 */
const EXPECTED_NETWORK_ERRORS =
  /^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?)$/

export function dropExpectedNetworkErrors(event: CaptureResult | null) {
  if (event?.event !== "$exception") return event
  const list: unknown = event.properties.$exception_list
  const first = Array.isArray(list)
    ? (list[0] as { value?: unknown } | undefined)
    : undefined
  if (
    typeof first?.value === "string" &&
    EXPECTED_NETWORK_ERRORS.test(first.value)
  )
    return null
  return event
}
