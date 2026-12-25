import { setAuthSession } from "@/lib/auth-token"
import type { AuthSessionTokens } from "@/lib/auth-token"

/**
 * Starts over in the other branch. A full page load, not a navigation, so the
 * bag, the live connection and everything else held for this branch is gone.
 */
export function openBranch(session: AuthSessionTokens) {
  setAuthSession(session)
  window.location.assign("/overview")
}
