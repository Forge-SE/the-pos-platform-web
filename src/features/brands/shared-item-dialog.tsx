import { useState } from "react"
import type { FormEvent } from "react"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
  validateImageFile,
} from "@/features/menu/model"
import type { MenuCategory } from "@/features/menu/model"
import { ItemTagsEditor } from "@/features/menu/item-tags"
import { toast } from "@/components/ui/toaster"
import { fill } from "@/features/subscriptions/model"
import { uploadImageToCloudinary } from "@/lib/cloudinary"
import { hasErrorCode } from "@/lib/error-code"
import { ChangedMeanwhile } from "./changed-meanwhile"
import {
  AFTER_CHANGE,
  amountText,
  LINK_BRANCH_ITEM,
  SAVE_SHARED_ITEM,
  SET_BRANCH_ITEM,
  SET_SHARED_ITEM_ACTIVE,
  SET_SHARED_ITEM_IMAGE,
  SET_SHARED_ITEM_TAGS,
} from "./shared-menu-model"
import type {
  SharedGroup,
  SharedItem,
  SharedItemBranch,
} from "./shared-menu-model"

const PRICE_ERROR =
  "Use a valid cedi amount with no more than two decimal places."

/** One branch's price for the item, and whether it sells it. Saves by itself. */
function BranchRow({
  item,
  branch,
}: {
  item: SharedItem
  branch: SharedItemBranch
}) {
  const { t } = useLanguage()
  const [price, setPrice] = useState(
    branch.ownPrice && branch.price !== null ? amountText(branch.price) : ""
  )
  const [error, setError] = useState<string | null>(null)
  const [save, saving] = useMutation(SET_BRANCH_ITEM, AFTER_CHANGE)
  const [link, linking] = useMutation(LINK_BRANCH_ITEM, AFTER_CHANGE)
  const saved = branch.ownPrice ? branch.price : null

  async function attempt(work: () => Promise<unknown>) {
    setError(null)
    try {
      await work()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save this branch."))
    }
  }
  function savePrice() {
    const own = price.trim() ? cedisToPesewas(price) : null
    if (price.trim() && own === null) return setError(PRICE_ERROR)
    void attempt(() => update({ price: own }))
  }
  // Only what was changed is sent, so it can't undo what the branch just did.
  const update = (change: { price: number | null } | { hidden: boolean }) =>
    save({
      variables: {
        input: { itemId: item.id, branchId: branch.branchId, ...change },
      },
    })

  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{branch.branchName}</p>
          {branch.linked && !branch.available && !branch.hidden && (
            <p className="text-xs text-muted-foreground">
              {t("Sold out there now")}
            </p>
          )}
        </div>
        {branch.linked ? (
          <div className="flex flex-wrap items-center gap-3">
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                savePrice()
              }}
            >
              <Input
                className="w-28"
                inputMode="decimal"
                value={price}
                placeholder={amountText(item.price)}
                aria-label={fill(t("Price at {branch} (GHS)"), {
                  branch: branch.branchName,
                })}
                onChange={(event) => setPrice(event.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={
                  saving.loading ||
                  price.trim() === (saved === null ? "" : amountText(saved))
                }
              >
                {t("Save")}
              </Button>
            </form>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {t(branch.hidden ? "Not sold here" : "Sold here")}
              </span>
              <Switch
                checked={!branch.hidden}
                disabled={saving.loading}
                aria-label={fill(t("Sell at {branch}"), {
                  branch: branch.branchName,
                })}
                onCheckedChange={(sold) =>
                  void attempt(() => update({ hidden: !sold }))
                }
              />
            </div>
          </div>
        ) : (
          item.active && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={linking.loading}
              onClick={() =>
                void attempt(() =>
                  link({
                    variables: { itemId: item.id, branchId: branch.branchId },
                  })
                )
              }
            >
              {t("Use the shared item")}
            </Button>
          )
        )}
      </div>
      {!branch.linked && item.active && (
        <p className="mt-1 text-xs text-muted-foreground">
          {t(
            "This branch has its own item with this name. It can follow the shared one and keep its price."
          )}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {t(error)}
        </p>
      )}
    </li>
  )
}

