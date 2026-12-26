import {
  ApolloClient,
  ApolloLink,
  HttpLink,
  InMemoryCache,
  Observable,
  from,
  gql,
  split,
} from "@apollo/client"
import type { ApolloCache } from "@apollo/client"
import { PersistedQueryLink } from "@apollo/client/link/persisted-queries"
import { GraphQLWsLink } from "@apollo/client/link/subscriptions"
import { getMainDefinition } from "@apollo/client/utilities"
import { createClient } from "graphql-ws"
import { map } from "rxjs"

import { apolloErrorLink } from "@/lib/apollo-error-link"
import { getValidAccessToken, refreshAccessToken } from "@/lib/auth-session"
import {
  AUTH_TOKEN_CHANGED_EVENT,
  getAccessTokenProfile,
} from "@/lib/auth-token"
import { graphqlUrl } from "@/lib/graphql-url"
import { shouldSkipPoll } from "@/lib/polling"
import {
  getValidOpsAccessToken,
  refreshOpsAccessToken,
} from "@/lib/ops-session"

interface GraphQlResultWithErrors {
  errors?: readonly { extensions?: { code?: string } }[]
}

function hasAuthenticationError(result: GraphQlResultWithErrors): boolean {
  return Boolean(
    result.errors?.some((error) => error.extensions?.code === "UNAUTHENTICATED")
  )
}

function getGraphqlWsUrl() {
  const configuredUrl = import.meta.env.VITE_GRAPHQL_WS_URL
  if (configuredUrl) return configuredUrl

  const url = new URL(graphqlUrl, window.location.origin)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  return url.toString()
}

const authLink = new ApolloLink((operation, forward) => {
  return new Observable((observer) => {
    let subscription: { unsubscribe: () => void } | undefined
    const tokenPromise =
      operation.getContext().authScope === "ops"
        ? getValidOpsAccessToken()
        : getValidAccessToken()
    void tokenPromise
      .then((accessToken) => {
        operation.setContext(
          ({ headers = {} }: { headers?: Record<string, string> }) => ({
            headers: accessToken
              ? { ...headers, authorization: `Bearer ${accessToken}` }
              : headers,
          })
        )
        subscription = forward(operation).subscribe(observer)
      })
      .catch((error: unknown) => observer.error(error))

    return () => subscription?.unsubscribe()
  })
})

const authRetryLink = new ApolloLink((operation, forward) => {
  return new Observable((observer) => {
    let subscription: { unsubscribe: () => void } | undefined
    let retried = false

    const run = () => {
      subscription = forward(operation).subscribe({
        next: (result) => {
          if (!retried && hasAuthenticationError(result)) {
            retried = true
            subscription?.unsubscribe()
            const refreshPromise =
              operation.getContext().authScope === "ops"
                ? refreshOpsAccessToken()
                : refreshAccessToken()
            void refreshPromise
              .then((accessToken) => {
                if (!accessToken) {
                  observer.next(result)
                  observer.complete()
                  return
                }
                operation.setContext(
                  ({ headers = {} }: { headers?: Record<string, string> }) => ({
                    headers: {
                      ...headers,
                      authorization: `Bearer ${accessToken}`,
                    },
                  })
                )
                run()
              })
              .catch((error: unknown) => observer.error(error))
            return
          }
          observer.next(result)
        },
        error: (error: unknown) => observer.error(error),
        complete: () => observer.complete(),
      })
    }

    run()
    return () => subscription?.unsubscribe()
  })
})

/**
 * Screens kept current by subscriptions. Events sent while the socket was down
 * are lost, so these refetch once when a dropped socket reconnects instead of
 * polling all day.
 */
const LIVE_QUERIES = [
  "CashierLiveOrders",
  "KitchenActiveOrders",
  "OrderKitchenQueue",
  "OverviewOperations",
  "StationAlarmOrders",
  "RestaurantNotifications",
]

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("")
}

/**
 * Automatic persisted queries: after the first request, the browser sends a
 * 64-character hash instead of the full query text, which matters on slow
 * uplinks. Apollo Server supports this by default. Web Crypto exists only on
 * HTTPS and localhost, so anywhere else requests carry the full query as before.
 */
function persistedQueriesLink(): ApolloLink[] {
  if (typeof window === "undefined" || !window.isSecureContext) return []
  return [new PersistedQueryLink({ sha256 })]
}

