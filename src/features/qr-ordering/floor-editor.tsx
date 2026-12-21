import { useEffect, useRef, useState } from "react"
import type { KeyboardEvent, PointerEvent } from "react"
import { useMutation } from "@apollo/client/react"
import { MinusIcon, PlusIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import {
  FLOOR_GRID,
  MIN_SQUARE,
  NO_AREA,
  areasOf,
  clampPlacement,
  freeSpot,
  overlappingIds,
  resizePlacement,
  sortTables,
} from "./floor-model"
import { FLOOR_TABLES, SAVE_FLOOR_LAYOUT } from "./operations"
import type { FloorPlacement, FloorTable, FloorTableInput } from "./operations"

function draftOf(tables: FloorTable[]): FloorTableInput[] {
  return tables.map(({ id, label, area, placement }) => ({
    id,
    label,
    area,
    // Rebuilt field by field: cached results carry __typename, which the API refuses.
    placement: placement && {
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      shape: placement.shape,
    },
  }))
}

const ARROWS: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

interface Drag {
  id: string
  mode: "move" | "resize"
  startX: number
  startY: number
  square: number
  from: FloorPlacement
}

/** Nothing here is saved until Save is pressed. */
export function FloorEditor({
  tables,
  onDone,
}: {
  tables: FloorTable[]
  onDone: () => void
}) {
  const { t } = useLanguage()
  // Taken once: a live update must not move tables under someone's finger.
  const [original] = useState(() => draftOf(tables))
  const [draft, setDraft] = useState(original)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [chosenArea, setArea] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [save, { loading }] = useMutation(SAVE_FLOOR_LAYOUT, {
    update(cache, { data }) {
      if (data)
        cache.writeQuery({
          query: FLOOR_TABLES,
          data: { floorTables: data.saveFloorLayout },
        })
    },
  })
  const floor = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)

  const changed = draft.filter(
    (table, index) => JSON.stringify(table) !== JSON.stringify(original[index])
  )
  const dirty = changed.length > 0
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const areas = areasOf(draft)
  const area =
    chosenArea !== null && areas.includes(chosenArea) ? chosenArea : areas[0]
  const here = draft.filter((table) => (table.area ?? NO_AREA) === area)
  const placed = here.flatMap((table) =>
    table.placement ? [{ table, spot: table.placement }] : []
  )
  const tray = sortTables(here.filter((table) => !table.placement))
  const clashing = overlappingIds(draft)
  const unnamed = draft.some((table) => !table.label.trim())
  const selected = here.find((table) => table.id === selectedId)
  const areaName = (name: string) => (name === NO_AREA ? t("Main floor") : name)

  function change(id: string, next: Partial<FloorTableInput>) {
    setDraft((current) =>
      current.map((table) => (table.id === id ? { ...table, ...next } : table))
    )
  }

  function placeOnFloor(table: FloorTableInput) {
    change(table.id, { placement: freeSpot(placed.map(({ spot }) => spot)) })
    setSelectedId(table.id)
  }

  function moveToArea(table: FloorTableInput, value: string) {
    const next = value.trim().replace(/\s+/g, " ") || null
    if (next === table.area) return
    const taken = draft.flatMap((other) =>
      other.id !== table.id && other.area === next && other.placement
        ? [other.placement]
        : []
    )
    change(table.id, {
      area: next,
      // Its old spot may already be someone else's in the new area.
      placement: table.placement && {
        ...freeSpot(taken),
        shape: table.placement.shape,
      },
    })
    setArea(next ?? NO_AREA)
  }

  function startDrag(
    event: PointerEvent<HTMLElement>,
    table: FloorTableInput,
    mode: Drag["mode"]
  ) {
    event.stopPropagation()
    if (!table.placement || !floor.current || event.button > 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setSelectedId(table.id)
    drag.current = {
      id: table.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      square:
        floor.current.getBoundingClientRect().width / FLOOR_GRID.columns || 1,
      from: table.placement,
    }
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const active = drag.current
    if (!active) return
    const across = Math.round((event.clientX - active.startX) / active.square)
    const down = Math.round((event.clientY - active.startY) / active.square)
    const { from } = active
    change(active.id, {
      placement:
        active.mode === "move"
          ? clampPlacement({ ...from, x: from.x + across, y: from.y + down })
          : resizePlacement(from, from.width + across, from.height + down),
    })
  }

  function endDrag() {
    drag.current = null
  }

  function onKey(event: KeyboardEvent, table: FloorTableInput) {
    const spot = table.placement
    if (!spot) return
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault()
      change(table.id, { placement: null })
      return
    }
    const step = ARROWS[event.key]
    if (!step) return
    event.preventDefault()
    setSelectedId(table.id)
    change(table.id, {
      placement: event.shiftKey
        ? resizePlacement(spot, spot.width + step[0], spot.height + step[1])
        : clampPlacement({ ...spot, x: spot.x + step[0], y: spot.y + step[1] }),
    })
  }

  async function submit() {
    if (!dirty) return onDone()
    try {
      await save({ variables: { tables: changed } })
      toast({ title: t("Floor plan saved"), status: "success" })
      onDone()
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not save the floor plan."),
        status: "error",
      })
    }
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* One line for both, so a warning never moves the grid mid-drag. */}
        {clashing.size > 0 ? (
          <p role="alert" className="text-sm text-destructive">
            {t("Some tables overlap. Move them apart to save:")}{" "}
            {sortTables(draft.filter((table) => clashing.has(table.id)))
              .map((table) =>
                table.area ? `${table.label} (${table.area})` : table.label
              )
              .join(", ")}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("Drag tables into place. Pull the corner to resize.")}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {leaving ? (
            <>
              <span className="text-sm">{t("Discard your changes?")}</span>
              <Button variant="ghost" onClick={() => setLeaving(false)}>
                {t("Keep editing")}
              </Button>
              <Button variant="destructive" onClick={onDone}>
                {t("Discard")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => (dirty ? setLeaving(true) : onDone())}
              >
                {t("Cancel")}
              </Button>
              <Button
                disabled={loading || clashing.size > 0 || unnamed}
                onClick={() => void submit()}
              >
                {t("Save floor plan")}
              </Button>
            </>
          )}
        </div>
      </div>
      {areas.length > 1 && (
        <div className="mt-3">
          <MobileTabs
            label={t("Areas")}
            value={area}
            onChange={setArea}
            items={areas.map((name) => ({ id: name, label: areaName(name) }))}
          />
        </div>
      )}
      <section
        aria-label={t("Tables to place")}
        className="mt-3 flex flex-wrap items-center gap-2 text-sm"
      >
        {tray.length === 0 ? (
          <p className="text-muted-foreground">
            {t("Every table in this area is on the floor.")}
          </p>
        ) : (
          <>
            <h2 className="font-semibold">{t("Tables to place")}</h2>
            {tray.map((table) => (
              <Button
                key={table.id}
                variant="outline"
                onClick={() => placeOnFloor(table)}
              >
                <PlusIcon />
                {table.label}
              </Button>
            ))}
          </>
        )}
      </section>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="content-region overflow-x-auto rounded-md p-3">
          <div
            ref={floor}
            role="group"
            aria-label={`${t("Floor plan")}: ${areaName(area)}`}
            onPointerDown={() => setSelectedId(null)}
            className="relative mx-auto rounded-md border-r border-b border-border/60"
            style={{
              minWidth: FLOOR_GRID.columns * MIN_SQUARE,
              aspectRatio: `${FLOOR_GRID.columns} / ${FLOOR_GRID.rows}`,
              backgroundImage:
                "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
              backgroundSize: `calc(100% / ${FLOOR_GRID.columns}) calc(100% / ${FLOOR_GRID.rows})`,
            }}
          >
            {placed.map(({ table, spot }) => {
              const active = table.id === selectedId
              return (
                <div
                  key={table.id}
                  className={`absolute p-0.5 ${active ? "z-10" : ""}`}
                  style={{
                    left: `${(spot.x / FLOOR_GRID.columns) * 100}%`,
                    top: `${(spot.y / FLOOR_GRID.rows) * 100}%`,
                    width: `${(spot.width / FLOOR_GRID.columns) * 100}%`,
                    height: `${(spot.height / FLOOR_GRID.rows) * 100}%`,
                  }}
                >
                  <button
                    type="button"
                    aria-pressed={active}
                    aria-label={`${table.label}. ${t("Arrow keys move it, Shift and arrow keys resize it, Delete takes it off the floor.")}`}
                    onPointerDown={(event) => startDrag(event, table, "move")}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onClick={() => setSelectedId(table.id)}
                    onKeyDown={(event) => onKey(event, table)}
                    className={`flex size-full cursor-grab touch-none items-center justify-center overflow-hidden border-2 bg-card px-1 text-xs font-semibold select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing sm:text-sm ${spot.shape === "ROUND" ? "rounded-full" : "rounded-xl"} ${clashing.has(table.id) ? "border-destructive" : active ? "border-primary" : "border-foreground/30"}`}
                  >
                    <span className="truncate">{table.label}</span>
                  </button>
                  {active && (
                    <span
                      data-resize={table.id}
                      aria-hidden="true"
                      onPointerDown={(event) =>
                        startDrag(event, table, "resize")
                      }
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className="absolute -right-3 -bottom-3 flex size-8 cursor-nwse-resize touch-none items-center justify-center"
                    >
                      <span className="size-4 rounded-full border-2 border-background bg-primary" />
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="grid content-start gap-4">
          {selected ? (
            <Inspector
              key={selected.id}
              table={selected}
              areas={areas.filter((name) => name !== NO_AREA)}
              onChange={(next) => change(selected.id, next)}
              onArea={(value) => moveToArea(selected, value)}
            />
          ) : (
            <p className="rounded-md border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
              {t(
                "Choose a table to rename, resize or move it to another area."
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function Inspector({
  table,
  areas,
  onChange,
  onArea,
}: {
  table: FloorTableInput
  areas: string[]
  onChange: (next: Partial<FloorTableInput>) => void
  onArea: (value: string) => void
}) {
  const { t } = useLanguage()
  const [area, setArea] = useState(table.area ?? "")
  const spot = table.placement
  return (
    <section
      aria-label={table.label}
      className="grid gap-3 rounded-md border border-border/70 p-4"
    >
      <label className="grid gap-1 text-sm font-medium">
        {t("Name")}
        <Input
          value={table.label}
          maxLength={60}
          aria-invalid={!table.label.trim()}
          onChange={(event) => onChange({ label: event.target.value })}
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        {t("Area")}
        <Input
          value={area}
          maxLength={60}
          list="floor-areas"
          placeholder={t("Main floor")}
          onChange={(event) => setArea(event.target.value)}
          onBlur={() => onArea(area)}
          onKeyDown={(event) => event.key === "Enter" && onArea(area)}
        />
        <datalist id="floor-areas">
          {areas.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
      {spot && (
        <>
          <div
            role="group"
            aria-label={t("Shape")}
            className="grid grid-cols-2 gap-2"
          >
            {(["SQUARE", "ROUND"] as const).map((shape) => (
              <Button
                key={shape}
                variant={spot.shape === shape ? "default" : "outline"}
                aria-pressed={spot.shape === shape}
                onClick={() => onChange({ placement: { ...spot, shape } })}
              >
                {shape === "ROUND" ? t("Round") : t("Square")}
              </Button>
            ))}
          </div>
          <Stepper
            label={t("Width")}
            value={spot.width}
            onChange={(width) =>
              onChange({ placement: resizePlacement(spot, width, spot.height) })
            }
          />
          <Stepper
            label={t("Height")}
            value={spot.height}
            onChange={(height) =>
              onChange({ placement: resizePlacement(spot, spot.width, height) })
            }
          />
          <Button
            variant="outline"
            onClick={() => onChange({ placement: null })}
          >
            {t("Take off the floor")}
          </Button>
        </>
      )}
    </section>
  )
}

function Stepper({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  const { t } = useLanguage()
  return (
    <div className="flex items-center justify-between gap-2 text-sm font-medium">
      {label}
      <span className="flex items-center gap-2">
        <Button
          size="icon"
          variant="outline"
          aria-label={`${label}: ${t("smaller")}`}
          disabled={value <= FLOOR_GRID.minSize}
          onClick={() => onChange(value - 1)}
        >
          <MinusIcon />
        </Button>
        <span className="w-5 text-center tabular-nums">{value}</span>
        <Button
          size="icon"
          variant="outline"
          aria-label={`${label}: ${t("bigger")}`}
          disabled={value >= FLOOR_GRID.maxSize}
          onClick={() => onChange(value + 1)}
        >
          <PlusIcon />
        </Button>
      </span>
    </div>
  )
}
