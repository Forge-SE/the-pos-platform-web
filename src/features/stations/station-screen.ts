import { useEffect, useRef, useSyncExternalStore } from "react"
import { useMutation } from "@apollo/client/react"

import { errorCode } from "@/features/orders/kitchen-flow"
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

const CUPS_KEY = "pos.station-cups"

/** Whether this device shows large names and options, for a barista. */
export function savedCupView() {
  return localStorage.getItem(CUPS_KEY) === "1"
}

export function saveCupView(on: boolean) {
  if (on) localStorage.setItem(CUPS_KEY, "1")
  else localStorage.removeItem(CUPS_KEY)
}

/**
 * Tells the API this station has a screen open, so staff hear about it when
 * the screen goes quiet. Leaving the screen on purpose says so. `onMissing`
 * runs when the station no longer exists.
 */
export function useReportScreen(
  stationId: string | null,
  onMissing: () => unknown
) {
  const [report] = useMutation(STATION_SCREEN_SEEN)
  const latestOnMissing = useRef(onMissing)
  useEffect(() => {
    latestOnMissing.current = onMissing
  })
  useEffect(() => {
    if (!stationId) return
    const send = (open: boolean) =>
      void report({ variables: { stationId, open } }).catch((error) => {
        if (open && errorCode(error) === "NOT_FOUND") latestOnMissing.current()
      })
    send(true)
    const timer = window.setInterval(() => send(true), REPORT_EVERY)
    return () => {
      window.clearInterval(timer)
      send(false)
    }
  }, [report, stationId])
}
