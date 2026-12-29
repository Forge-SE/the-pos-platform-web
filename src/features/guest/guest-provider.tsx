import { ApolloProvider } from "@apollo/client/react"
import { useState } from "react"
import type { ReactNode } from "react"

import {
  GuestLanguageProvider,
  useGuestLanguage,
} from "@/features/guest/guest-language"
import { createGuestApolloClient } from "@/features/guest/guest-client"
import "@/features/guest/guest.css"

function GuestPage({ children }: { children: ReactNode }) {
  const { language } = useGuestLanguage()
  return (
    <div
      lang={language}
      className="guest-app min-h-dvh bg-neutral-100 text-neutral-900"
    >
      {children}
    </div>
  )
}

/** Guest pages talk to /guest/graphql with their own client and session. */
export function GuestProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createGuestApolloClient)
  return (
    <ApolloProvider client={client}>
      <GuestLanguageProvider>
        <GuestPage>{children}</GuestPage>
      </GuestLanguageProvider>
    </ApolloProvider>
  )
}
