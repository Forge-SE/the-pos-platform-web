import { ChartBarIcon } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import { MobileSheet } from "@/components/layout/mobile/mobile-sheet"
import { useMobilePanel } from "@/components/layout/mobile/use-mobile-panel"
import { SalesDigestCard } from "../sales-digest"

/** Opens the sales digest in a sheet, so it doesn't take up a whole panel on the overview. */
export function SalesDigestAction() {
  const { t } = useLanguage()
  const panel = useMobilePanel("sales-digest")
  return (
    <>
      {/* An inline button, not a floating one: a floating button sat over
          the order amounts at the right edge of the Active orders list. */}
      <Button
        variant="outline"
        className="h-12 w-full justify-start gap-3 px-4"
        aria-label={t("Open sales digest")}
        aria-haspopup="dialog"
        aria-expanded={panel.open}
        onClick={() => panel.onOpenChange(true)}
      >
        <ChartBarIcon aria-hidden className="size-5" />
        {t("Sales digest")}
      </Button>
      <MobileSheet
        open={panel.open}
        onOpenChange={panel.onOpenChange}
        title="Sales digest"
        description="Review today's sales and email yesterday's digest."
      >
        <SalesDigestCard presentation="sheet" />
      </MobileSheet>
    </>
  )
}
