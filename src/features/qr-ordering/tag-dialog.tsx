import { useEffect, useRef, useState } from "react"
import { CopyIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import {
  canLockTags,
  canWriteTags,
  lockTag,
  tagProblem,
  tagUrl,
  writeTag,
} from "./nfc"
import type { OrderPoint } from "./operations"

type Step =
  "START" | "WRITING" | "WRITTEN" | "CONFIRM_LOCK" | "LOCKING" | "LOCKED"

/** Writes a table's link on an NFC tag, for guests who tap instead of scan. */
export function TagDialog({
  point,
  onClose,
}: {
  point: OrderPoint
  onClose: () => void
}) {
  const { t } = useLanguage()
  const [step, setStep] = useState<Step>("START")
  const [problem, setProblem] = useState<string | null>(null)
  const waiting = useRef<AbortController | null>(null)
  // Closing must stop the wait, or the next tag to come near would be written.
  useEffect(() => () => waiting.current?.abort(), [])

  async function touch(
    during: Step,
    after: Step,
    failed: Step,
    act: (signal: AbortSignal) => Promise<void>
  ) {
    const controller = new AbortController()
    waiting.current = controller
    setProblem(null)
    setStep(during)
    try {
      await act(controller.signal)
      if (!controller.signal.aborted) setStep(after)
    } catch (error) {
      if (controller.signal.aborted) return
      setProblem(tagProblem(error))
      setStep(failed)
    }
  }
  const write = () =>
    touch("WRITING", "WRITTEN", "START", (signal) =>
      writeTag(point.url, signal)
    )
  const lock = () => touch("LOCKING", "LOCKED", "WRITTEN", lockTag)
  function stop(back: Step) {
    waiting.current?.abort()
    setStep(back)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(tagUrl(point.url))
      toast({ title: t("Tag link copied"), status: "success" })
    } catch {
      toast({ title: t("Could not copy the link"), status: "error" })
    }
  }

  const writable = canWriteTags()
  return (
    <MenuDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${t("NFC tag for")} ${point.label}`}
      description={t(
        "Guests hold their phone to the tag and the same menu opens as with the QR code."
      )}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {step === "WRITING" || step === "LOCKING" ? (
            <Button
              variant="outline"
              onClick={() => stop(step === "WRITING" ? "START" : "WRITTEN")}
            >
              {t("Stop")}
            </Button>
          ) : step === "CONFIRM_LOCK" ? (
            <>
              <Button variant="outline" onClick={() => setStep("WRITTEN")}>
                {t("Don't lock")}
              </Button>
              <Button variant="destructive" onClick={() => void lock()}>
                {t("Lock it for good")}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>
                {t(step === "START" ? "Close" : "Done")}
              </Button>
              {writable && step === "START" ? (
                <Button onClick={() => void write()}>{t("Write tag")}</Button>
              ) : null}
              {step === "WRITTEN" && canLockTags() ? (
                <Button onClick={() => setStep("CONFIRM_LOCK")}>
                  {t("Lock tag")}
                </Button>
              ) : null}
            </>
          )}
        </div>
      }
    >
      <div className="grid gap-3 text-sm">
        <p role="status" className="font-medium">
          {step === "WRITING"
            ? t("Hold the tag against the back of this phone…")
            : step === "WRITTEN"
              ? t("Written. Test it with a guest's phone, then lock it.")
              : step === "CONFIRM_LOCK"
                ? t("Lock this tag? This can't be undone.")
                : step === "LOCKING"
                  ? t("Hold the same tag against the phone again…")
                  : step === "LOCKED"
                    ? t("Locked. Nobody can change this tag now.")
                    : writable
                      ? t("Have a blank tag ready, then press Write tag.")
                      : t(
                          "This device can't write tags. Use Chrome on an Android phone, or copy this link into a tag-writing app."
                        )}
        </p>
        {problem ? (
          <p role="alert" className="text-destructive">
            {t(problem)}
          </p>
        ) : null}
        {step === "CONFIRM_LOCK" ? (
          <p className="text-muted-foreground">
            {t(
              "A locked tag keeps this link for ever. If you make a new code for this table later, the tag stops working and has to be replaced. Any tag you hold to the phone next is locked, so use the right one."
            )}
          </p>
        ) : null}
        {step === "WRITTEN" ? (
          <p className="text-muted-foreground">
            {t(
              canLockTags()
                ? "Until it is locked, anyone with a phone could change where it leads."
                : "This phone can't lock tags. Lock it with a tag-writing app, or anyone with a phone could change where it leads."
            )}
          </p>
        ) : null}
        {step === "START" ? (
          <>
            <div className="flex min-w-0 items-center gap-2 rounded-md bg-muted/60 p-2">
              <span className="min-w-0 flex-1 truncate font-mono text-xs">
                {tagUrl(point.url)}
              </span>
              <Button size="sm" variant="outline" onClick={() => void copy()}>
                <CopyIcon />
                {t("Copy tag link")}
              </Button>
            </div>
            <ul className="grid list-disc gap-1.5 pl-5 text-xs leading-5 text-muted-foreground">
              <li>
                {t(
                  "Use NTAG213 or NTAG215 tags. On a metal table, use tags made for metal."
                )}
              </li>
              <li>
                {t(
                  "Moving a stand to another table: swap the codes here. The tag moves with its stand, so don't rewrite it."
                )}
              </li>
              <li>
                {t(
                  "Making a new code: the old tag stops working. Write it again, or replace it if it is locked."
                )}
              </li>
            </ul>
          </>
        ) : null}
      </div>
    </MenuDialog>
  )
}
