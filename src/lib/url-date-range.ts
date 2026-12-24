import { isSameDay } from "date-fns"

import { defaultPresets } from "@/components/date-range-picker"
import type { DateRange } from "@/components/date-range-picker"
import { useUrlState } from "@/lib/url-state"

/** Whole days. `to` is the start of the day after the last one. */
function rangeBounds(range: DateRange | undefined) {
  if (!range?.from) return { from: null, to: null }
  const start = new Date(range.from)
  start.setHours(0, 0, 0, 0)
  const finish = new Date(range.to ?? range.from)
  finish.setHours(0, 0, 0, 0)
  finish.setDate(finish.getDate() + 1)
  return { from: start.toISOString(), to: finish.toISOString() }
}

/** A date range kept in the URL as `<key>Range`, `<key>From` and `<key>To`. */
export function useUrlDateRange(key: string, onChanged: () => void) {
  const [rangeParam, setRangeParam] = useUrlState(`${key}Range`)
  const [fromParam, setFromParam] = useUrlState(`${key}From`)
  const [toParam, setToParam] = useUrlState(`${key}To`)
  const presets = defaultPresets()
  const range: DateRange | undefined =
    rangeParam === "custom" && fromParam
      ? {
          from: new Date(fromParam),
          to: toParam ? new Date(toParam) : undefined,
        }
      : presets.find((preset) => preset.id === rangeParam)?.dateRange

  function setRange(next: DateRange | undefined) {
    onChanged()
    if (!next?.from) {
      setRangeParam(null)
      setFromParam(null)
      setToParam(null)
      return
    }
    const nextFrom = next.from
    const nextTo = next.to
    const match = presets.find((preset) => {
      const presetFrom = preset.dateRange.from
      const presetTo = preset.dateRange.to
      return (
        presetFrom != null &&
        presetTo != null &&
        nextTo != null &&
        isSameDay(nextFrom, presetFrom) &&
        isSameDay(nextTo, presetTo)
      )
    })
    if (match) {
      setRangeParam(match.id)
      setFromParam(null)
      setToParam(null)
    } else {
      setRangeParam("custom")
      setFromParam(nextFrom.toISOString())
      setToParam(nextTo ? nextTo.toISOString() : null)
    }
  }

  return {
    range,
    bounds: rangeBounds(range),
    setRange,
    /** Changes whenever the chosen range does. */
    rangeKey: [rangeParam, fromParam, toParam].join("|"),
  }
}
