import { useEffect, useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useApolloClient } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { errorCode } from "@/features/orders/kitchen-flow"

export const READY_ORDERS: TypedDocumentNode<
  { readyOrders: string[] },
  { token: string }
> = gql`
  query ReadyOrders($token: String!) {
    readyOrders(token: $token)
  }
`

const CHECK_EVERY_MS = 5_000
const GIVE_UP_AFTER_MS = 10_000
/** Without a connection, names must not stay up after they were collected. */
const FORGET_AFTER_MS = 60_000

/**
 * The names whose orders are ready, for a screen facing customers. The API
 * sends first names and ticket numbers only.
 */
export function ReadyScreenBoard({ token }: { token: string | undefined }) {
  const { t } = useLanguage()
  const client = useApolloClient()
  // Null until the first answer, and again when the connection is lost.
  const [names, setNames] = useState<string[] | null>(null)
  const [off, setOff] = useState(!token)

  useEffect(() => {
    if (!token) return
    let stopped = false
    let next: number | undefined
    let forget: number | undefined
    async function check(link: string) {
      try {
        const { data } = await client.query({
          query: READY_ORDERS,
          variables: { token: link },
          fetchPolicy: "no-cache",
          context: {
            fetchOptions: { signal: AbortSignal.timeout(GIVE_UP_AFTER_MS) },
          },
        })
        if (stopped || !data) return
        setOff(false)
        setNames(data.readyOrders)
        window.clearTimeout(forget)
        forget = window.setTimeout(() => setNames(null), FORGET_AFTER_MS)
      } catch (error) {
        if (!stopped && errorCode(error) === "NOT_FOUND") {
          setOff(true)
          setNames(null)
        }
      } finally {
        if (!stopped)
          next = window.setTimeout(() => void check(link), CHECK_EVERY_MS)
      }
    }
    void check(token)
    return () => {
      stopped = true
      window.clearTimeout(next)
      window.clearTimeout(forget)
    }
  }, [client, token])

  return (
    <main className="flex min-h-dvh flex-col bg-neutral-950 p-6 text-white sm:p-10">
      <h1 className="text-4xl font-bold sm:text-6xl">
        {t(off ? "This screen is switched off" : "Ready to collect")}
      </h1>
      {off ? (
        <p className="mt-4 text-xl text-neutral-300">
          {t("Ask a manager for a new link in Settings.")}
        </p>
      ) : names?.length ? null : (
        <p role="status" className="mt-4 text-2xl text-neutral-300">
          {t(names ? "Nothing is ready yet." : "Connecting…")}
        </p>
      )}
      <ul
        aria-live="polite"
        className="ph-mask mt-8 grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-4"
      >
        {names?.map((name, index) => (
          <li
            key={`${name}-${index}`}
            className="rounded-2xl bg-white px-6 py-5 text-5xl font-bold break-words text-neutral-950 sm:text-6xl"
          >
            {name}
          </li>
        ))}
      </ul>
    </main>
  )
}
