import {
  ApolloClient,
  ApolloLink,
  HttpLink,
  InMemoryCache,
  Observable,
} from "@apollo/client"

import {
  guestGraphqlUrl,
  readGuestSession,
  refreshGuestSession,
} from "@/features/guest/guest-session"

interface ResultWithErrors {
  errors?: readonly { extensions?: { code?: string } }[]
}

const isUnauthenticated = (result: ResultWithErrors) =>
  Boolean(
    result.errors?.some((error) => error.extensions?.code === "UNAUTHENTICATED")
  )

function withToken(operation: ApolloLink.Operation, token: string | undefined) {
  operation.setContext(
    ({ headers = {} }: { headers?: Record<string, string> }) => {
      const next = { ...headers }
      if (token) next.authorization = `Bearer ${token}`
      else delete next.authorization
      return { headers: next }
    }
  )
}

/**
 * Sends the guest's token, and on an expired token refreshes once and retries.
 * Anonymous guests send no token: browsing the menu needs no account.
 */
const guestAuthLink = new ApolloLink(
  (operation, forward) =>
    new Observable((observer) => {
      let subscription: { unsubscribe: () => void } | undefined
      let retried = false
      const run = (token: string | undefined) => {
        withToken(operation, token)
        subscription = forward(operation).subscribe({
          next: (result) => {
            if (!retried && token && isUnauthenticated(result)) {
              retried = true
              subscription?.unsubscribe()
              void refreshGuestSession().then((fresh) => {
                if (fresh) run(fresh)
                else {
                  observer.next(result)
                  observer.complete()
                }
              })
              return
            }
            observer.next(result)
          },
          error: (error: unknown) => observer.error(error),
          complete: () => observer.complete(),
        })
      }
      run(readGuestSession()?.accessToken)
      return () => subscription?.unsubscribe()
    })
)

export function createGuestApolloClient() {
  return new ApolloClient({
    link: ApolloLink.from([
      guestAuthLink,
      new HttpLink({ uri: guestGraphqlUrl }),
    ]),
    cache: new InMemoryCache({
      typePolicies: {
        GuestVenue: { keyFields: false },
        GuestMenu: { keyFields: false },
        GuestBill: { keyFields: false },
        GuestOrderBill: { keyFields: false },
        GuestRestaurant: { keyFields: ["slug"] },
      },
    }),
    defaultOptions: {
      watchQuery: { fetchPolicy: "cache-and-network" },
    },
  })
}
