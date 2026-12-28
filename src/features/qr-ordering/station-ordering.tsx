import { useMutation } from "@apollo/client/react"
import type { ApolloCache } from "@apollo/client"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import {
  SET_STATION_LIMIT,
  SET_STATION_ORDERING,
  WAIT_TIMES,
} from "./operations"
import type { WaitTime } from "./operations"

const LIMITS = [5, 10, 15, 20, 30, 50]

const keep = (cache: ApolloCache, waitTimes: WaitTime[] | undefined) => {
  if (waitTimes) cache.writeQuery({ query: WAIT_TIMES, data: { waitTimes } })
}

/** Stops or limits phone orders for one station. The till is never stopped. */
export function StationOrdering({
  station,
  name,
  canLimit,
}: {
  station: WaitTime
  name: string
  canLimit: boolean
}) {
  const { t } = useLanguage()
  const [savePause, pausing] = useMutation(SET_STATION_ORDERING, {
    update: (cache, { data }) => keep(cache, data?.setStationOrdering),
  })
  const [saveLimit, limiting] = useMutation(SET_STATION_LIMIT, {
    update: (cache, { data }) => keep(cache, data?.setStationLimit),
  })
  const { stationId, orderLimit, limitPauses, paused } = station
  const limits = [...new Set([...LIMITS, ...(orderLimit ? [orderLimit] : [])])]
  const failed = (error: unknown) =>
    toast({
      title: mutationMessage(error, "Could not change phone ordering."),
      status: "error",
    })

  async function togglePause() {
    try {
      await savePause({ variables: { stationId, paused: !paused } })
      if (paused === "LIMIT")
        toast({ title: t("Resumed. The limit is ignored for 30 minutes.") })
    } catch (error) {
      failed(error)
    }
  }
  const setLimit = (limit: number | null, pauses: boolean) =>
    saveLimit({ variables: { stationId, limit, pauses } }).catch(failed)

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
      <p
        className={
          paused
            ? "text-sm font-medium text-amber-800 dark:text-amber-200"
            : "text-sm text-muted-foreground"
        }
        aria-live="polite"
      >
        {paused === "STAFF"
          ? t("Paused by staff. Guests can’t order from here.")
          : paused === "LIMIT"
            ? t("Paused: at its limit of open phone orders.")
            : t("Taking phone orders")}
        {" · "}
        {station.openGuestOrders}
        {orderLimit ? ` / ${orderLimit}` : ""} {t("open now")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {canLimit ? (
          <Select
            value={String(orderLimit ?? 0)}
            disabled={limiting.loading}
            onValueChange={(value) =>
              void setLimit(Number(value) || null, limitPauses)
            }
          >
            <SelectTrigger
              className="w-32"
              aria-label={`${t("Limit of open phone orders")}, ${name}`}
            >
              <SelectValue>
                {(value) => (Number(value) ? `Max ${value}` : t("No limit"))}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">{t("No limit")}</SelectItem>
              {limits
                .sort((a, b) => a - b)
                .map((limit) => (
                  <SelectItem key={limit} value={String(limit)}>
                    Max {limit}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        ) : null}
        {canLimit && orderLimit ? (
          <Select
            value={limitPauses ? "pause" : "wait"}
            disabled={limiting.loading}
            onValueChange={(value) =>
              void setLimit(orderLimit, value === "pause")
            }
          >
            <SelectTrigger
              className="w-48"
              aria-label={`${t("At the limit")}, ${name}`}
            >
              <SelectValue>
                {(value) =>
                  value === "pause"
                    ? t("Pause new orders")
                    : t("Show a longer wait")
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pause">{t("Pause new orders")}</SelectItem>
              <SelectItem value="wait">{t("Show a longer wait")}</SelectItem>
            </SelectContent>
          </Select>
        ) : null}
        <Button
          variant={paused ? "default" : "outline"}
          disabled={pausing.loading}
          onClick={() => void togglePause()}
          aria-label={`${t(paused ? "Resume phone orders" : "Pause phone orders")}, ${name}`}
        >
          {t(paused ? "Resume phone orders" : "Pause phone orders")}
        </Button>
      </div>
    </div>
  )
}
