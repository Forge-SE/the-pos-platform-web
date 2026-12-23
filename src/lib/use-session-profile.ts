import { useEffect, useMemo, useRef, useSyncExternalStore } from "react"
import { gql } from "@apollo/client"
import { useQuery } from "@apollo/client/react"
import { useLocation } from "@tanstack/react-router"

import { toast } from "@/components/ui/toaster"
import { refreshAccessToken } from "@/lib/auth-session"
import {
  AUTH_TOKEN_CHANGED_EVENT,
  getAccessToken,
  getAccessTokenProfile,
} from "@/lib/auth-token"
import type { AccessTokenProfile, RestaurantRole } from "@/lib/auth-token"
import { POLL_INTERVAL } from "@/lib/polling"
import { accessSignature, rolesLabel } from "@/lib/roles"

function subscribe(onChange: () => void) {
  window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, onChange)
  return () => window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, onChange)
}

/** The signed-in person, redrawing when their session is renewed. */
export function useSessionProfile(): AccessTokenProfile | null {
  const token = useSyncExternalStore(subscribe, getAccessToken, () => null)
  // getAccessTokenProfile reads this same token.
  return useMemo(() => getAccessTokenProfile(), [token])
}

const SESSION_ACCESS = gql`
  query SessionAccess {
    me {
      role
      roles
      permissions
    }
  }
`

interface SessionAccess {
  me: { role: RestaurantRole; roles: RestaurantRole[]; permissions: string[] }
}

/**
 * The API applies a role change to someone's next action, but screens read the
 * roles from the session. When the two differ, renew the session so new
 * buttons and pages appear without signing out (OVA-151).
 */
export function useAccessSync() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const { data, refetch } = useQuery<SessionAccess>(SESSION_ACCESS, {
    // `me` has no id, so caching it would overwrite other queries' fields.
    fetchPolicy: "no-cache",
    pollInterval: POLL_INTERVAL.STATUS,
  })
  const firstPath = useRef(pathname)
  useEffect(() => {
    if (firstPath.current === pathname) return
    firstPath.current = pathname
    void refetch().catch(() => undefined)
  }, [pathname, refetch])

  const attempted = useRef<string | null>(null)
  useEffect(() => {
    if (!data) return
    const profile = getAccessTokenProfile()
    const current = accessSignature(data.me)
    if (!profile || accessSignature(profile) === current) {
      attempted.current = null
      return
    }
    // Once per change, so a session that cannot be renewed is not hammered.
    if (attempted.current === current) return
    attempted.current = current
    const before = rolesLabel(profile)
    void refreshAccessToken()
      .then(() => {
        const next = getAccessTokenProfile()
        if (next && rolesLabel(next) !== before)
          toast({
            title: "Your roles changed",
            description: `You now work as ${rolesLabel(next)}.`,
            status: "success",
          })
      })
      .catch(() => {
        attempted.current = null
      })
  }, [data])
}
