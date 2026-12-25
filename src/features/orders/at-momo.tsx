import { useLanguage } from "@/components/language-provider"
import { KILL_SWITCHES } from "@/lib/analytics"
import { useKillSwitch } from "@/lib/analytics/use-kill-switch"

/** The same words the API refuses with. The till takes no cards. */
export const AT_PAUSED_MESSAGE =
  "AT payments are temporarily unavailable, please use MTN, Telecel or cash"

/** Whether AT mobile money is switched off here for now (OVA-145). */
export function useAtPaused() {
  return useKillSwitch(KILL_SWITCHES.atMomo)
}

/** Sits under the network choices while AT can't be chosen. */
export function AtPausedNote() {
  const { t } = useLanguage()
  if (!useAtPaused()) return null
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {t(AT_PAUSED_MESSAGE)}.
    </p>
  )
}
