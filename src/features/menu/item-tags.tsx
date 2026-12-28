import { useId, useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { codeLabel } from "@/features/guest/labels"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { mutationMessage } from "@/features/menu/model"
import type { MenuItem } from "@/features/menu/model"

export interface ItemTags {
  /** Null means nobody has checked. Empty means checked, with none. */
  allergens?: string[] | null
  dietaryTags?: string[]
}

export const MENU_TAG_OPTIONS: TypedDocumentNode<{
  menuTagOptions: { allergens: string[]; dietaryTags: string[] }
}> = gql`
  query MenuTagOptions {
    menuTagOptions {
      allergens
      dietaryTags
    }
  }
`

export const SET_ITEM_TAGS: TypedDocumentNode<
  unknown,
  { itemId: string; allergens: string[] | null; dietaryTags: string[] }
> = gql`
  mutation SetMenuItemTags(
    $itemId: ID!
    $allergens: [String!]
    $dietaryTags: [String!]!
  ) {
    setMenuItemTags(
      itemId: $itemId
      allergens: $allergens
      dietaryTags: $dietaryTags
    ) {
      id
      allergens
      dietaryTags
    }
  }
`

/** What staff see on the item: unchecked never looks the same as none. */
export function allergenSummary(
  { allergens }: ItemTags,
  t: (text: string) => string
) {
  if (allergens == null) return t("Allergens not checked")
  if (allergens.length === 0) return t("Checked: no listed allergens")
  return `${t("Contains")}: ${allergens.map((code) => t(codeLabel(code))).join(", ")}`
}

function Codes({
  legend,
  codes,
  chosen,
  onChange,
}: {
  legend: string
  codes: string[]
  chosen: string[]
  onChange: (next: string[]) => void
}) {
  const { t } = useLanguage()
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1 sm:grid-cols-3">
        {codes.map((code) => (
          <label
            key={code}
            className="flex min-h-9 cursor-pointer items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={chosen.includes(code)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...chosen, code]
                    : chosen.filter((other) => other !== code)
                )
              }
            />
            {t(codeLabel(code))}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Sets what an item contains and the diets it suits. Saves by itself. */
export function ItemTagsEditor({
  tags,
  onSave,
}: {
  tags: ItemTags
  onSave: (tags: {
    allergens: string[] | null
    dietaryTags: string[]
  }) => Promise<unknown>
}) {
  const { t } = useLanguage()
  const name = useId()
  const { data, error: optionsError } = useQuery(MENU_TAG_OPTIONS)
  const [checked, setChecked] = useState(tags.allergens != null)
  const [allergens, setAllergens] = useState(tags.allergens ?? [])
  const [diets, setDiets] = useState(tags.dietaryTags ?? [])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const options = data?.menuTagOptions

  async function save() {
    setError(null)
    setSaving(true)
    try {
      await onSave({
        allergens: checked ? allergens : null,
        dietaryTags: diets,
      })
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save this item."))
    } finally {
      setSaving(false)
    }
  }

  if (!options)
    return (
      <p className="text-sm text-muted-foreground">
        {t(optionsError ? "Could not load the allergen list." : "Loading…")}
      </p>
    )
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="text-sm font-medium">{t("Allergens")}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {[
            {
              value: false,
              label: "Not checked",
              hint: "Guests are told to ask staff.",
            },
            {
              value: true,
              label: "Checked",
              hint: "You know everything that is in it.",
            },
          ].map(({ value, label, hint }) => (
            <label
              key={label}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border/70 px-4 py-2 text-sm font-medium has-checked:border-primary has-checked:bg-primary/10"
            >
              <input
                type="radio"
                name={name}
                checked={checked === value}
                onChange={() => setChecked(value)}
                className="size-4 accent-primary"
              />
              <span>
                {t(label)}
                <span className="block text-xs font-normal text-muted-foreground">
                  {t(hint)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {checked && (
        <>
          <Codes
            legend={t("It contains")}
            codes={options.allergens}
            chosen={allergens}
            onChange={setAllergens}
          />
          <p className="text-xs text-muted-foreground">
            {t(
              "Tick everything in the item and in any of its choices and extras."
            )}{" "}
            {allergens.length === 0 &&
              t("Nothing ticked tells guests it has none of these.")}
          </p>
        </>
      )}
      <Codes
        legend={t("It suits these diets")}
        codes={options.dietaryTags}
        chosen={diets}
        onChange={setDiets}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {t(error)}
        </p>
      )}
      <Button type="button" disabled={saving} onClick={() => void save()}>
        {t("Save allergens and diets")}
      </Button>
    </div>
  )
}

export function ItemTagsDialog({
  item,
  onClose,
}: {
  item: MenuItem
  onClose: () => void
}) {
  const { t } = useLanguage()
  const [save] = useMutation(SET_ITEM_TAGS)
  return (
    <MenuDialog
      wide
      open
      onOpenChange={(open) => !open && onClose()}
      title={item.name}
      description={t("Guests with an allergy rely on this.")}
    >
      <ItemTagsEditor
        tags={item}
        onSave={async (tags) => {
          await save({ variables: { itemId: item.id, ...tags } })
          onClose()
        }}
      />
    </MenuDialog>
  )
}
