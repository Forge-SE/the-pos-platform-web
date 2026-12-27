import { useState } from "react"

import { SettingRow } from "@/components/settings/settings-layout"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const MINUTES = [0, 15, 20, 30, 45, 60]

const label = (minutes: number) =>
  minutes === 0 ? "Off" : `After ${minutes} minutes`

/** When guests are asked if they want another round. 0 means never. */
export function RoundReminderRow({
  minutes,
  allowed,
  onSave,
}: {
  minutes: number
  /** False when the plan leaves out ordering by phone. */
  allowed: boolean
  onSave: (minutes: number) => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  const shown = allowed ? minutes : 0
  const choices = [...new Set([...MINUTES, shown])].sort((a, b) => a - b)

  async function save(next: number) {
    if (next === minutes) return
    setSaving(true)
    await onSave(next)
    setSaving(false)
  }

  return (
    <SettingRow
      title="Another round reminder"
      description={
        allowed
          ? "Asks guests with your menu open if they want the same again, this long after their last order."
          : "This isn't in your plan."
      }
    >
      <Select
        value={String(shown)}
        disabled={saving || !allowed}
        onValueChange={(value) => void save(Number(value))}
      >
        <SelectTrigger className="w-44" aria-label="Another round reminder">
          <SelectValue>{(value) => label(Number(value))}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {choices.map((choice) => (
            <SelectItem key={choice} value={String(choice)}>
              {label(choice)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingRow>
  )
}
