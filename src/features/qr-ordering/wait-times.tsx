import { useEffect } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { POLL_INTERVAL } from "@/lib/polling"
import { StationOrdering } from "./station-ordering"
import { SET_WAIT_TIME, WAIT_TIMES } from "./operations"
import type { WaitTime } from "./operations"

const PRESETS = [
  { label: "Automatic", minutes: null },
  { label: "Quiet", minutes: 10 },
  { label: "Busy", minutes: 25 },
  { label: "Very busy", minutes: 45 },
]

/** One tap tells guests how long the bar or the kitchen takes right now. */
export function WaitTimes({
  changes,
  canLimit,
}: {
  changes: number
  /** Limits are a setting; pausing is for anyone on the floor. */
  canLimit: boolean
}) {
  const { t } = useLanguage()
  const { data, refetch } = useQuery(WAIT_TIMES, {
    pollInterval: POLL_INTERVAL.WATCHED,
  })
  useEffect(() => {
    if (changes > 0) refetch().catch(() => undefined)
  }, [changes, refetch])
  const waits = data?.waitTimes ?? []
  if (waits.length === 0) return null
  return (
    <section
      aria-labelledby="waits-heading"
      className="content-region mt-4 rounded-md p-4"
    >
      <h2 id="waits-heading" className="text-base font-semibold">
        {t("Waits and phone orders")}
      </h2>
      <ul className="mt-3 grid gap-4">
        {waits.map((wait) => (
          <WaitRow
            key={wait.stationId ?? "all"}
            wait={wait}
            canLimit={canLimit}
          />
        ))}
      </ul>
    </section>
  )
}

function WaitRow({ wait, canLimit }: { wait: WaitTime; canLimit: boolean }) {
  const { t } = useLanguage()
  const [save, { loading }] = useMutation(SET_WAIT_TIME, {
    update: (cache, { data }) => {
      if (data)
        cache.writeQuery({
          query: WAIT_TIMES,
          data: { waitTimes: data.setWaitTime },
        })
    },
  })
  const name = wait.name ?? t("All orders")

  async function choose(minutes: number | null) {
    try {
      await save({ variables: { stationId: wait.stationId, minutes } })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not change the wait time."),
        status: "error",
      })
    }
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {wait.minutes === null
            ? t("No wait shown. Add preparation times to your menu.")
            : `${t("About")} ${wait.minutes} min`}
          {wait.until
            ? ` · ${t("until")} ${new Date(wait.until).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })}`
            : null}
        </p>
      </div>
      <div
        role="group"
        aria-label={`${t("Wait time")}, ${name}`}
        className="flex flex-wrap gap-1 rounded-lg border border-border/70 bg-muted/50 p-1"
      >
        {PRESETS.map(({ label, minutes }) => (
          <button
            key={label}
            type="button"
            disabled={loading}
            aria-pressed={wait.setMinutes === minutes}
            onClick={() => void choose(minutes)}
            className="h-10 rounded-md px-3 text-sm font-semibold text-muted-foreground transition-[background-color,color,box-shadow] focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60 aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
          >
            {t(label)}
            {minutes === null ? null : ` · ${minutes} min`}
          </button>
        ))}
      </div>
      <StationOrdering station={wait} name={name} canLimit={canLimit} />
    </li>
  )
}
