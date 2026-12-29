import { useMemo } from "react"
import { useQuery } from "@apollo/client/react"
import { PlusIcon } from "@phosphor-icons/react"

import type { Cart, NewCartLine } from "@/features/guest/cart"
import { useGuestLanguage } from "@/features/guest/guest-language"
import { NoPhoto, tintStyle } from "@/features/guest/menu-cards"
import { formatMoney } from "@/features/guest/money"
import { GUEST_SUGGESTIONS } from "@/features/guest/operations"
import type { GuestMenuItem } from "@/features/guest/operations"

const needsChoice = (item: GuestMenuItem) =>
  item.modifierGroups.some((group) => group.minSelections > 0)

/**
 * Up to three things that go with what is in the cart. It is an extra, so
 * nothing shows while it loads or if it fails.
 */
export function CartSuggestions({
  slug,
  cart,
  menuItems,
  currency,
  onChoose,
}: {
  slug: string
  cart: Pick<Cart, "lines" | "add" | "full">
  menuItems: GuestMenuItem[]
  currency: string
  /** For an item with a required choice, which needs its own sheet. */
  onChoose: (item: GuestMenuItem) => void
}) {
  const { t, menuText } = useGuestLanguage()
  // Sorted, so changing a quantity doesn't ask again.
  const inCart = useMemo(
    () => [...new Set(cart.lines.map((line) => line.menuItemId))].sort(),
    [cart.lines]
  )
  const { data, previousData } = useQuery(GUEST_SUGGESTIONS, {
    variables: { slug, menuItemIds: inCart },
    skip: inCart.length === 0,
  })
  // The last answer stays while the next loads, so the row doesn't jump.
  const ids = (data ?? previousData)?.guestSuggestions ?? []
  const items = ids.flatMap(
    (id) =>
      menuItems.find(
        (item) =>
          item.id === id &&
          item.available &&
          !item.categoryOff &&
          !inCart.includes(id)
      ) ?? []
  )
  if (items.length === 0 || cart.full) return null

  return (
    <section aria-labelledby="cart-suggestions">
      <h3 id="cart-suggestions" className="mb-3 font-semibold">
        {t("Goes well with your order")}
      </h3>
      <ul className="space-y-2">
        {items.map((item, index) => {
          const choose = needsChoice(item)
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-label={
                  choose
                    ? t("Add {name}, choose options", {
                        name: menuText(item.name),
                      })
                    : t("Add {name}", { name: menuText(item.name) })
                }
                onClick={() =>
                  choose ? onChoose(item) : cart.add(suggestedLine(item))
                }
                className="flex w-full items-center gap-3 rounded-2xl border border-neutral-200 p-2 pr-3 text-left transition active:scale-[0.99]"
              >
                <span
                  className="block size-12 shrink-0 overflow-hidden rounded-[8px]"
                  style={tintStyle(index)}
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <NoPhoto />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {menuText(item.name)}
                  </span>
                  <span className="block text-sm text-neutral-500">
                    {formatMoney(item.price, currency)}
                  </span>
                </span>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-guest-accent text-guest-on-accent">
                  <PlusIcon weight="bold" className="size-4" />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function suggestedLine(item: GuestMenuItem): NewCartLine {
  return {
    menuItemId: item.id,
    name: item.name,
    unitPrice: item.price,
    imageUrl: item.imageUrl,
    quantity: 1,
    modifiers: [],
    notes: "",
    suggested: true,
  }
}
