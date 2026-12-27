import { useId, useState } from "react"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import {
  SET_CATEGORY_OFF,
  backAt,
  isOff,
  nextAt,
} from "@/features/menu/category-pause"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { mutationMessage } from "@/features/menu/model"
import type { MenuCategory } from "@/features/menu/model"

const HOUR_MS = 60 * 60_000

const CHOICES = [
  { id: "manual", label: "Until I turn it back on" },
  { id: "1h", label: "For 1 hour" },
  { id: "2h", label: "For 2 hours" },
  { id: "at", label: "Until a set time" },
] as const

/** Turns a whole category off and on, for guests and the till. */
export function CategorySwitch({ category }: { category: MenuCategory }) {
  const { t } = useLanguage()
  const timeId = useId()
  const [asking, setAsking] = useState(false)
  const [choice, setChoice] = useState<(typeof CHOICES)[number]["id"]>("manual")
  const [time, setTime] = useState("17:00")
  const [save, { loading }] = useMutation(SET_CATEGORY_OFF)
  const off = isOff(category)

  async function set(next: boolean) {
    const until = !next
      ? null
      : choice === "at"
        ? nextAt(time)
        : choice === "manual"
          ? null
          : new Date(Date.now() + (choice === "1h" ? 1 : 2) * HOUR_MS)
    try {
      await save({
        variables: {
          categoryId: category.id,
          off: next,
          until: until?.toISOString() ?? null,
        },
      })
      setAsking(false)
      toast({
        title: `${category.name}: ${t(next ? "Turned off" : "Back on")}`,
        status: "success",
      })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not change this category."),
        status: "error",
      })
    }
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">
        {!off
          ? t("On sale")
          : category.offUntil
            ? `${t("Off until")} ${backAt(category.offUntil)}`
            : t("Off")}
      </span>
      <Switch
        aria-label={`${category.name} ${t("on sale")}`}
        checked={!off}
        disabled={loading}
        onCheckedChange={(on) => (on ? void set(false) : setAsking(true))}
      />
      <MenuDialog
        open={asking}
        onOpenChange={setAsking}
        title={`${t("Turn off")} ${category.name}`}
        description={t(
          "Guests and the till can't order anything in it until it's back on."
        )}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAsking(false)}>
              {t("Cancel")}
            </Button>
            <Button
              disabled={loading || (choice === "at" && !time)}
              onClick={() => void set(true)}
            >
              {t("Turn off")}
            </Button>
          </div>
        }
      >
        <fieldset className="grid gap-2">
          <legend className="sr-only">{t("How long for")}</legend>
          {CHOICES.map(({ id, label }) => (
            <label
              key={id}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border/70 px-4 text-sm font-medium has-checked:border-primary has-checked:bg-primary/10"
            >
              <input
                type="radio"
                name={timeId}
                checked={choice === id}
                onChange={() => setChoice(id)}
                className="size-4 accent-primary"
              />
              {t(label)}
            </label>
          ))}
          {choice === "at" && (
            <div className="mt-1 grid gap-1.5">
              <label htmlFor={timeId} className="text-sm font-medium">
                {t("Back on at")}
              </label>
              <Input
                id={timeId}
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className="w-40"
              />
              {time && (
                <p className="text-xs text-muted-foreground">
                  {t("Comes back on by itself:")}{" "}
                  {backAt(nextAt(time).toISOString())}
                </p>
              )}
            </div>
          )}
        </fieldset>
      </MenuDialog>
    </div>
  )
}
