import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cedisToPesewas, mutationMessage } from "@/features/menu/model"
import { GROUP_CHOICES, SAVE_GROUP } from "@/features/offers/operations"
import type { GroupRules, GuestGroup } from "@/features/offers/operations"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"
import { codeLabel } from "@/features/qr-ordering/labels"

const NUMBERS = [
  { rule: "minVisits", label: "At least this many visits" },
  { rule: "maxVisits", label: "At most this many visits" },
  { rule: "minSpent", label: "Spent at least (GHS)" },
  { rule: "visitedWithinDays", label: "Visited in the last (days)" },
  { rule: "notVisitedForDays", label: "Days without a visit" },
] as const

function Choices({
  title,
  options,
  chosen,
  onChange,
}: {
  title: string
  options: Array<{ value: string; label: string }>
  chosen: string[]
  onChange: (chosen: string[]) => void
}) {
  if (options.length === 0) return null
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{title}</legend>
      <div className="grid max-h-44 gap-2 overflow-y-auto rounded-md border border-input p-3">
        {options.map(({ value, label }) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={chosen.includes(value)}
              onCheckedChange={(on) =>
                onChange(
                  on
                    ? [...chosen, value]
                    : chosen.filter((entry) => entry !== value)
                )
              }
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Makes or changes an owner's own group of guests. */
export function GroupDialog({
  group,
  onClose,
  onSaved,
}: {
  group: GuestGroup | null
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useLanguage()
  const [name, setName] = useState(group?.name ?? "")
  const [numbers, setNumbers] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      NUMBERS.map(({ rule }) => {
        const value = group?.rules[rule]
        if (value == null) return [rule, ""]
        return [rule, String(rule === "minSpent" ? value / 100 : value)]
      })
    )
  )
  const [items, setItems] = useState(group?.rules.menuItemIds ?? [])
  const [diets, setDiets] = useState(group?.rules.diets ?? [])
  const [error, setError] = useState<string | null>(null)
  const { data } = useQuery(GROUP_CHOICES)
  const [save, { loading }] = useMutation(SAVE_GROUP)

  async function submit() {
    setError(null)
    const rules: GroupRules = { menuItemIds: items, diets }
    for (const { rule } of NUMBERS) {
      const typed = numbers[rule].trim()
      if (!typed) continue
      const value = rule === "minSpent" ? cedisToPesewas(typed) : Number(typed)
      if (value === null || !Number.isInteger(value)) {
        setError(t("Check the numbers."))
        return
      }
      rules[rule] = value
    }
    try {
      await save({ variables: { id: group?.id ?? null, name, rules } })
      onSaved()
      onClose()
    } catch (caught) {
      setError(t(mutationMessage(caught, "Could not save this.")))
    }
  }

  return (
    <PricingDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t(group ? "Edit group" : "New group")}
      description={t(
        "Fill in only what matters. Guests must match everything you choose."
      )}
      footer={
        <div className="grid gap-3">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            className="justify-self-end"
            disabled={loading || !name.trim()}
            onClick={() => void submit()}
          >
            {t(loading ? "Saving…" : "Save")}
          </Button>
        </div>
      }
    >
      <div className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="group-name">{t("Name")}</Label>
          <Input
            id="group-name"
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        {NUMBERS.map(({ rule, label }) => (
          <div key={rule} className="grid gap-2">
            <Label htmlFor={`group-${rule}`}>{t(label)}</Label>
            <Input
              id={`group-${rule}`}
              inputMode={rule === "minSpent" ? "decimal" : "numeric"}
              value={numbers[rule]}
              onChange={(event) =>
                setNumbers({ ...numbers, [rule]: event.target.value })
              }
            />
          </div>
        ))}
        <Choices
          title={t("Has ordered any of these")}
          options={(data?.menuItems ?? []).map((item) => ({
            value: item.id,
            label: item.name,
          }))}
          chosen={items}
          onChange={setItems}
        />
        <Choices
          title={t("Follows any of these diets")}
          options={(data?.menuTagOptions.dietaryTags ?? []).map((code) => ({
            value: code,
            label: t(codeLabel(code)),
          }))}
          chosen={diets}
          onChange={setDiets}
        />
        <p className="text-xs text-muted-foreground">
          {t(
            "A guest's diet is known only once they confirm their phone number on a QR order."
          )}
        </p>
      </div>
    </PricingDialog>
  )
}
