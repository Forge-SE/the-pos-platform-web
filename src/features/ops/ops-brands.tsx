import { useState } from "react"
import type { FormEvent } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { PlusIcon } from "@phosphor-icons/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { mutationMessage } from "@/features/menu/model"
import { RESTAURANTS_QUERY } from "@/features/ops/ops-model"
import type { PlatformRestaurant } from "@/features/ops/ops-model"
import { OpsModal } from "@/features/ops/ops-overlays"
import { OpsHeader } from "@/features/ops/ops-shell"
import { useOpsAuthError } from "@/features/ops/use-ops-auth-error"
import { opsAuthContext } from "@/lib/ops-token"

interface Brand {
  id: string
  name: string
  branches: {
    id: string
    name: string
    code: string
    city: string | null
    suspended: boolean
    paysForBrand: boolean
    owners: { id: string; name: string; isAdmin: boolean }[]
  }[]
}

const BRANDS: TypedDocumentNode<{
  platformMe: { id: string; role: "ADMIN" | "MEMBER" }
  platformBrands: Brand[]
}> = gql`
  query PlatformBrands {
    platformMe {
      id
      role
    }
    platformBrands {
      id
      name
      branches {
        id
        name
        code
        city
        suspended
        paysForBrand
        owners {
          id
          name
          isAdmin
        }
      }
    }
  }
`
const CREATE = gql`
  mutation PlatformCreateBrand($name: String!, $restaurantId: ID!) {
    platformCreateBrand(name: $name, restaurantId: $restaurantId) {
      id
    }
  }
`
const ADD = gql`
  mutation PlatformAddBrandBranch($brandId: ID!, $restaurantId: ID!) {
    platformAddBrandBranch(brandId: $brandId, restaurantId: $restaurantId) {
      id
    }
  }
`
const REMOVE = gql`
  mutation PlatformRemoveBrandBranch($restaurantId: ID!) {
    platformRemoveBrandBranch(restaurantId: $restaurantId) {
      id
    }
  }
`
const SET_ADMIN = gql`
  mutation PlatformSetBrandAdmin(
    $brandId: ID!
    $userId: ID!
    $admin: Boolean!
  ) {
    platformSetBrandAdmin(brandId: $brandId, userId: $userId, admin: $admin) {
      id
    }
  }
`

/** Finds one restaurant by name or code. */
function RestaurantPicker({
  selected,
  onSelect,
}: {
  selected: { id: string; name: string } | null
  onSelect: (restaurant: { id: string; name: string } | null) => void
}) {
  const [search, setSearch] = useState("")
  const term = search.trim()
  const { data } = useQuery<{
    platformRestaurants: { items: PlatformRestaurant[] }
  }>(RESTAURANTS_QUERY, {
    variables: { search: term, limit: 6, offset: 0 },
    context: opsAuthContext(),
    skip: term.length < 2 || selected != null,
  })
  if (selected)
    return (
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{selected.name}</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onSelect(null)}
        >
          Change
        </Button>
      </div>
    )
  return (
    <div className="space-y-2">
      <label className="block space-y-1.5 text-sm font-medium">
        Restaurant
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name or code"
        />
      </label>
      <ul>
        {(term.length < 2 ? [] : (data?.platformRestaurants.items ?? [])).map(
          (restaurant) => (
            <li key={restaurant.id}>
              <Button
                type="button"
                variant="ghost"
                className="w-full justify-start"
                onClick={() => onSelect(restaurant)}
              >
                {restaurant.name}
                <span className="text-muted-foreground">{restaurant.code}</span>
              </Button>
            </li>
          )
        )}
      </ul>
    </div>
  )
}

type Action =
  | { kind: "create" }
  | { kind: "add"; brand: Brand }
  | { kind: "remove"; brand: Brand; branch: Brand["branches"][number] }

const COPY = {
  create: {
    title: "New brand",
    description:
      "The restaurant you choose becomes the first branch, and its subscription pays for the brand.",
    done: "Create brand",
  },
  add: {
    title: "Add a branch",
    description:
      "The brand's subscription covers this branch from now on, and its own trial ends. The next bill counts it.",
    done: "Add branch",
  },
  remove: {
    title: "Remove this branch",
    description:
      "Everyone the brand sent there loses access straight away. People who came from this branch lose the brand’s other branches. It needs its own plan afterwards.",
    done: "Remove branch",
  },
} as const

