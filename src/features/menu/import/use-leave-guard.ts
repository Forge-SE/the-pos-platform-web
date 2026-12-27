import { useCallback, useLayoutEffect, useRef } from "react"

/**
 * Stops Back and refresh from silently throwing work away. While active, an
 * extra history entry for this same page sits on top, so Back lands here and
 * calls `onBack` instead of leaving. (The router's own blocker counts history
 * positions, which `useUrlState` doesn't keep.)
 *
 * Returns `release(then)`: takes the extra entry away again, then continues.
 */
export function useLeaveGuard(active: boolean, onBack: () => void) {
  const guarded = useRef(false)
  const back = useRef(onBack)
  useLayoutEffect(() => {
    back.current = onBack
  })

  // Before the page is drawn, so there is no moment when the work can be seen
  // but a refresh would still lose it.
  useLayoutEffect(() => {
    if (!active) return
    const guard = () => {
      window.history.pushState(window.history.state, "", window.location.href)
      guarded.current = true
    }
    if (!guarded.current) guard()
    const onPopState = () => {
      if (!guarded.current) return
      guard()
      back.current()
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("popstate", onPopState)
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => {
      window.removeEventListener("popstate", onPopState)
      window.removeEventListener("beforeunload", onBeforeUnload)
    }
  }, [active])

  return useCallback((then: () => void) => {
    if (!guarded.current) {
      then()
      return
    }
    guarded.current = false
    window.addEventListener("popstate", () => then(), { once: true })
    window.history.back()
  }, [])
}
