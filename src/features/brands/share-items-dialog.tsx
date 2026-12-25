import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import { AFTER_CHANGE, BRANCH_ITEMS, SHARE_ITEMS } from "./shared-menu-model"

/** Picks items this branch already sells and puts them on the shared menu. */
export function ShareItemsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage()
  const { data, error: loadError } = useQuery(BRANCH_ITEMS, {
    fetchPolicy: "network-only",
  })
  const [share, { loading }] = useMutation(SHARE_ITEMS, AFTER_CHANGE)
  const [chosen, setChosen] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const items = (data?.menuItems ?? []).filter((item) => !item.shared)
  const all = items.length > 0 && chosen.length === items.length

  async function save() {
    setError(null)
    try {
      await share({ variables: { itemIds: chosen } })
      onClose()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not share these items."))
    }
  }

  return (
    <MenuDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("Share items from this branch")}
      description={t(
        "Every branch gets them, with their choices and at the same price."
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            type="button"
            disabled={loading || chosen.length === 0}
            onClick={() => void save()}
          >
            {t("Share")}
          </Button>
        </div>
      }
    >
      {loadError && !data ? (
        <p role="alert" className="text-sm text-destructive">
          {t("Could not load this branch's menu.")}
        </p>
      ) : !data ? (
        <LoadingState label="menu" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("Everything this branch sells is already shared.")}
        </p>
      ) : (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setChosen(all ? [] : items.map(({ id }) => id))}
          >
            {t(all ? "Clear all" : "Choose all")}
          </Button>
          <ul className="mt-3 divide-y divide-border/70">
            {items.map((item) => (
              <li key={item.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={chosen.includes(item.id)}
                    onChange={(event) =>
                      setChosen((current) =>
                        event.target.checked
                          ? [...current, item.id]
                          : current.filter((id) => id !== item.id)
                      )
                    }
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {item.name}
                  </span>
                  <span className="text-muted-foreground">
                    {formatMoney(item.price)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {t(error)}
        </p>
      )}
    </MenuDialog>
  )
}
