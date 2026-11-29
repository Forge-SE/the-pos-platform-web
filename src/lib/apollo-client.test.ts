// @vitest-environment jsdom

import { gql } from "@apollo/client"
import { beforeEach, describe, expect, it } from "vitest"

import {
  createApolloClient,
  createCache,
  keepNewestOrders,
} from "@/lib/apollo-client"
import { clearAuthSession, setAuthSession } from "@/lib/auth-token"

const TICKET = gql`
  query Ticket {
    order {
      id
      version
      status
    }
  }
`

const TICKET_WITH_NAME = gql`
  query TicketWithName {
    order {
      id
      version
      status
      customerName
    }
  }
`

function order(version: number, status: string) {
  return { __typename: "Order", id: "o1", version, status }
}

describe("keepNewestOrders", () => {
  // What the link does to every result before Apollo writes it.
  function write(
    cache: ReturnType<typeof createCache>,
    query: typeof TICKET,
    data: unknown
  ) {
    cache.writeQuery({
      query,
      data: keepNewestOrders(data, cache) as never,
    })
  }

  it("keeps the newer version when an older copy arrives later", () => {
    const cache = createCache()
    write(cache, TICKET, { order: order(3, "READY") })
    write(cache, TICKET, { order: order(2, "PREPARING") })
    expect(cache.readQuery({ query: TICKET })).toMatchObject({
      order: { version: 3, status: "READY" },
    })
  })

  it("takes a newer version", () => {
    const cache = createCache()
    write(cache, TICKET, { order: order(1, "PENDING") })
    write(cache, TICKET, { order: order(2, "PREPARING") })
    expect(cache.readQuery({ query: TICKET })).toMatchObject({
      order: { version: 2, status: "PREPARING" },
    })
  })

  it("keeps fields only the older copy carries", () => {
    const cache = createCache()
    write(cache, TICKET, { order: order(3, "READY") })
    write(cache, TICKET_WITH_NAME, {
      order: { ...order(2, "PREPARING"), customerName: "Kofi" },
    })
    expect(cache.readQuery({ query: TICKET_WITH_NAME })).toMatchObject({
      order: { version: 3, status: "READY", customerName: "Kofi" },
    })
  })

  it("fixes orders nested in lists", () => {
    const cache = createCache()
    write(cache, TICKET, { order: order(3, "READY") })
    expect(
      keepNewestOrders({ activeOrders: [order(2, "PREPARING")] }, cache)
    ).toEqual({ activeOrders: [order(3, "READY")] })
  })
})

function signInAs(sub: string) {
  const payload = window.btoa(
    JSON.stringify({ sub, restaurantId: "r1", name: sub, role: "CASHIER" })
  )
  setAuthSession({ accessToken: `h.${payload}.s`, refreshToken: "r" })
}

describe("cache owner", () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.localStorage.clear()
  })

  async function cachedAfter(change: () => void) {
    const client = createApolloClient()
    client.writeQuery({ query: TICKET, data: { order: order(1, "PENDING") } })
    change()
    await Promise.resolve()
    return client.readQuery({ query: TICKET })
  }

  it("keeps the cache when the same user's token is refreshed", async () => {
    signInAs("ama")
    expect(await cachedAfter(() => signInAs("ama"))).not.toBeNull()
  })

  it("clears the cache when another user signs in", async () => {
    signInAs("ama")
    expect(await cachedAfter(() => signInAs("kofi"))).toBeNull()
  })

  it("clears the cache on sign-out", async () => {
    signInAs("ama")
    expect(await cachedAfter(() => clearAuthSession())).toBeNull()
  })
})
