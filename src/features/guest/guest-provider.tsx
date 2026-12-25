import { ApolloProvider } from "@apollo/client/react"
import { useState } from "react"
import type { ReactNode } from "react"

import { createGuestApolloClient } from "@/features/guest/guest-client"
import { loadLocalFonts } from "@/features/guest/local-fonts"
import "@/features/guest/guest.css"

loadLocalFonts()

/** Guest pages talk to /guest/graphql with their own client and session. */
export function GuestProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createGuestApolloClient)
  return (
    <ApolloProvider client={client}>
      <div className="guest-app min-h-dvh bg-neutral-100 text-neutral-900">
        {children}
      </div>
    </ApolloProvider>
  )
}
