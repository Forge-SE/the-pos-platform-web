import { useEffect, useRef } from "react"
import type { Client } from "graphql-ws"

import {
  guestGraphqlUrl,
  readGuestSession,
  refreshGuestSession,
} from "@/features/guest/guest-session"

/** Several changes land together when a payment covers more than one order. */
const SETTLE_MS = 120

export function guestLiveUrl(origin = window.location.origin) {
  const url = new URL(guestGraphqlUrl, origin)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  return url.toString()
}

/** True when the token has under half a minute left. Unreadable ones are left to the API. */
export function expiresSoon(token: string, now = Date.now()) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
    const { exp } = JSON.parse(atob(part)) as { exp?: number }
    return typeof exp === "number" && exp * 1000 - now < 30_000
  } catch {
    return false
  }
}

async function authorization() {
  const token = readGuestSession()?.accessToken
  if (!token) return undefined
  const fresh = expiresSoon(token) ? await refreshGuestSession() : token
  return fresh ? `Bearer ${fresh}` : undefined
}

let shared: Promise<Client> | undefined

/** One connection for the page, opened when first needed and closed when idle. */
function liveClient() {
  shared ??= import("graphql-ws").then(({ createClient }) =>
    createClient({
      url: guestLiveUrl(),
      lazyCloseTimeout: 3_000,
      retryAttempts: Infinity,
      shouldRetry: () => true,
      connectionParams: async () => ({ authorization: await authorization() }),
    })
  )
  return shared
}

/**
 * Calls `onChange` the moment anyone at the table orders, starts paying or
 * pays. Also after a dropped connection and when the phone is unlocked, as
 * updates sent meanwhile are lost. If live updates can't connect, the callers'
 * slower polling still keeps the bill right.
 */
export function useTableLive({
  slug,
  token,
  active,
  onChange,
}: {
  slug: string
  token: string | null | undefined
  active: boolean
  onChange: () => void
}) {
  const latest = useRef(onChange)
  useEffect(() => {
    latest.current = onChange
  })

  useEffect(() => {
    if (!active || !token) return
    let stopped = false
    let stop: (() => void)[] = []
    let timer: ReturnType<typeof setTimeout> | undefined
    const changed = () => {
      clearTimeout(timer)
      timer = setTimeout(() => latest.current(), SETTLE_MS)
    }
    const visible = () => {
      if (document.visibilityState === "visible") changed()
    }
    document.addEventListener("visibilitychange", visible)
    void liveClient()
      .then((client) => {
        if (stopped) return
        stop = [
          client.on("connected", changed),
          client.subscribe(
            {
              query:
                "subscription TableBillChanged($slug: String!, $token: String!) { tableBillChanged(slug: $slug, token: $token) }",
              variables: { slug, token },
            },
            { next: changed, error: () => undefined, complete: () => undefined }
          ),
        ]
      })
      .catch(() => undefined)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", visible)
      for (const end of stop) end()
    }
  }, [active, slug, token])
}
