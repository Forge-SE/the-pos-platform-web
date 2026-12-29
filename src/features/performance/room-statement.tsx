import { useState } from "react"
import { useQuery } from "@apollo/client/react"
import { Dialog } from "@base-ui/react/dialog"
import { DownloadSimpleIcon, XIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { AdaptiveDialogPopup } from "@/components/mobile/adaptive-dialog-popup"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatPesewas } from "@/features/qr-ordering/labels"
import {
  ORDER_POINTS,
  ROOM_CHARGE_STATEMENT,
} from "@/features/qr-ordering/operations"
import { downloadCsv } from "@/lib/download-csv"

/** What the hotel should bill to rooms for a day. Only for a restaurant with room codes. */
export function RoomStatement() {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const points = useQuery(ORDER_POINTS).data?.orderPoints ?? []
  if (!points.some((point) => point.kind === "ROOM")) return null
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t("Room charges")}
      </Button>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="motion-backdrop fixed inset-0 z-50 bg-black/40" />
          <AdaptiveDialogPopup
            mobileClassName="px-5"
            className="fixed top-1/2 left-1/2 z-50 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-5 text-card-foreground shadow-xl outline-none sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-lg font-semibold">
                  {t("Room charges")}
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  {t(
                    "What the hotel bills to rooms for one business day. This money is not in your takings."
                  )}
                </Dialog.Description>
              </div>
              <Dialog.Close
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("Close")}
                  />
                }
              >
                <XIcon aria-hidden />
              </Dialog.Close>
            </div>
            <Statement />
          </AdaptiveDialogPopup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}

function Statement() {
  const { t, locale } = useLanguage()
  // Null asks for today, which the restaurant's own closing time decides.
  const [date, setDate] = useState<string | null>(null)
  const { data, loading, error } = useQuery(ROOM_CHARGE_STATEMENT, {
    variables: { date },
    fetchPolicy: "no-cache",
  })
  const statement = data?.roomChargeStatement
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium">{t("Business day")}</span>
          <Input
            type="date"
            value={date ?? statement?.date ?? ""}
            onChange={(event) => setDate(event.target.value || null)}
            className="w-44"
          />
        </label>
        <Button
          variant="outline"
          disabled={!statement}
          onClick={() =>
            statement &&
            downloadCsv(`room-charges-${statement.date}.csv`, statement.csv)
          }
        >
          <DownloadSimpleIcon aria-hidden="true" data-icon="inline-start" />
          {t("Download statement")}
        </Button>
      </div>
      {loading && !statement ? (
        <p role="status" className="mt-5 text-sm">
          {t("Loading…")}
        </p>
      ) : error || !statement ? (
        <p role="alert" className="mt-5 text-sm text-destructive">
          {t("Could not load the room charges.")}
        </p>
      ) : statement.lines.length === 0 ? (
        <p className="mt-5 text-sm text-muted-foreground">
          {t("Nothing was charged to rooms on this day.")}
        </p>
      ) : (
        <>
          <ul className="mt-4 max-h-[45dvh] divide-y divide-border/70 overflow-y-auto text-sm">
            {statement.lines.map((line) => (
              <li key={line.id} className="flex justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block font-medium">
                    {t("Room")} {line.roomNumber} ·{" "}
                    <span className="ph-mask">{line.guestName}</span>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {line.ticketNumber} ·{" "}
                    {new Date(line.at).toLocaleTimeString(locale, {
                      hour: "numeric",
                      minute: "2-digit",
                      timeZone: "Africa/Accra",
                    })}
                    {line.kind === "REFUND" && ` · ${t("Refund")}`}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatPesewas(line.amount)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-border/70 pt-3 text-sm font-semibold">
            <span>{t("Total to bill to rooms")}</span>
            <span className="tabular-nums">
              {formatPesewas(statement.total)}
            </span>
          </p>
        </>
      )}
    </div>
  )
}