/** Adds an item to the shared menu, or changes one and its price at each branch. */
export function SharedItemDialog({
  item,
  categories,
  groups,
  onClose,
  onRefresh,
  onUseLatest,
}: {
  item: SharedItem | null
  categories: MenuCategory[]
  groups: SharedGroup[]
  onClose: () => void
  /** Loads the menu again, to see what someone else saved. */
  onRefresh: () => Promise<unknown>
  /** Starts this form again from what is saved now. */
  onUseLatest: () => void
}) {
  const { t } = useLanguage()
  // What the fields below were filled in from.
  const [version, setVersion] = useState(item?.version ?? null)
  const [name, setName] = useState(item?.name ?? "")
  const [categoryId, setCategoryId] = useState(
    item?.categoryId ?? categories.at(0)?.id ?? ""
  )
  const [description, setDescription] = useState(item?.description ?? "")
  const [price, setPrice] = useState(item ? amountText(item.price) : "")
  const [minutes, setMinutes] = useState(
    item?.preparationTimeMinutes?.toString() ?? ""
  )
  const [groupIds, setGroupIds] = useState(item?.groupIds ?? [])
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [save, saving] = useMutation(SAVE_SHARED_ITEM, AFTER_CHANGE)
  const [setActive, activating] = useMutation(
    SET_SHARED_ITEM_ACTIVE,
    AFTER_CHANGE
  )
  const [setTags] = useMutation(SET_SHARED_ITEM_TAGS, AFTER_CHANGE)
  const [setImage] = useMutation(SET_SHARED_ITEM_IMAGE, AFTER_CHANGE)
  const busy = saving.loading || activating.loading || uploading

  async function submit(event: FormEvent) {
    event.preventDefault()
    const amount = cedisToPesewas(price)
    if (!name.trim()) return setError("Enter an item name.")
    if (!categoryId) return setError("Choose a category.")
    if (amount === null) return setError(PRICE_ERROR)
    const time = minutes.trim()
    if (time && (!/^\d+$/.test(time) || Number(time) > 1440))
      return setError("Enter the preparation time in whole minutes.")
    setError(null)
    try {
      await save({
        variables: {
          input: {
            id: item?.id ?? null,
            version,
            categoryId,
            name: name.trim(),
            description: description.trim() || null,
            price: amount,
            preparationTimeMinutes: time ? Number(time) : null,
            groupIds,
          },
        },
      })
      onClose()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save this item."))
      if (hasErrorCode(failure, "CONFLICT"))
        await onRefresh().catch(() => undefined)
    }
  }

  async function toggleActive() {
    if (!item) return
    setError(null)
    try {
      await setActive({ variables: { id: item.id, active: !item.active } })
      onClose()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save this item."))
    }
  }

  async function changePhoto(file: File) {
    if (!item) return
    setError(null)
    setUploading(true)
    try {
      validateImageFile(file)
      const imageUrl = await uploadImageToCloudinary(file)
      await setImage({ variables: { id: item.id, imageUrl } })
    } catch (failure) {
      setError(mutationMessage(failure, "Could not upload the photo."))
    } finally {
      setUploading(false)
    }
  }

  return (
    <MenuDialog
      wide
      open
      onOpenChange={(open) => !open && onClose()}
      title={item ? item.name : t("Add a shared item")}
      description={t(
        "Changes reach every branch. A branch's own price stays as it is."
      )}
      footer={
        <div className="flex flex-wrap justify-between gap-2">
          {item ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void toggleActive()}
            >
              {t(item.active ? "Take off every menu" : "Put back on the menu")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" form="shared-item-form" disabled={busy}>
              {t("Save")}
            </Button>
          </div>
        </div>
      }
    >
      {item && item.version !== version && !busy && (
        <ChangedMeanwhile
          latest={[
            item.name,
            item.categoryName,
            formatMoney(item.price),
            item.description,
          ]
            .filter(Boolean)
            .join(" · ")}
          onKeepMine={() => {
            setVersion(item.version)
            setError(null)
          }}
          onUseLatest={onUseLatest}
        />
      )}
      {error && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {t(error)}
        </p>
      )}
      <form
        id="shared-item-form"
        className="space-y-4"
        onSubmit={(event) => void submit(event)}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="shared-name">{t("Item name")}</FieldLabel>
            <Input
              id="shared-name"
              value={name}
              maxLength={160}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="shared-category">{t("Category")}</FieldLabel>
            <Select
              value={categoryId}
              onValueChange={(value) => setCategoryId(value ?? "")}
            >
              <SelectTrigger id="shared-category" className="w-full">
                <SelectValue>
                  {categories.find(({ id }) => id === categoryId)?.name}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="shared-price">
              {t("Shared price (GHS)")}
            </FieldLabel>
            <Input
              id="shared-price"
              inputMode="decimal"
              value={price}
              placeholder="45.00"
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="shared-minutes">
              {t("Preparation time (minutes)")}
            </FieldLabel>
            <Input
              id="shared-minutes"
              inputMode="numeric"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="shared-description">
            {t("Description")}
          </FieldLabel>
          <Textarea
            id="shared-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        {groups.length > 0 && (
          <fieldset>
            <legend className="text-sm font-medium">{t("Choices")}</legend>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              {groups.map((group) => (
                <label
                  key={group.id}
                  className="flex min-h-8 cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={groupIds.includes(group.id)}
                    onChange={(event) =>
                      setGroupIds((current) =>
                        event.target.checked
                          ? [...current, group.id]
                          : current.filter((id) => id !== group.id)
                      )
                    }
                  />
                  {group.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form>
      {item && (
        <>
          <div className="mt-6 flex items-center gap-4">
            {item.imageUrl && (
              <img
                src={item.imageUrl}
                alt=""
                className="size-16 rounded-lg object-cover"
              />
            )}
            <label className="cursor-pointer text-sm font-medium underline underline-offset-4 focus-within:ring-3 focus-within:ring-ring/50">
              {t(
                uploading
                  ? "Uploading…"
                  : item.imageUrl
                    ? "Change photo"
                    : "Add a photo"
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void changePhoto(file)
                  event.currentTarget.value = ""
                }}
              />
            </label>
          </div>
          <section className="mt-8">
            <h3 className="mb-3 text-sm font-semibold">
              {t("Allergens and diets")}
            </h3>
            <ItemTagsEditor
              tags={item}
              onSave={async (tags) => {
                await setTags({ variables: { id: item.id, ...tags } })
                toast({
                  title: t("Saved at every branch."),
                  status: "success",
                })
              }}
            />
          </section>
          <section className="mt-8">
            <h3 className="text-sm font-semibold">{t("At each branch")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {fill(
                t("Leave a price empty to follow the shared price, {price}."),
                { price: formatMoney(item.price) }
              )}
            </p>
            <ul className="mt-2 divide-y divide-border/70">
              {item.branches.map((branch) => (
                <BranchRow
                  // Starts again from what was saved.
                  key={`${branch.branchId}:${branch.linked}:${branch.ownPrice}:${branch.price}`}
                  item={item}
                  branch={branch}
                />
              ))}
            </ul>
          </section>
        </>
      )}
    </MenuDialog>
  )
}
