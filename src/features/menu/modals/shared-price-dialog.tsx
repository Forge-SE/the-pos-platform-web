import { useState } from "react"
import type { FormEvent } from "react"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
  SET_ITEM_HIDDEN,
  UPDATE_ITEM,
} from "@/features/menu/model"
import type { MenuItem } from "@/features/menu/model"
import { fill } from "@/features/subscriptions/model"
import { MenuDialog } from "./menu-dialog"

/** What a branch can change about an item from its brand's shared menu. */
export function SharedPriceDialog({
  item,
  canHide,
  onClose,
  onSaved,
}: {
  item: MenuItem
  canHide: boolean
  onClose: () => void
  onSaved: () => Promise<unknown>
}) {
  const { t } = useLanguage()
  const sharedPrice = item.sharedPrice ?? item.price
  const [price, setPrice] = useState(
    item.ownPrice ? (item.price / 100).toFixed(2) : ""
  )
  const [sold, setSold] = useState(!item.hiddenHere)
  const [error, setError] = useState<string | null>(null)
  const [update, updating] = useMutation(UPDATE_ITEM)
  const [setHidden, hiding] = useMutation(SET_ITEM_HIDDEN)

  async function save(event: FormEvent) {
    event.preventDefault()
    const amount = price.trim() ? cedisToPesewas(price) : sharedPrice
    if (amount === null)
      return setError(
        "Use a valid cedi amount with no more than two decimal places."
      )
    setError(null)
    try {
      if (amount !== item.price || (item.ownPrice && !price.trim()))
        await update({
          variables: {
            input: {
              itemId: item.id,
              categoryId: item.categoryId,
              name: item.name,
              description: item.description,
              price: amount,
              preparationTimeMinutes: item.preparationTimeMinutes,
            },
          },
        })
      if (sold === Boolean(item.hiddenHere))
        await setHidden({ variables: { itemId: item.id, hidden: !sold } })
      await onSaved()
      onClose()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save this item."))
    }
  }

  return (
    <MenuDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={item.name}
      description={t(
        "This item comes from your brand's shared menu. You can change its price here, or stop selling it."
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            type="submit"
            form="shared-price-form"
            disabled={updating.loading || hiding.loading}
          >
            {t("Save")}
          </Button>
        </div>
      }
    >
      <form
        id="shared-price-form"
        className="space-y-5"
        onSubmit={(event) => void save(event)}
      >
        <Field className="max-w-56">
          <FieldLabel htmlFor="branch-price">
            {t("Price at this branch (GHS)")}
          </FieldLabel>
          <Input
            id="branch-price"
            inputMode="decimal"
            value={price}
            placeholder={(sharedPrice / 100).toFixed(2)}
            onChange={(event) => setPrice(event.target.value)}
          />
        </Field>
        <p className="text-sm text-muted-foreground">
          {fill(t("Leave a price empty to follow the shared price, {price}."), {
            price: formatMoney(sharedPrice),
          })}
        </p>
        {canHide && (
          <label className="flex items-center gap-3 text-sm font-medium">
            <Switch checked={sold} onCheckedChange={setSold} />
            {t("Sell this item at this branch")}
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t(error)}
          </p>
        )}
      </form>
    </MenuDialog>
  )
}
