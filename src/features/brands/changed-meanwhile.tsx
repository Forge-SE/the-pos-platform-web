import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"

/** Someone else saved while this form was open. What was typed stays until the person chooses. */
export function ChangedMeanwhile({
  latest,
  onKeepMine,
  onUseLatest,
}: {
  latest: string
  onKeepMine: () => void
  onUseLatest: () => void
}) {
  const { t } = useLanguage()
  return (
    <div
      role="alert"
      className="mb-4 space-y-3 rounded-lg border border-border/70 bg-muted/40 p-3 text-sm"
    >
      <p>
        {t(
          "Someone else changed this while you had it open. What you typed is still here."
        )}
      </p>
      <p className="text-muted-foreground">
        {t("Now saved")}: {latest}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onKeepMine}>
          {t("Keep what I typed")}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onUseLatest}>
          {t("Use the latest")}
        </Button>
      </div>
    </div>
  )
}
