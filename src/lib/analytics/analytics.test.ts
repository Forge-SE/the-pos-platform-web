// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest"
import type { CaptureResult } from "posthog-js"

const posthog = vi.hoisted(() => {
  const state: {
    distinctId: string
    userState: string
    recording: boolean
    flags: Record<string, boolean>
    flagListener: (() => void) | null
  } = {
    distinctId: "anon",
    userState: "anonymous",
    recording: false,
    flags: {},
    flagListener: null,
  }
  return {
    state,
    isFeatureEnabled: vi.fn((flag: string) => state.flags[flag]),
    onFeatureFlags: vi.fn((listener: () => void) => {
      state.flagListener = listener
      return () => {}
    }),
    init: vi.fn(),
    capture: vi.fn(),
    captureException: vi.fn(),
    sessionRecordingStarted: vi.fn(() => state.recording),
    startSessionRecording: vi.fn(() => {
      state.recording = true
    }),
    stopSessionRecording: vi.fn(() => {
      state.recording = false
    }),
    identify: vi.fn((id: string) => {
      state.distinctId = id
      state.userState = "identified"
    }),
    setPersonProperties: vi.fn(),
    group: vi.fn(),
    register: vi.fn(),
    reset: vi.fn(() => {
      state.distinctId = "anon-2"
      state.userState = "anonymous"
    }),
    get_distinct_id: vi.fn(() => state.distinctId),
    get_property: vi.fn((key: string) =>
      key === "$user_state" ? state.userState : undefined
    ),
  }
})

vi.mock("posthog-js", () => ({ default: posthog }))

function token(payload: Record<string, unknown>) {
  const body = window
    .btoa(JSON.stringify(payload))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
  return `header.${body}.signature`
}

function signIn(sub: string, restaurantId: string, role = "CASHIER") {
  window.sessionStorage.setItem(
    "pos.access-token",
    token({ sub, restaurantId, name: "Ama", role })
  )
  window.sessionStorage.setItem("pos.refresh-token", "refresh")
}

async function loadAnalytics() {
  vi.resetModules()
  vi.stubEnv("VITE_POSTHOG_KEY", "phc_test")
  const analytics = await import("@/lib/analytics")
  analytics.initAnalytics()
  await analytics.loadAnalytics()
  return analytics
}

