import { useState } from "react"
import type { FormEvent } from "react"

import { SettingRow } from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

/** Reads "5, 10, 15%" as whole percentages. Null when the API would refuse it. */
export function parseTipPercents(text: string): number[] | null {
  const parts = text
    .split(/[\s,]+/)
    .map((part) => part.replace(/%$/, ""))
    .filter(Boolean)
  if (parts.some((part) => !/^\d{1,2}$/.test(part))) return null
  const percents = [...new Set(parts.map(Number))].sort((a, b) => a - b)
  if (percents.length < 1 || percents.length > 3) return null
  return percents.every((percent) => percent >= 1 && percent <= 50)
    ? percents
    : null
}

/** The tips guests are offered. Give it a key of the saved tips so it follows them. */
export function TipPercentsRow({
  percents,
  onSave,
}: {
  percents: number[]
  onSave: (percents: number[]) => Promise<void>
}) {
  const saved = percents.join(", ")
  const [text, setText] = useState(saved)
  const [saving, setSaving] = useState(false)
  const next = parseTipPercents(text)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!next) return
    setSaving(true)
    await onSave(next)
    setSaving(false)
  }

  return (
    <SettingRow
      title="Suggested tips (%)"
      description="Up to three, from 1 to 50. Guests can also type an amount or leave no tip."
    >
      <form
        onSubmit={(event) => void submit(event)}
        className="flex w-full flex-wrap gap-2"
      >
        <Input
          aria-label="Suggested tips (%)"
          aria-invalid={!next}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="min-w-0 flex-1"
        />
        <Button
          type="submit"
          variant="outline"
          disabled={saving || !next || next.join(", ") === saved}
        >
          Save
        </Button>
        {next ? null : (
          <p role="alert" className="w-full text-xs text-destructive">
            Enter one to three whole numbers, like 5, 10, 15.
          </p>
        )}
      </form>
    </SettingRow>
  )
}
