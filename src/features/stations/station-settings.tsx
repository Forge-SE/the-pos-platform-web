import { useId, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { toast } from "@/components/ui/toaster"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { mutationMessage } from "@/features/menu/model"
import type { MenuCategory, MenuItem } from "@/features/menu/model"
import { REMOVE_STATION, SAVE_STATION, STATIONS } from "./model"
import type { Station } from "./model"

const WINDOWS = [
  { seconds: 0, label: "Off" },
  { seconds: 30, label: "30 seconds" },
  { seconds: 60, label: "1 minute" },
  { seconds: 120, label: "2 minutes" },
  { seconds: 300, label: "5 minutes" },
]

function Choices({
  legend,
  options,
  chosen,
  takenBy,
  onToggle,
}: {
  legend: string
  options: Array<{ id: string; name: string }>
  chosen: string[]
  takenBy: (id: string) => string | undefined
  onToggle: (id: string) => void
}) {
  const { t } = useLanguage()
  return (
    <fieldset>
      <legend className="text-sm font-medium">{t(legend)}</legend>
      <ul className="mt-2 max-h-56 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border/70">
        {options.map((option) => {
          const other = takenBy(option.id)
          return (
            <li key={option.id}>
              <label className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={chosen.includes(option.id)}
                  onChange={() => onToggle(option.id)}
                />
                <span className="min-w-0 flex-1 break-words">
                  {option.name}
                </span>
                {other && !chosen.includes(option.id) && (
                  <span className="text-xs text-muted-foreground">{other}</span>
                )}
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}

function StationForm({
  station,
  stations,
  categories,
  items,
  onDone,
}: {
  station: Station | null
  stations: Station[]
  categories: MenuCategory[]
  items: MenuItem[]
  onDone: () => void
}) {
  const { t } = useLanguage()
  const id = useId()
  const [name, setName] = useState(station?.name ?? "")
  const [guestName, setGuestName] = useState(station?.guestName ?? "")
  const [batchSeconds, setBatchSeconds] = useState(station?.batchSeconds ?? 0)
  const [isDefault, setDefault] = useState(
    station?.isDefault ?? stations.length === 0
  )
  const [categoryIds, setCategoryIds] = useState(station?.categoryIds ?? [])
  const [menuItemIds, setMenuItemIds] = useState(station?.menuItemIds ?? [])
  const [itemSearch, setItemSearch] = useState("")
  const [error, setError] = useState<string | null>(null)
  const refresh = { refetchQueries: [STATIONS], awaitRefetchQueries: true }
  const [save, { loading: saving }] = useMutation(SAVE_STATION, refresh)
  const [remove, { loading: removing }] = useMutation(REMOVE_STATION, refresh)
  const toggle = (list: string[], value: string) =>
    list.includes(value)
      ? list.filter((entry) => entry !== value)
      : [...list, value]
  const holder = (field: "categoryIds" | "menuItemIds") => (value: string) =>
    stations.find(
      (other) => other.id !== station?.id && other[field].includes(value)
    )?.name
  const query = itemSearch.trim().toLowerCase()

  async function run(action: () => Promise<unknown>, title: string) {
    setError(null)
    try {
      await action()
      toast({ title: t(title), status: "success" })
      onDone()
    } catch (caught) {
      setError(mutationMessage(caught, t("Try again in a moment.")))
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        void run(
          () =>
            save({
              variables: {
                input: {
                  ...(station ? { id: station.id } : {}),
                  name,
                  guestName: guestName.trim() || null,
                  batchSeconds,
                  isDefault,
                  categoryIds,
                  menuItemIds,
                },
              },
            }),
          "Station saved"
        )
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            {t("Station name")}
          </label>
          <Input
            id={`${id}-name`}
            className="mt-2"
            required
            maxLength={40}
            placeholder="Bar"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`${id}-guest`} className="text-sm font-medium">
            {t("What guests see (optional)")}
          </label>
          <Input
            id={`${id}-guest`}
            className="mt-2"
            maxLength={40}
            placeholder="Drinks"
            value={guestName}
            onChange={(event) => setGuestName(event.target.value)}
          />
        </div>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-primary"
          checked={isDefault}
          disabled={station?.isDefault || stations.length === 0}
          onChange={(event) => setDefault(event.target.checked)}
        />
        <span>
          <span className="font-medium">{t("Makes everything else")}</span>
          <span className="block text-muted-foreground">
            {t(
              "Items with no station come here. One station always does this, so nothing is missed."
            )}
          </span>
        </span>
      </label>
      <Choices
        legend="Categories made here"
        options={categories}
        chosen={categoryIds}
        takenBy={holder("categoryIds")}
        onToggle={(value) => setCategoryIds((list) => toggle(list, value))}
      />
      <details open={menuItemIds.length > 0}>
        <summary className="cursor-pointer text-sm font-medium">
          {t("Send particular items here, whatever their category")}
        </summary>
        <div className="mt-3 space-y-3">
          <Input
            type="search"
            aria-label={t("Search menu items")}
            placeholder={t("Search menu items")}
            value={itemSearch}
            onChange={(event) => setItemSearch(event.target.value)}
          />
          <Choices
            legend="Items made here"
            options={items.filter(
              (item) =>
                menuItemIds.includes(item.id) ||
                item.name.toLowerCase().includes(query)
            )}
            chosen={menuItemIds}
            takenBy={holder("menuItemIds")}
            onToggle={(value) => setMenuItemIds((list) => toggle(list, value))}
          />
        </div>
      </details>
      <div>
        <label htmlFor={`${id}-batch`} className="text-sm font-medium">
          {t("Make several orders together")}
        </label>
        <p id={`${id}-batch-hint`} className="text-sm text-muted-foreground">
          {t(
            "Orders that arrive within this time are gathered into one ticket, such as 6× Club for three tables."
          )}
        </p>
        <select
          id={`${id}-batch`}
          aria-describedby={`${id}-batch-hint`}
          className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-56"
          value={batchSeconds}
          onChange={(event) => setBatchSeconds(Number(event.target.value))}
        >
          {(WINDOWS.some(({ seconds }) => seconds === batchSeconds)
            ? WINDOWS
            : [
                ...WINDOWS,
                { seconds: batchSeconds, label: `${batchSeconds} seconds` },
              ]
          ).map(({ seconds, label }) => (
            <option key={seconds} value={seconds}>
              {t(label)}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={saving || removing}>
          {t("Save")}
        </Button>
        <Button type="button" size="lg" variant="outline" onClick={onDone}>
          {t("Cancel")}
        </Button>
        {station && (
          <Button
            type="button"
            size="lg"
            variant="ghost"
            className="ml-auto text-destructive"
            disabled={saving || removing}
            onClick={() =>
              void run(
                () => remove({ variables: { id: station.id } }),
                "Station removed"
              )
            }
          >
            {t("Remove station")}
          </Button>
        )}
      </div>
    </form>
  )
}

export function StationSettings({
  open,
  onOpenChange,
  categories,
  items,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: MenuCategory[]
  items: MenuItem[]
}) {
  const { t } = useLanguage()
  const { data, loading, error, refetch } = useQuery(STATIONS, { skip: !open })
  const [editing, setEditing] = useState<Station | "new" | null>(null)
  const stations = data?.stations ?? []
  return (
    <MenuDialog
      wide
      open={open}
      onOpenChange={(next) => {
        if (!next) setEditing(null)
        onOpenChange(next)
      }}
      title={t("Stations")}
      description={t(
        "Send drinks to the bar and food to the kitchen. Each station gets a screen with only its own items."
      )}
    >
      {error && !data ? (
        <ErrorState title="Could not load stations." onRetry={refetch} />
      ) : loading && !data ? (
        <LoadingState label={t("stations")} />
      ) : editing ? (
        <StationForm
          station={editing === "new" ? null : editing}
          stations={stations}
          categories={categories}
          items={items}
          onDone={() => setEditing(null)}
        />
      ) : stations.length === 0 ? (
        <EmptyState
          title="Everything goes to one kitchen screen."
          description="Add your kitchen first, then the bar. The first station makes everything until you say otherwise."
          action={
            <Button size="lg" onClick={() => setEditing("new")}>
              {t("Add station")}
            </Button>
          }
        />
      ) : (
        <>
          <ul className="divide-y divide-border/60">
            {stations.map((station) => (
              <li
                key={station.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {station.name}
                    {station.isDefault && (
                      <StatusBadge>Everything else</StatusBadge>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {[
                      ...categories
                        .filter(({ id }) => station.categoryIds.includes(id))
                        .map(({ name }) => name),
                      ...items
                        .filter(({ id }) => station.menuItemIds.includes(id))
                        .map(({ name }) => name),
                    ].join(", ") || t("No categories chosen")}
                  </p>
                </div>
                <Button variant="outline" onClick={() => setEditing(station)}>
                  {t("Edit")}
                </Button>
              </li>
            ))}
          </ul>
          <Button size="lg" className="mt-4" onClick={() => setEditing("new")}>
            {t("Add station")}
          </Button>
        </>
      )}
    </MenuDialog>
  )
}