describe("analytics", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    window.sessionStorage.clear()
    window.localStorage.clear()
    posthog.state.distinctId = "anon"
    posthog.state.userState = "anonymous"
    posthog.state.recording = false
    posthog.state.flags = {}
    posthog.state.flagListener = null
  })

  it("does nothing without a project key", async () => {
    vi.resetModules()
    vi.stubEnv("VITE_POSTHOG_KEY", "")
    const analytics = await import("@/lib/analytics")
    analytics.initAnalytics()
    analytics.track("pwa_installed", {})
    expect(posthog.init).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it("holds events tracked before the SDK loads and sends them after", async () => {
    vi.resetModules()
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test")
    const analytics = await import("@/lib/analytics")
    analytics.initAnalytics()
    analytics.track("app_went_offline", { queued_orders: 2 })
    expect(posthog.capture).not.toHaveBeenCalled()

    await analytics.loadAnalytics()

    expect(posthog.capture).toHaveBeenCalledWith("app_went_offline", {
      queued_orders: 2,
    })
  })

  it("identifies the signed-in staff member by id, with their restaurant as the group", async () => {
    signIn("user-1", "rest-1", "MANAGER")
    await loadAnalytics()

    expect(posthog.identify).toHaveBeenCalledWith("user-1", { role: "MANAGER" })
    expect(posthog.group).toHaveBeenCalledWith("restaurant", "rest-1")
    // The staff name in the token is never sent.
    expect(JSON.stringify(posthog.identify.mock.calls)).not.toContain("Ama")
  })

  it("starts a fresh anonymous session when staff sign out of a shared till", async () => {
    signIn("user-1", "rest-1")
    const { syncIdentity } = await loadAnalytics()

    window.sessionStorage.clear()
    syncIdentity()

    expect(posthog.reset).toHaveBeenCalledOnce()
    expect(posthog.register).toHaveBeenCalledWith(
      expect.objectContaining({ device_id: expect.any(String) })
    )
  })

  it("re-identifies when another staff member signs in", async () => {
    signIn("user-1", "rest-1")
    const { syncIdentity } = await loadAnalytics()

    signIn("user-2", "rest-1")
    syncIdentity()

    expect(posthog.identify).toHaveBeenLastCalledWith("user-2", {
      role: "CASHIER",
    })
  })

  it("holds errors thrown before the SDK loads and reports them after", async () => {
    vi.resetModules()
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test")
    const analytics = await import("@/lib/analytics")
    analytics.initAnalytics()
    const crash = new Error("startup crash")
    window.dispatchEvent(new ErrorEvent("error", { error: crash }))
    analytics.captureError(new Error("route failed"), { boundary: "route" })

    await analytics.loadAnalytics()

    expect(posthog.captureException).toHaveBeenCalledWith(crash, {
      captured_before_load: true,
    })
    expect(posthog.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "route failed" }),
      { boundary: "route" }
    )
  })

  it("turns on exception autocapture once loaded", async () => {
    await loadAnalytics()
    const config = posthog.init.mock.calls[0][1] as {
      capture_exceptions: Record<string, boolean>
    }
    expect(config.capture_exceptions).toMatchObject({
      capture_unhandled_errors: true,
      capture_unhandled_rejections: true,
    })
  })

  it("drops offline network errors but keeps real ones", async () => {
    const { dropExpectedNetworkErrors } = await loadAnalytics()
    const exception = (value: string) =>
      ({
        event: "$exception",
        properties: { $exception_list: [{ type: "TypeError", value }] },
      }) as unknown as CaptureResult

    expect(dropExpectedNetworkErrors(exception("Failed to fetch"))).toBeNull()
    expect(dropExpectedNetworkErrors(exception("Load failed"))).toBeNull()
    expect(
      dropExpectedNetworkErrors(
        exception(
          "Failed to fetch dynamically imported module: /assets/Orders.js"
        )
      )
    ).not.toBeNull()
    expect(
      dropExpectedNetworkErrors(
        exception("Cannot read properties of undefined")
      )
    ).not.toBeNull()
  })

  it("starts replay for till staff, respecting the sample rate", async () => {
    signIn("user-1", "rest-1", "CASHIER")
    await loadAnalytics()
    // No override: PostHog's sampling still decides.
    expect(posthog.startSessionRecording).toHaveBeenCalledWith()
  })

  it("stops replay when a kitchen screen signs in on the tab", async () => {
    signIn("user-1", "rest-1", "CASHIER")
    const { syncIdentity } = await loadAnalytics()

    signIn("user-2", "rest-1", "KITCHEN")
    syncIdentity()

    expect(posthog.stopSessionRecording).toHaveBeenCalledOnce()
  })

  it("starts recording at the first error even if sampling skipped the session", async () => {
    signIn("user-1", "rest-1", "KITCHEN")
    const { recordFromFirstError, syncIdentity } = await loadAnalytics()
    const exception = {
      event: "$exception",
      properties: {},
    } as unknown as CaptureResult

    // A kitchen screen is never recorded, even on error.
    recordFromFirstError(exception)
    expect(posthog.startSessionRecording).not.toHaveBeenCalled()

    signIn("user-2", "rest-1", "CASHIER")
    posthog.state.recording = false
    posthog.startSessionRecording.mockImplementation(() => {})
    syncIdentity()
    recordFromFirstError(exception)
    expect(posthog.startSessionRecording).toHaveBeenLastCalledWith({
      sampling: true,
    })
  })

  it("removes search params and fragments from URLs", async () => {
    const { stripQueryStrings } = await loadAnalytics()
    const event = {
      event: "$pageview",
      properties: {
        $current_url: "https://pos.example.com/customers?q=0241234567#top",
        $referrer: "https://pos.example.com/orders?phone=0241234567",
      },
    } as unknown as CaptureResult

    const result = stripQueryStrings(event)

    expect(result?.properties.$current_url).toBe(
      "https://pos.example.com/customers"
    )
    expect(result?.properties.$referrer).toBe("https://pos.example.com/orders")
  })

  it("keeps every kill switch off until PostHog has loaded", async () => {
    vi.resetModules()
    vi.stubEnv("VITE_POSTHOG_KEY", "phc_test")
    posthog.state.flags = { "offline-orders-disabled": true }
    const analytics = await import("@/lib/analytics")
    analytics.initAnalytics()

    expect(
      analytics.isKillSwitchOn(analytics.KILL_SWITCHES.offlineOrders)
    ).toBe(false)
  })

  it("reads kill switches from PostHog and reports changes", async () => {
    const analytics = await loadAnalytics()
    const listener = vi.fn()
    const unsubscribe = analytics.onFlagsChange(listener)
    const { offlineOrders, offlineSync } = analytics.KILL_SWITCHES

    expect(analytics.isKillSwitchOn(offlineOrders)).toBe(false)

    posthog.state.flags = { [offlineOrders]: true }
    posthog.state.flagListener?.()

    expect(listener).toHaveBeenCalledOnce()
    expect(analytics.isKillSwitchOn(offlineOrders)).toBe(true)
    expect(analytics.isKillSwitchOn(offlineSync)).toBe(false)

    unsubscribe()
    posthog.state.flagListener?.()
    expect(listener).toHaveBeenCalledOnce()
  })

  it("treats a failing flag lookup as off", async () => {
    const analytics = await loadAnalytics()
    posthog.isFeatureEnabled.mockImplementationOnce(() => {
      throw new Error("storage unavailable")
    })
    expect(analytics.isKillSwitchOn(analytics.KILL_SWITCHES.offlineSync)).toBe(
      false
    )
  })
})