const ORDER_VERSION = gql`
  fragment CachedOrderVersion on Order {
    version
  }
`

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/**
 * Keep the newest copy of each order. Orders reach the cache from queries,
 * mutation results and subscription events in any order; without this, an
 * old refetch landing after a newer event moves a ticket back a step.
 *
 * Normalized entities are merged field by field inside the cache, where a
 * type policy cannot see the version, so the check runs on each result before
 * it is written: an older copy has its plain fields replaced by the cached
 * newer values. Fields the cache does not hold yet are kept from the result.
 */
export function keepNewestOrders(value: unknown, cache: ApolloCache): unknown {
  if (Array.isArray(value))
    return value.map((item) => keepNewestOrders(item, cache))
  if (!isRecord(value)) return value
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    result[key] = keepNewestOrders(item, cache)
  }
  if (
    result.__typename !== "Order" ||
    typeof result.id !== "string" ||
    typeof result.version !== "number"
  ) {
    return result
  }
  const id = cache.identify({ __typename: "Order", id: result.id })
  const cached = cache.readFragment<{ version?: number }>({
    id,
    fragment: ORDER_VERSION,
  })
  if (typeof cached?.version !== "number" || cached.version <= result.version) {
    return result
  }
  const plainFields = Object.keys(result).filter(
    (key) => key !== "__typename" && !isRecord(result[key])
  )
  const newer = cache.readFragment<Record<string, unknown>>({
    id,
    fragment: gql(
      `fragment CachedOrderFields on Order { ${plainFields.join(" ")} }`
    ),
    returnPartialData: true,
  })
  for (const key of plainFields) {
    const cachedValue = newer?.[key]
    if (cachedValue !== undefined && !isRecord(cachedValue)) {
      result[key] = cachedValue
    }
  }
  return result
}

function newestOrdersLink(cache: ApolloCache): ApolloLink {
  return new ApolloLink((operation, forward) =>
    forward(operation).pipe(
      map((result) =>
        result.data
          ? {
              ...result,
              data: keepNewestOrders(result.data, cache) as typeof result.data,
            }
          : result
      )
    )
  )
}

export function createCache() {
  return new InMemoryCache()
}

/** The restaurant user a cache belongs to, or null when signed out. */
function cacheOwner(): string | null {
  const profile = getAccessTokenProfile()
  return profile ? `${profile.restaurantId}:${profile.sub}` : null
}

export function createApolloClient() {
  const httpLink = from([
    authLink,
    authRetryLink,
    ...persistedQueriesLink(),
    new HttpLink({ uri: graphqlUrl }),
  ])
  const transportLink = import.meta.env.SSR
    ? httpLink
    : split(
        ({ query }) => {
          const definition = getMainDefinition(query)
          return (
            definition.kind === "OperationDefinition" &&
            definition.operation === "subscription"
          )
        },
        new GraphQLWsLink(
          createClient({
            url: getGraphqlWsUrl(),
            lazy: true,
            retryAttempts: 10,
            on: {
              connected: (_socket, _payload, wasRetry) => {
                if (wasRetry)
                  void client.refetchQueries({ include: LIVE_QUERIES })
              },
            },
            connectionParams: async () => {
              const accessToken = await getValidAccessToken()
              return accessToken
                ? { Authorization: `Bearer ${accessToken}` }
                : {}
            },
          })
        ),
        httpLink
      )

  const cache = createCache()
  const client: ApolloClient = new ApolloClient({
    ssrMode: import.meta.env.SSR,
    link: from([apolloErrorLink, newestOrdersLink(cache), transportLink]),
    cache,
    defaultOptions: {
      watchQuery: {
        // Local first: draw from the cache at once and revalidate in the
        // background. Money and stock screens opt out with "network-only".
        fetchPolicy: "cache-and-network",
        nextFetchPolicy(current, { reason, initialFetchPolicy }) {
          if (reason === "variables-changed") return initialFetchPolicy
          // After the first answer, let polls, subscriptions and mutations
          // keep the screen fresh instead of refetching on every re-render.
          return initialFetchPolicy === "cache-and-network"
            ? "cache-first"
            : current
        },
        // Hidden tabs and offline devices skip their polls; the next visible
        // poll catches up.
        skipPollAttempt: shouldSkipPoll,
      },
    },
  })

  // A till is shared: when another person signs in, or the current one signs
  // out, drop everything the previous person's session cached.
  if (typeof window !== "undefined" && !import.meta.env.SSR) {
    let owner = cacheOwner()
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, () => {
      const next = cacheOwner()
      if (next === owner) return
      owner = next
      void client.clearStore()
    })
  }
  return client
}
