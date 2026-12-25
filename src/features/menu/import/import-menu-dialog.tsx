import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useQuery } from "@apollo/client/react"
import {
  DownloadSimpleIcon,
  SpinnerGapIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { CATEGORY_LIST_ID, DraftCard } from "@/features/menu/import/draft-card"
import {
  MENU_IMPORT_SETTINGS,
  acceptedFiles,
  readMenuFile,
  reviewDrafts,
  saveMenuItems,
  toDrafts,
} from "@/features/menu/import/model"
import type {
  DraftItem,
  MenuImportSettingsData,
} from "@/features/menu/import/model"
import { useLeaveGuard } from "@/features/menu/import/use-leave-guard"
import { mutationMessage } from "@/features/menu/model"
import type {
  MenuCategory,
  MenuItem,
  ModifierGroup,
} from "@/features/menu/model"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"

/** Render only while open, so each import starts fresh. */
export function ImportMenuDialog({
  categories,
  items,
  groups,
  onClose,
  onImported,
}: {
  categories: MenuCategory[]
  items: MenuItem[]
  groups: ModifierGroup[]
  onClose: () => void
  onImported: () => void
}) {
  const { t } = useLanguage()
  const settings = useQuery<MenuImportSettingsData>(MENU_IMPORT_SETTINGS)
  const pdfAndPhoto = settings.data?.menuImportSettings.pdfAndPhoto ?? false
  const [saving, setSaving] = useState(false)
  const [drafts, setDrafts] = useState<DraftItem[] | null>(null)
  const [notes, setNotes] = useState<string[]>([])
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [onlyErrors, setOnlyErrors] = useState(false)
  /** What the reviewer asked for that would throw the review away. */
  const [leaving, setLeaving] = useState<"close" | "another-file" | null>(null)
  const [jump, setJump] = useState({ key: "", count: 0 })
  const fileInput = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  const reviews = useMemo(
    () =>
      reviewDrafts(drafts ?? [], {
        menuCategories: categories,
        menuItems: items,
        modifierGroups: groups,
      }),
    [drafts, categories, items, groups]
  )
  const wrong = reviews.filter((review) => review.errors.length > 0).length
  const updates = reviews.filter((review) => review.match).length
  const showErrorsOnly = onlyErrors && wrong > 0

  const change = useCallback((key: string, next: Partial<DraftItem>) => {
    setDrafts(
      (current) =>
        current?.map((draft) =>
          draft.key === key ? { ...draft, ...next } : draft
        ) ?? null
    )
  }, [])
  const remove = useCallback((key: string) => {
    setDrafts(
      (current) => current?.filter((draft) => draft.key !== key) ?? null
    )
  }, [])

  const hasDrafts = Boolean(drafts?.length)
  const release = useLeaveGuard(hasDrafts, () => {
    if (!saving) setLeaving("close")
  })

  function jumpTo(index: number) {
    const key = drafts?.[index]?.key
    if (key) setJump(({ count }) => ({ key, count: count + 1 }))
  }

  async function read(file: File) {
    const controller = new AbortController()
    request.current = controller
    setReading(true)
    setError(null)
    try {
      const proposal = await readMenuFile(file, controller.signal)
      if (controller.signal.aborted) return
      setDrafts(toDrafts(proposal))
      setNotes(proposal.notes)
    } catch (readError) {
      if (controller.signal.aborted) return
      setError(
        mutationMessage(readError, "The menu couldn’t be read. Try again.")
      )
    } finally {
      if (!controller.signal.aborted) setReading(false)
    }
  }

  async function save() {
    if (!drafts || drafts.length === 0 || wrong > 0) return
    setError(null)
    setSaving(true)
    try {
      const result = await saveMenuItems(drafts)
      toast({
        title: t("Menu imported"),
        description: `${t("Added:")} ${result.created} · ${t("Updated:")} ${result.updated} · ${t("Unchanged:")} ${result.unchanged}`,
        status: "success",
      })
      release(onImported)
    } catch (saveError) {
      const message = mutationMessage(
        saveError,
        "The menu could not be saved. Try again."
      )
      setError(message)
      setSaving(false)
      const item = /^Item (\d+):/.exec(message)
      if (item) {
        setOnlyErrors(false)
        jumpTo(Number(item[1]) - 1)
      }
    }
  }

  function startAgain() {
    setDrafts(null)
    setNotes([])
    setError(null)
    setOnlyErrors(false)
    setLeaving(null)
  }

  function requestClose() {
    if (saving) return
    if (hasDrafts) setLeaving("close")
    else release(onClose)
  }

  const footer = leaving ? (
    <div className="flex flex-wrap items-center justify-end gap-2" role="alert">
      <p className="mr-auto text-sm">
        {t("Leave without saving? Your changes will be lost.")}
      </p>
      <Button variant="outline" onClick={() => setLeaving(null)}>
        {t("Keep reviewing")}
      </Button>
      <Button
        variant="destructive"
        onClick={() => release(leaving === "close" ? onClose : startAgain)}
      >
        {t("Discard import")}
      </Button>
    </div>
  ) : drafts ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
        {t("New items:")} {drafts.length - updates} · {t("Updates:")} {updates}
        {wrong > 0 && (
          <span className="text-destructive">
            {" "}
            · {t("To fix:")} {wrong}
          </span>
        )}
      </p>
      {wrong > 0 && (
        <Button
          variant="outline"
          onClick={() =>
            jumpTo(reviews.findIndex((review) => review.errors.length > 0))
          }
        >
          {t("Go to the first problem")}
        </Button>
      )}
      <Button
        variant="outline"
        disabled={saving}
        onClick={() =>
          hasDrafts ? setLeaving("another-file") : release(startAgain)
        }
      >
        {t("Choose another file")}
      </Button>
      <Button
        disabled={saving || wrong > 0 || drafts.length === 0}
        onClick={() => void save()}
      >
        {saving ? t("Saving…") : t("Save to menu")}
      </Button>
    </div>
  ) : undefined

  return (
    <MenuDialog
      open
      wide
      onOpenChange={(open) => {
        if (!open) requestClose()
      }}
      title={t("Import a menu")}
      description={
        drafts
          ? t(
              "Check every item. Nothing is saved until you choose Save to menu."
            )
          : t("Upload your menu, then check it before anything is saved.")
      }
      footer={footer}
    >
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <WarningCircleIcon className="mt-0.5 size-4 shrink-0" weight="fill" />
          {error}
        </div>
      )}
      {drafts ? (
        <>
          {notes.map((note) => (
            <p key={note} className="mb-3 text-sm text-muted-foreground">
              {note}
            </p>
          ))}
          <p className="mb-3 text-sm text-muted-foreground">
            {t(
              "Items already on your menu are updated, not added twice. Items not listed here stay as they are."
            )}
          </p>
          {wrong > 0 && (
            <Button
              className="mb-3"
              variant="outline"
              size="sm"
              aria-pressed={showErrorsOnly}
              onClick={() => setOnlyErrors(!showErrorsOnly)}
            >
              {showErrorsOnly
                ? t("Show all items")
                : t("Show only items to fix")}
            </Button>
          )}
          <datalist id={CATEGORY_LIST_ID}>
            {categories.map((category) => (
              <option key={category.id} value={category.name} />
            ))}
          </datalist>
          <ul className="space-y-3">
            {drafts.map((draft, index) => {
              const review = reviews[index]
              if (showErrorsOnly && review.errors.length === 0) return null
              return (
                <DraftCard
                  key={draft.key}
                  number={index + 1}
                  jump={jump.key === draft.key ? jump.count : 0}
                  draft={draft}
                  errors={review.errors.join("\n")}
                  matchPrice={review.match?.price ?? null}
                  matchCategory={review.match?.category ?? null}
                  unavailable={review.match?.unavailable ?? false}
                  switchedOff={review.switchedOff.join("\n")}
                  newCategory={review.newCategory}
                  onChange={change}
                  onRemove={remove}
                />
              )
            })}
          </ul>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-8 text-center">
            {reading ? (
              <>
                <SpinnerGapIcon className="size-7 animate-spin text-muted-foreground" />
                <p role="status" className="text-sm">
                  {t(
                    "Reading your menu. A long PDF or photo can take a few minutes."
                  )}
                </p>
              </>
            ) : (
              <>
                <UploadSimpleIcon className="size-7 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {pdfAndPhoto
                    ? t(
                        "A CSV or Excel sheet, a PDF, or a clear photo of a printed menu."
                      )
                    : t("A CSV or Excel (.xlsx) sheet.")}
                </p>
                <Button onClick={() => fileInput.current?.click()}>
                  {t("Choose a file")}
                </Button>
                {pdfAndPhoto && (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "PDFs and photos are sent to Anthropic, an outside AI company, to be read. Spreadsheets are not."
                    )}
                  </p>
                )}
              </>
            )}
            <input
              ref={fileInput}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-label={t("Menu file")}
              accept={acceptedFiles(pdfAndPhoto)}
              disabled={reading}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void read(file)
                event.currentTarget.value = ""
              }}
            />
          </div>
          {settings.data && !pdfAndPhoto && (
            <p className="text-sm text-muted-foreground">
              {t(
                "Reading PDFs and photos isn’t set up yet, so use a spreadsheet for now."
              )}
            </p>
          )}
          <a
            href="/menu-import-template.csv"
            download
            className="inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4"
          >
            <DownloadSimpleIcon className="size-4" />
            {t("Download the spreadsheet template")}
          </a>
          <p className="text-xs text-muted-foreground">
            {t(
              "In the Options column, write choices like this: Size (choose 1): Regular, Large +15; Extras (up to 3): Egg +5, Chicken +20"
            )}
          </p>
        </div>
      )}
    </MenuDialog>
  )
}
