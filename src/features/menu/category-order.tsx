import { useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PushPinIcon,
  PushPinSlashIcon,
} from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { mutationMessage } from "@/features/menu/model"
import type { MenuCategory, MenuItem } from "@/features/menu/model"

export const SET_ITEM_ORDER: TypedDocumentNode<
  unknown,
  { categoryId: string; itemIds: string[] }
> = gql`
  mutation SetMenuItemOrder($categoryId: ID!, $itemIds: [ID!]!) {
    setMenuItemOrder(categoryId: $categoryId, itemIds: $itemIds) {
      id
      pinnedPosition
    }
  }
`

export const pinnedIds = (items: MenuItem[]) =>
  items
    .filter((item) => item.pinnedPosition != null)
    .sort((a, b) => (a.pinnedPosition ?? 0) - (b.pinnedPosition ?? 0))
    .map((item) => item.id)

/** Pins items to the top of a category on the guest menu. */
export function CategoryOrderDialog({
  category,
  items,
  onClose,
}: {
  category: MenuCategory
  /** Every item in the category, whatever the search shows. */
  items: MenuItem[]
  onClose: () => void
}) {
  const { t } = useLanguage()
  const [pinned, setPinned] = useState(() => pinnedIds(items))
  const [error, setError] = useState<string | null>(null)
  const [save, { loading }] = useMutation(SET_ITEM_ORDER)
  const byId = new Map(items.map((item) => [item.id, item]))
  const rest = items.filter((item) => !pinned.includes(item.id))

  const move = (index: number, by: number) =>
    setPinned((current) => {
      const next = [...current]
      const [id] = next.splice(index, 1)
      next.splice(index + by, 0, id)
      return next
    })

  async function submit() {
    setError(null)
    try {
      await save({
        variables: {
          categoryId: category.id,
          itemIds: pinned.filter((id) => byId.has(id)),
        },
      })
      onClose()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save the order."))
    }
  }

  return (
    <MenuDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${t("Order of")} ${category.name}`}
      description={t(
        "Pinned items come first on the guest menu. The rest follow, most ordered first."
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button disabled={loading} onClick={() => void submit()}>
            {t("Save")}
          </Button>
        </div>
      }
    >
      {error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {t(error)}
        </p>
      )}
      <h3 className="text-sm font-semibold">{t("Pinned")}</h3>
      {pinned.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Nothing pinned. The most ordered items come first.")}
        </p>
      ) : (
        <ol className="mt-1 divide-y divide-border/70">
          {pinned.map((id, index) => {
            const name = byId.get(id)?.name
            if (!name) return null
            return (
              <li key={id} className="flex items-center gap-1 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {index + 1}. {name}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t("Move up")}: ${name}`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t("Move down")}: ${name}`}
                  disabled={index === pinned.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t("Unpin")}: ${name}`}
                  onClick={() =>
                    setPinned((current) =>
                      current.filter((other) => other !== id)
                    )
                  }
                >
                  <PushPinSlashIcon />
                </Button>
              </li>
            )
          })}
        </ol>
      )}
      {rest.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">{t("Not pinned")}</h3>
          <ul className="mt-1 divide-y divide-border/70">
            {rest.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-2 py-1.5 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t("Pin")}: ${item.name}`}
                  onClick={() => setPinned((current) => [...current, item.id])}
                >
                  <PushPinIcon />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </MenuDialog>
  )
}
