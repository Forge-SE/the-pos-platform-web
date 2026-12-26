import { useState } from "react"
import type { FormEvent } from "react"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
} from "@/features/menu/model"
import { hasErrorCode } from "@/lib/error-code"
import { ChangedMeanwhile } from "./changed-meanwhile"
import {
  AFTER_CHANGE,
  amountText,
  SAVE_SHARED_GROUP,
} from "./shared-menu-model"
import type { SharedGroup } from "./shared-menu-model"

interface Draft {
  key: number
  id: string | null
  name: string
  price: string
}

/** Adds a set of choices to the shared menu, or changes one. */
export function SharedChoicesDialog({
  group,
  onClose,
  onRefresh,
  onUseLatest,
}: {
  group: SharedGroup | null
  onClose: () => void
  /** Loads the menu again, to see what someone else saved. */
  onRefresh: () => Promise<unknown>
  /** Starts this form again from what is saved now. */
  onUseLatest: () => void
}) {
  const { t } = useLanguage()
  // What the fields below were filled in from.
  const [version, setVersion] = useState(group?.version ?? null)
  const [name, setName] = useState(group?.name ?? "")
  const [min, setMin] = useState(String(group?.minSelections ?? 0))
  const [max, setMax] = useState(String(group?.maxSelections ?? 1))
  const [options, setOptions] = useState<Draft[]>(() =>
    group
      ? group.options.map((option, key) => ({
          key,
          id: option.id,
          name: option.name,
          price: amountText(option.priceDelta),
        }))
      : [{ key: 0, id: null, name: "", price: "" }]
  )
  const [error, setError] = useState<string | null>(null)
  const [save, { loading }] = useMutation(SAVE_SHARED_GROUP, AFTER_CHANGE)
  const edit = (key: number, patch: Partial<Draft>) =>
    setOptions((current) =>
      current.map((option) =>
        option.key === key ? { ...option, ...patch } : option
      )
    )

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return setError("Enter a name for the choices.")
    if (!/^\d+$/.test(min) || !/^\d+$/.test(max) || Number(min) > Number(max))
      return setError("Check how many options guests can pick.")
    const lines = []
    for (const option of options) {
      const priceDelta = cedisToPesewas(option.price.trim() || "0", true)
      if (!option.name.trim()) return setError("Enter a name for every option.")
      if (priceDelta === null)
        return setError(
          "Use an extra price like 5.00, or 0.00 when it is included."
        )
      lines.push({ id: option.id, name: option.name.trim(), priceDelta })
    }
    setError(null)
    try {
      await save({
        variables: {
          input: {
            id: group?.id ?? null,
            version,
            name: name.trim(),
            minSelections: Number(min),
            maxSelections: Number(max),
            options: lines,
          },
        },
      })
      onClose()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save these choices."))
      if (hasErrorCode(failure, "CONFLICT"))
        await onRefresh().catch(() => undefined)
    }
  }

  return (
    <MenuDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={group ? group.name : t("Add shared choices")}
      description={t("Changes reach every item and branch that uses them.")}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="shared-choices-form" disabled={loading}>
            {t("Save")}
          </Button>
        </div>
      }
    >
      {group && group.version !== version && !loading && (
        <ChangedMeanwhile
          latest={[
            group.name,
            group.options
              .map(({ name: option, priceDelta }) =>
                priceDelta ? `${option} (${formatMoney(priceDelta)})` : option
              )
              .join(", "),
          ].join(" · ")}
          onKeepMine={() => {
            setVersion(group.version)
            setError(null)
          }}
          onUseLatest={onUseLatest}
        />
      )}
      <form
        id="shared-choices-form"
        className="space-y-4"
        onSubmit={(event) => void submit(event)}
      >
        <Field>
          <FieldLabel htmlFor="choices-name">{t("Name")}</FieldLabel>
          <Input
            id="choices-name"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field>
            <FieldLabel htmlFor="choices-min">{t("Pick at least")}</FieldLabel>
            <Input
              id="choices-min"
              inputMode="numeric"
              value={min}
              onChange={(event) => setMin(event.target.value.trim())}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="choices-max">{t("Pick at most")}</FieldLabel>
            <Input
              id="choices-max"
              inputMode="numeric"
              value={max}
              onChange={(event) => setMax(event.target.value.trim())}
            />
          </Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">
            {t("Options and extra price (GHS)")}
          </legend>
          {options.map((option) => (
            <div key={option.key} className="flex items-center gap-2">
              <Input
                aria-label={t("Option name")}
                value={option.name}
                maxLength={120}
                onChange={(event) =>
                  edit(option.key, { name: event.target.value })
                }
              />
              <Input
                className="w-24 shrink-0"
                aria-label={t("Extra price (GHS)")}
                inputMode="decimal"
                placeholder="0.00"
                value={option.price}
                onChange={(event) =>
                  edit(option.key, { price: event.target.value })
                }
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={options.length === 1}
                aria-label={`${t("Remove")} ${option.name}`.trim()}
                onClick={() =>
                  setOptions((current) =>
                    current.filter(({ key }) => key !== option.key)
                  )
                }
              >
                {t("Remove")}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setOptions((current) => [
                ...current,
                {
                  key: Math.max(-1, ...current.map(({ key }) => key)) + 1,
                  id: null,
                  name: "",
                  price: "",
                },
              ])
            }
          >
            {t("Add option")}
          </Button>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t(error)}
          </p>
        )}
      </form>
    </MenuDialog>
  )
}
