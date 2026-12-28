import { useCallback } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { PlusIcon, StarIcon, XIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { toast } from "@/components/ui/toaster"
import { formatMoney, mutationMessage } from "@/features/menu/model"

export interface TillPairing {
  itemId: string | null
  categoryId: string | null
  suggestedItemId: string | null
  suggestedCategoryId: string | null
}
interface TillUpsells {
  favouriteItemIds: string[]
  pairings: TillPairing[]
}

const TILL_UPSELLS: TypedDocumentNode<{ tillUpsells: TillUpsells }> = gql`
  query TillUpsells {
    tillUpsells {
      favouriteItemIds
      pairings {
        itemId
        categoryId
        suggestedItemId
        suggestedCategoryId
      }
    }
  }
`

const SET_FAVOURITE: TypedDocumentNode<
  { setFavouriteItem: string[] },
  { itemId: string; favourite: boolean }
> = gql`
  mutation SetFavouriteItem($itemId: ID!, $favourite: Boolean!) {
    setFavouriteItem(itemId: $itemId, favourite: $favourite)
  }
`

const NONE: TillUpsells = { favouriteItemIds: [], pairings: [] }

/** Extras for the till: if they don't load, it sells as it always did. */
export function useTillUpsells() {
  const { data } = useQuery(TILL_UPSELLS, {
    fetchPolicy: "cache-and-network",
  })
  const upsells = data?.tillUpsells
  const { favouriteItemIds, pairings } = upsells ?? NONE
  const [save] = useMutation(SET_FAVOURITE, {
    update: (cache, { data: saved }) => {
      if (saved)
        cache.updateQuery({ query: TILL_UPSELLS }, (current) =>
          current
            ? {
                tillUpsells: {
                  ...current.tillUpsells,
                  favouriteItemIds: saved.setFavouriteItem,
                },
              }
            : current
        )
    },
  })
  const setFavourite = useCallback(
    async (itemId: string, favourite: boolean) => {
      const others = favouriteItemIds.filter((id) => id !== itemId)
      try {
        await save({
          variables: { itemId, favourite },
          optimisticResponse: {
            setFavouriteItem: favourite ? [...others, itemId] : others,
          },
        })
      } catch (error) {
        toast({
          title: mutationMessage(error, "Could not change your favourites."),
          status: "error",
        })
      }
    },
    [favouriteItemIds, save]
  )
  return { ready: Boolean(upsells), favouriteItemIds, pairings, setFavourite }
}

export const MAX_OFFERS = 3

interface Sellable {
  id: string
  categoryId: string
}

/**
 * Up to three items to offer with what is in the bag. What goes with the
 * latest item comes first, and a category's own favourites lead.
 */
export function offersFor<T extends Sellable>(
  bag: Sellable[],
  pairings: TillPairing[],
  sellable: T[],
  favouriteItemIds: string[]
): T[] {
  const inBag = new Set(bag.map((item) => item.id))
  const categories = new Set(bag.map((item) => item.categoryId))
  const choices = favouritesFirst(sellable, favouriteItemIds).filter(
    (item) => !inBag.has(item.id)
  )
  const lists = [...bag].reverse().flatMap((item) =>
    pairings
      .filter(
        (pairing) =>
          pairing.itemId === item.id || pairing.categoryId === item.categoryId
      )
      .map((pairing) =>
        choices.filter((choice) =>
          pairing.suggestedItemId
            ? choice.id === pairing.suggestedItemId
            : choice.categoryId === pairing.suggestedCategoryId &&
              // They have a drink, so don't keep offering drinks.
              !categories.has(choice.categoryId)
        )
      )
  )
  // One from each pairing in turn, before any gives a second.
  const offers = new Set<T>()
  const longest = Math.max(0, ...lists.map((list) => list.length))
  for (let place = 0; place < longest; place += 1)
    for (const list of lists)
      if (place < list.length && offers.size < MAX_OFFERS)
        offers.add(list[place])
  return [...offers]
}

export function favouritesFirst<T extends { id: string }>(
  items: T[],
  favouriteItemIds: string[]
): T[] {
  if (favouriteItemIds.length === 0) return items
  const isFavourite = (item: T) => favouriteItemIds.includes(item.id)
  return [
    ...items.filter(isFavourite),
    ...items.filter((item) => !isFavourite(item)),
  ]
}

export function FavouriteButton({
  name,
  favourite,
  onChange,
}: {
  name: string
  favourite: boolean
  onChange: (favourite: boolean) => void
}) {
  const { t } = useLanguage()
  return (
    <button
      type="button"
      aria-pressed={favourite}
      aria-label={`${t("Favourite")}: ${name}`}
      onClick={() => onChange(!favourite)}
      className="absolute top-1 right-1 grid size-11 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="grid size-8 place-items-center rounded-full bg-card/95">
        <StarIcon
          weight={favourite ? "fill" : "regular"}
          className={`size-4 ${favourite ? "text-amber-500" : "text-muted-foreground"}`}
        />
      </span>
    </button>
  )
}

/** Sits under the menu, so it never covers what the cashier is tapping. */
export function OfferStrip<
  T extends Sellable & { name: string; price: number },
>({
  offers,
  onAdd,
  onDismiss,
}: {
  offers: T[]
  onAdd: (item: T) => void
  onDismiss: () => void
}) {
  const { t } = useLanguage()
  if (offers.length === 0) return null
  return (
    <section
      aria-label={t("Offer with this order")}
      className="border-t border-border/70 bg-card px-4 py-3 sm:px-6 lg:px-8"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{t("Offer with this order")}</h2>
        <button
          type="button"
          aria-label={t("Hide suggestions")}
          onClick={onDismiss}
          className="-my-2 -mr-2 grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <XIcon aria-hidden="true" className="size-4" />
        </button>
      </div>
      <ul className="mt-2 flex [scrollbar-width:none] gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
        {offers.map((item) => (
          <li key={item.id} className="shrink-0">
            <button
              type="button"
              aria-label={`${t("Add")} ${item.name}`}
              onClick={() => onAdd(item)}
              className="flex h-11 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97] motion-reduce:active:scale-100"
            >
              <PlusIcon aria-hidden="true" className="size-3.5" />
              {item.name}
              <span className="text-muted-foreground tabular-nums">
                {formatMoney(item.price)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
