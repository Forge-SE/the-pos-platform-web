import { graphqlUrl } from "@/lib/graphql-url"

/**
 * The guest ordering API lives beside the staff API, at /guest/graphql. It has
 * its own tokens: a guest token never works on the staff API and the other way
 * round, so the two sessions are stored apart.
 */
export const guestGraphqlUrl =
  import.meta.env.VITE_GUEST_GRAPHQL_URL ??
  graphqlUrl.replace(/\/graphql\/?$/, "/guest/graphql")

const STORAGE_KEY = "ovaal.guest.session"
export const GUEST_SESSION_CHANGED_EVENT = "guest:session-changed"

export interface GuestAccount {
  id: string
  /** The verified sign-in phone; null for guests who started with just a name. */
  phone: string | null
  /** A phone the guest typed for order updates; never verified. */
  contactPhone: string | null
  phoneVerified: boolean
  displayName: string | null
  allergies: string[]
  dietaryPreferences: string[]
  allergyNotes: string | null
  /** MM-DD, only for a confirmed number. */
  birthday?: string | null
  profileTermsAcceptedAt: string | null
}

export interface GuestSession {
  accessToken: string
  refreshToken: string
  account: GuestAccount
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

export function readGuestSession(): GuestSession | null {
  const raw = storage()?.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<GuestSession>
    if (!parsed.accessToken || !parsed.refreshToken || !parsed.account)
      return null
    // Sessions saved before name-only guests had no contact phone fields.
    const account: Partial<GuestAccount> = parsed.account
    return {
      ...(parsed as GuestSession),
      account: {
        ...(account as GuestAccount),
        contactPhone: account.contactPhone ?? null,
        phoneVerified: account.phoneVerified ?? Boolean(account.phone),
      },
    }
  } catch {
    return null
  }
}

export function writeGuestSession(session: GuestSession | null): void {
  const store = storage()
  if (session) store?.setItem(STORAGE_KEY, JSON.stringify(session))
  else store?.removeItem(STORAGE_KEY)
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event(GUEST_SESSION_CHANGED_EVENT))
}

export function updateStoredAccount(account: GuestAccount): void {
  const session = readGuestSession()
  if (session) writeGuestSession({ ...session, account })
}

const ACCOUNT_FIELDS = `id phone contactPhone phoneVerified displayName allergies dietaryPreferences allergyNotes birthday profileTermsAcceptedAt`
export const GUEST_SESSION_FIELDS = `accessToken refreshToken newAccount account { ${ACCOUNT_FIELDS} }`
export const GUEST_ACCOUNT_FIELDS = ACCOUNT_FIELDS

let refreshing: Promise<string | null> | null = null

/**
 * Swaps the refresh token for a new pair. Refresh tokens rotate, so two tabs
 * refreshing at once would sign each other out; one refresh runs at a time.
 * A rejected refresh signs the guest out; a network failure keeps the session.
 */
export function refreshGuestSession(): Promise<string | null> {
  if (refreshing) return refreshing
  const session = readGuestSession()
  if (!session) return Promise.resolve(null)
  refreshing = (async () => {
    try {
      const response = await fetch(guestGraphqlUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          query: `mutation RefreshGuestSession($refreshToken: String!) { refreshGuestSession(refreshToken: $refreshToken) { ${GUEST_SESSION_FIELDS} } }`,
          variables: { refreshToken: session.refreshToken },
        }),
      })
      const result = (await response.json()) as {
        data?: { refreshGuestSession?: GuestSession | null } | null
        errors?: unknown[]
      }
      const next = result.data?.refreshGuestSession
      if (!next) {
        writeGuestSession(null)
        return null
      }
      writeGuestSession({
        accessToken: next.accessToken,
        refreshToken: next.refreshToken,
        account: next.account,
      })
      return next.accessToken
    } catch {
      return null
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}
