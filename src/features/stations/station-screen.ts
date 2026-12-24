import { useEffect, useSyncExternalStore } from "react"
import { useMutation } from "@apollo/client/react"

import { STATION_SCREEN_SEEN } from "./model"

const KEY = "pos.station-screen"
const REPORT_EVERY = 30_000
const listeners = new Set<() => void>()

/** Which station this device shows. Kept on the device, like the alarm. */
export function setScreenStation(id: string | null) {
  if (id) localStorage.setItem(KEY, id)
  else localStorage.removeItem(KEY)
  listeners.forEach((listener) => listener())
}

export function useScreenStation() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => localStorage.getItem(KEY)
  )
}

/**
 * Tells the API this station has a screen open, so staff hear about it when
 * the screen goes quiet. Leaving the screen on purpose says so.
 */
export function useReportScreen(stationId: string | null) {
  const [report] = useMutation(STATION_SCREEN_SEEN)
  useEffect(() => {
    if (!stationId) return
    const send = (open: boolean) =>
      void report({ variables: { stationId, open } }).catch(() => undefined)
    send(true)
    const timer = window.setInterval(() => send(true), REPORT_EVERY)
    return () => {
      window.clearInterval(timer)
      send(false)
    }
  }, [report, stationId])
}
