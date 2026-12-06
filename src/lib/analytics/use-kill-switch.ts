import { useSyncExternalStore } from "react"

import { isKillSwitchOn, onFlagsChange } from "@/lib/analytics"
import type { KillSwitch } from "@/lib/analytics"

/** Whether a kill switch is on, updating when PostHog's flags change. */
export function useKillSwitch(flag: KillSwitch): boolean {
  return useSyncExternalStore(
    onFlagsChange,
    () => isKillSwitchOn(flag),
    () => false
  )
}
