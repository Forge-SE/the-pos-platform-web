import { memo, useEffect, useRef, useState } from "react"
import {
  PlusIcon,
  TrashIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  draftKey,
  optionPrice,
  readingNotes,
} from "@/features/menu/import/model"
import type { DraftGroup, DraftItem } from "@/features/menu/import/model"
import { cedisToPesewas, formatMoney } from "@/features/menu/model"

export const CATEGORY_LIST_ID = "menu-import-categories"

function GroupEditor({
  group,
  onChange,
  onRemove,
}: {
  group: DraftGroup
  onChange: (group: DraftGroup) => void
  onRemove: () => void
}) {
  const { t } = useLanguage()
  const setOption = (
    key: string,
    change: Partial<DraftGroup["options"][number]>
  ) =>
    onChange({
      ...group,
      options: group.options.map((option) =>
        option.key === key ? { ...option, ...change } : option
      ),
    })
  return (
    <fieldset className="rounded-lg border border-border/70 p-3">
      <legend className="sr-only">{group.name || t("Choice group")}</legend>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="min-w-40 flex-1"
          aria-label={t("Choice group name")}
          value={group.name}
          onChange={(event) => onChange({ ...group, name: event.target.value })}
        />
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {t("Pick at least")}
          <Input
            className="w-14"
            inputMode="numeric"
            value={group.min}
            onChange={(event) =>
              onChange({ ...group, min: event.target.value })
            }
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {t("and at most")}
          <Input
            className="w-14"
            inputMode="numeric"
            value={group.max}
            onChange={(event) =>
              onChange({ ...group, max: event.target.value })
            }
          />
        </label>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`${t("Remove choice group")} ${group.name}`}
          onClick={onRemove}
        >
          <TrashIcon />
        </Button>
      </div>
      <ul className="mt-2 space-y-2">
        {group.options.map((option) => (
          <li key={option.key} className="flex items-center gap-2">
            <Input
              className="flex-1"
              aria-label={t("Choice name")}
              value={option.name}
              onChange={(event) =>
                setOption(option.key, { name: event.target.value })
              }
            />
            <Input
              className="w-28"
              inputMode="decimal"
              aria-label={`${t("Extra price in cedis")} ${option.name}`}
              placeholder={option.unread ? "?" : "+0.00"}
              aria-invalid={optionPrice(option) === null}
              value={option.price}
              onChange={(event) =>
                setOption(option.key, { price: event.target.value })
              }
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${t("Remove choice")} ${option.name}`}
              onClick={() =>
                onChange({
                  ...group,
                  options: group.options.filter(
                    ({ key }) => key !== option.key
                  ),
                })
              }
            >
              <XIcon />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        className="mt-2"
        variant="ghost"
        size="sm"
        onClick={() =>
          onChange({
            ...group,
            options: [
              ...group.options,
              { key: draftKey(), name: "", price: "" },
            ],
          })
        }
      >
        <PlusIcon data-icon="inline-start" />
        {t("Add choice")}
      </Button>
    </fieldset>
  )
}

/** "Small +GHS 0.00, Large +GHS 10.00", so prices show without opening. */
function choiceSummary(group: DraftGroup) {
  return group.options
    .map((option) => {
      const price = optionPrice(option)
      if (price === null) return `${option.name} (?)`
      return `${option.name} ${price < 0 ? "−" : "+"}${formatMoney(Math.abs(price))}`
    })
    .join(", ")
}

/** One item in the review. Memoised: a long menu has hundreds of these. */
export const DraftCard = memo(function DraftCard({
  number,
  jump,
  draft,
  errors,
  matchPrice,
  matchCategory,
  unavailable,
  switchedOff,
  newCategory,
  onChange,
  onRemove,
}: {
  /** Its place in the list, which is also how the server names it. */
  number: number
  /** Goes up each time the reviewer is sent to this card; 0 until then. */
  jump: number
  draft: DraftItem
  /** Joined with newlines, so an unchanged list doesn't redraw the card. */
  errors: string
  /** The price on the menu now; null when the item is new. */
  matchPrice: number | null
  matchCategory: string | null
  /** The matching item is hidden or off sale now. */
  unavailable: boolean
  /** Existing choices saving will switch off, one group per line. */
  switchedOff: string
  newCategory: boolean
  onChange: (key: string, change: Partial<DraftItem>) => void
  onRemove: (key: string) => void
}) {
  const { t } = useLanguage()
  const [choicesOpen, setChoicesOpen] = useState(false)
  const card = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (jump === 0) return
    card.current?.scrollIntoView({ block: "center" })
    card.current?.focus({ preventScroll: true })
  }, [jump])
  const label = draft.name || t("Unnamed item")
  const set = (change: Partial<DraftItem>) => onChange(draft.key, change)
  const notes = readingNotes(draft)
  const moved =
    matchCategory !== null &&
    matchCategory.toLowerCase() !== draft.category.trim().toLowerCase()

  return (
    <li
      ref={card}
      tabIndex={-1}
      aria-label={`${number}. ${label}`}
      className={`rounded-xl border bg-card p-3 ${errors ? "border-destructive/50" : "border-border/70"}`}
    >
      <div className="grid items-center gap-2 sm:grid-cols-[1.75rem_1fr_11rem_7rem_auto]">
        <span
          className="text-xs text-muted-foreground tabular-nums"
          aria-hidden
        >
          {number}.
        </span>
        <Input
          aria-label={t("Item name")}
          placeholder={t("Item name")}
          value={draft.name}
          aria-invalid={!draft.name.trim()}
          onChange={(event) => set({ name: event.target.value })}
        />
        <Input
          aria-label={t("Category")}
          placeholder={t("Category")}
          list={CATEGORY_LIST_ID}
          value={draft.category}
          aria-invalid={!draft.category.trim()}
          onChange={(event) => set({ category: event.target.value })}
        />
        <Input
          aria-label={t("Price in cedis")}
          placeholder="0.00"
          inputMode="decimal"
          value={draft.price}
          aria-invalid={cedisToPesewas(draft.price) === null}
          onChange={(event) => set({ price: event.target.value })}
        />
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${t("Leave out")} ${label}`}
          title={t("Leave out")}
          onClick={() => onRemove(draft.key)}
        >
          <TrashIcon />
        </Button>
      </div>
      <Input
        className="mt-2"
        aria-label={t("Description")}
        placeholder={t("Description (optional)")}
        value={draft.description}
        onChange={(event) => set({ description: event.target.value })}
      />
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">
          {matchPrice === null ? t("New item") : t("Updates existing item")}
        </Badge>
        {unavailable && (
          <Badge variant="outline">{t("Currently unavailable")}</Badge>
        )}
        {matchPrice !== null && matchPrice !== cedisToPesewas(draft.price) && (
          <span>
            {t("Price now:")} {formatMoney(matchPrice)}
          </span>
        )}
        {moved && (
          <span>
            {t("Moves from:")} {matchCategory}
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          aria-expanded={choicesOpen}
          onClick={() => setChoicesOpen((open) => !open)}
        >
          {t("Choices")} ({draft.groups.length})
        </Button>
      </div>
      {newCategory && (
        <p className="mt-1 text-xs">
          {t("New category: it will appear for every restaurant on Ovaal.")}
        </p>
      )}
      {!choicesOpen &&
        draft.groups.map((group) => (
          <p key={group.key} className="mt-1 text-xs text-muted-foreground">
            {group.name}: {choiceSummary(group)}
          </p>
        ))}
      {switchedOff && (
        <div className="mt-2 text-xs">
          <p className="font-medium">
            {t("On this item now, and switched off when you save:")}
          </p>
          <ul>
            {switchedOff.split("\n").map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {choicesOpen && (
        <div className="mt-2 space-y-2">
          {matchPrice !== null && draft.groups.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {t("The choices already on this item will be kept.")}
            </p>
          )}
          {draft.groups.map((group) => (
            <GroupEditor
              key={group.key}
              group={group}
              onChange={(next) =>
                set({
                  groups: draft.groups.map((current) =>
                    current.key === next.key ? next : current
                  ),
                })
              }
              onRemove={() =>
                set({
                  groups: draft.groups.filter(({ key }) => key !== group.key),
                })
              }
            />
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              set({
                groups: [
                  ...draft.groups,
                  {
                    key: draftKey(),
                    name: "",
                    min: "0",
                    max: "1",
                    options: [{ key: draftKey(), name: "", price: "" }],
                  },
                ],
              })
            }
          >
            <PlusIcon data-icon="inline-start" />
            {t("Add choice group")}
          </Button>
        </div>
      )}
      {(errors || notes.length > 0) && (
        <ul className="mt-2 space-y-1 text-xs">
          {errors
            .split("\n")
            .filter(Boolean)
            .map((error) => (
              <li
                key={error}
                className="flex items-start gap-1.5 text-destructive"
              >
                <WarningCircleIcon className="mt-0.5 size-3.5 shrink-0" />
                {t(error)}
              </li>
            ))}
          {notes.map((note, index) => (
            <li key={index} className="text-muted-foreground">
              {note}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
})
