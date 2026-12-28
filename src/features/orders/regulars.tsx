import { createContext, useContext, useEffect, useMemo } from "react"
import type { ReactNode } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { usePlanAccess } from "@/lib/plan-access"

interface Regular {
  orderId: string
  visits: number
  regular: boolean
  favourite: string | null
}

export const ACTIVE_ORDER_GUESTS: TypedDocumentNode<{
  activeOrderGuests: Regular[]
}> = gql`
  query ActiveOrderGuests {
    activeOrderGuests {
      orderId
      visits
      regular
      favourite
    }
  }
`

const Regulars = createContext<ReadonlyMap<string, Regular>>(new Map())

/**
 * Who has been here before, for the order cards inside. Asked for apart from
 * the orders, so the queue still loads when this doesn't.
 */
export function RegularsProvider({
  orders,
  children,
}: {
  orders: ReadonlyArray<{ id: string }> | undefined
  children: ReactNode
}) {
  const { has } = usePlanAccess()
  const skip = !has("CUSTOMERS") || !orders?.length
  const { data, refetch } = useQuery(ACTIVE_ORDER_GUESTS, {
    skip,
    fetchPolicy: "cache-and-network",
  })
  const known = orders
    ?.map(({ id }) => id)
    .sort()
    .join()
  useEffect(() => {
    if (!skip) refetch().catch(() => undefined)
  }, [known, refetch, skip])
  const byOrder = useMemo(
    () =>
      new Map(
        (data?.activeOrderGuests ?? []).map((guest) => [guest.orderId, guest])
      ),
    [data]
  )
  return <Regulars.Provider value={byOrder}>{children}</Regulars.Provider>
}

/** "Regular, 12 visits, likes Club" */
export function RegularNote({
  orderId,
  className = "",
}: {
  orderId: string
  className?: string
}) {
  const { t } = useLanguage()
  const guest = useContext(Regulars).get(orderId)
  if (!guest) return null
  return (
    <p className={`text-xs font-medium text-foreground ${className}`}>
      {[
        guest.regular ? t("Regular") : null,
        `${guest.visits} ${t("visits")}`,
        guest.favourite ? `${t("likes")} ${guest.favourite}` : null,
      ]
        .filter(Boolean)
        .join(", ")}
    </p>
  )
}
