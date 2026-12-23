import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import { ShiftDesk } from "@/features/shifts/shift-desk"
import { ShiftReview } from "@/features/shifts/shift-review"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { manages, opensShifts } from "@/lib/roles"
import { useUrlState } from "@/lib/url-state"

export function Shift() {
  const { t } = useLanguage()
  const profile = getAccessTokenProfile()
  const [view, setView] = useUrlState("shiftView")
  if (!manages(profile)) return <ShiftDesk />
  if (!opensShifts(profile)) return <ShiftReview />

  // Someone who runs the restaurant and works the till needs both.
  const past = view === "past"
  return (
    <>
      <div className="px-4 pt-5 sm:px-6 lg:px-8 lg:pt-8">
        <div
          role="group"
          aria-label={t("Shift view")}
          className="inline-grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
        >
          {[
            { label: "This shift", value: null, on: !past },
            { label: "Past shifts", value: "past", on: past },
          ].map((option) => (
            <Button
              key={option.label}
              variant="ghost"
              className="h-11 rounded-lg px-4 aria-pressed:bg-card aria-pressed:shadow-xs"
              aria-pressed={option.on}
              onClick={() => setView(option.value)}
            >
              {t(option.label)}
            </Button>
          ))}
        </div>
      </div>
      {past ? <ShiftReview /> : <ShiftDesk />}
    </>
  )
}