export function OpsBrands() {
  const { data, error, refetch } = useQuery(BRANDS, {
    context: opsAuthContext(),
    fetchPolicy: "network-only",
  })
  useOpsAuthError(error)
  const [create] = useMutation(CREATE)
  const [add] = useMutation(ADD)
  const [remove] = useMutation(REMOVE)
  const [setAdmin] = useMutation(SET_ADMIN)
  const [action, setAction] = useState<Action | null>(null)
  const [name, setName] = useState("")
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(
    null
  )
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const canEdit = data?.platformMe.role === "ADMIN"
  const brands = data?.platformBrands ?? []

  function start(next: Action | null) {
    setAction(next)
    setName("")
    setPicked(null)
    setProblem(null)
  }

  /** Every change here is followed by reading the brands again. */
  async function run(change: () => Promise<unknown>) {
    setBusy(true)
    setProblem(null)
    try {
      await change()
      setAction(null)
      await refetch()
    } catch (failure) {
      setProblem(mutationMessage(failure, "That didn't work. Try again."))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const context = opsAuthContext()
    if (action?.kind === "remove")
      return void run(() =>
        remove({ variables: { restaurantId: action.branch.id }, context })
      )
    if (!picked) return
    if (action?.kind === "create")
      void run(() =>
        create({ variables: { name, restaurantId: picked.id }, context })
      )
    if (action?.kind === "add")
      void run(() =>
        add({
          variables: { brandId: action.brand.id, restaurantId: picked.id },
          context,
        })
      )
  }

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col">
      <OpsHeader
        title="Brands"
        description="Restaurants with several branches: what belongs together, who runs it and which branch pays."
      >
        {canEdit && (
          <Button type="button" onClick={() => start({ kind: "create" })}>
            <PlusIcon data-icon="inline-start" />
            New brand
          </Button>
        )}
      </OpsHeader>
      <div className="flex flex-col gap-8 px-5 pb-6 lg:px-8">
        {problem && !action && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        {error && !data ? (
          <ErrorState
            title="Could not load brands."
            onRetry={() => void refetch()}
          />
        ) : !data ? (
          <LoadingState label="brands" />
        ) : brands.length === 0 ? (
          <EmptyState
            title="No brands yet."
            description="Create one when a customer runs more than one branch."
            action={null}
          />
        ) : (
          brands.map((brand) => (
            <section key={brand.id} aria-label={brand.name}>
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold tracking-[-0.025em]">
                  {brand.name}
                </h2>
                {canEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => start({ kind: "add", brand })}
                  >
                    Add branch
                  </Button>
                )}
              </div>
              <ul className="mt-2 divide-y divide-border/70">
                {brand.branches.map((branch) => (
                  <li
                    key={branch.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-4 text-sm"
                  >
                    <div className="min-w-0 space-y-2">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {branch.name}
                        <span className="font-normal text-muted-foreground">
                          {[branch.code, branch.city]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        {branch.paysForBrand && (
                          <StatusBadge tone="info">
                            Pays for the brand
                          </StatusBadge>
                        )}
                        {branch.suspended && (
                          <StatusBadge tone="destructive">
                            Suspended
                          </StatusBadge>
                        )}
                      </p>
                      {branch.owners.map((owner) => (
                        <p
                          key={owner.id}
                          className="flex flex-wrap items-center gap-2 text-muted-foreground"
                        >
                          {owner.name},{" "}
                          {owner.isAdmin
                            ? "runs the whole brand"
                            : "owner of this branch"}
                          {canEdit && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void run(() =>
                                  setAdmin({
                                    variables: {
                                      brandId: brand.id,
                                      userId: owner.id,
                                      admin: !owner.isAdmin,
                                    },
                                    context: opsAuthContext(),
                                  })
                                )
                              }
                            >
                              {owner.isAdmin
                                ? "Stop running the brand"
                                : "Let them run the brand"}
                            </Button>
                          )}
                        </p>
                      ))}
                    </div>
                    {canEdit &&
                      (!branch.paysForBrand || brand.branches.length === 1) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${branch.name}`}
                          onClick={() =>
                            start({ kind: "remove", brand, branch })
                          }
                        >
                          Remove
                        </Button>
                      )}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
      {action && (
        <OpsModal
          open
          onOpenChange={(open) => !open && start(null)}
          title={
            action.kind === "remove"
              ? `Remove ${action.branch.name}`
              : COPY[action.kind].title
          }
          description={COPY[action.kind].description}
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => start(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="ops-brand-form"
                variant={action.kind === "remove" ? "destructive" : "default"}
                disabled={
                  busy ||
                  (action.kind !== "remove" && !picked) ||
                  (action.kind === "create" && name.trim().length < 2)
                }
              >
                {COPY[action.kind].done}
              </Button>
            </>
          }
        >
          <form
            id="ops-brand-form"
            onSubmit={submit}
            className="mt-5 space-y-4"
          >
            {action.kind === "create" && (
              <label className="block space-y-1.5 text-sm font-medium">
                Brand name
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={120}
                />
              </label>
            )}
            {action.kind !== "remove" && (
              <RestaurantPicker selected={picked} onSelect={setPicked} />
            )}
            {problem && (
              <p role="alert" className="text-sm text-destructive">
                {problem}
              </p>
            )}
          </form>
        </OpsModal>
      )}
    </div>
  )
}
