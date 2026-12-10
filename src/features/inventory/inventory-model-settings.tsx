import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { Button } from "@/components/ui/button"
import { ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import {
  SettingsBody,
  SettingsHeader,
} from "@/components/settings/settings-layout"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { hasPermission } from "@/lib/permissions"
import { mutationMessage } from "@/features/menu/model"
import {
  INVENTORY_MODEL_OPTIONS,
  INVENTORY_MODEL_QUERY,
  SET_INVENTORY_MODEL,
} from "./stock-take"
import type { InventoryModel } from "./stock-take"

/** What changes when a restaurant moves from one model to another. */
export function switchNotes(from: InventoryModel, to: InventoryModel) {
  if (from === to) return []
  const notes: string[] = []
  if (from === "ORDER_LINKED")
    notes.push(
      "Stock held for open orders is released. Orders already in the kitchen keep what they used."
    )
  if (to === "SHIFT_COUNT")
    notes.push(
      "Staff take stock when they open a shift and must count every item before closing it. A shift that is open now starts from the current stock."
    )
  if (to === "ORDER_LINKED")
    notes.push(
      "New orders reserve their recipe ingredients. Orders placed before the switch are not counted."
    )
  notes.push(
    "Your stock items, recipes, counts and history are kept. You can switch back at any time."
  )
  return notes
}

export function InventoryModelPicker({
  value,
  onChange,
  disabled = false,
  name = "inventory-model",
}: {
  value: InventoryModel | null
  onChange: (value: InventoryModel) => void
  disabled?: boolean
  name?: string
}) {
  return (
    <div role="radiogroup" aria-label="Inventory model" className="grid gap-3">
      {INVENTORY_MODEL_OPTIONS.map((option) => {
        const checked = value === option.value
        return (
          <label
            key={option.value}
            className={`flex cursor-pointer gap-3 rounded-lg border p-4 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${checked ? "border-primary bg-primary/5" : "border-border/70 hover:bg-muted/50"} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="mt-1 size-4 accent-primary"
            />
            <span>
              <span className="block text-sm font-semibold">
                {option.label}
              </span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                {option.description}
              </span>
            </span>
          </label>
        )
      })}
    </div>
  )
}

function useInventoryModel() {
  const query = useQuery<{
    restaurant: { id: string; inventoryModel: InventoryModel }
  }>(INVENTORY_MODEL_QUERY, { fetchPolicy: "cache-and-network" })
  const [save, saving] = useMutation<
    { setInventoryModel: { id: string; inventoryModel: InventoryModel } },
    { model: InventoryModel }
  >(SET_INVENTORY_MODEL)
  return { query, save, saving: saving.loading }
}

/** Restaurant settings → Inventory. Owners and managers with INVENTORY_MANAGE. */
export function InventoryModelSettings() {
  const profile = getAccessTokenProfile()
  const canManage =
    (profile?.role === "OWNER" || profile?.role === "MANAGER") &&
    hasPermission(profile, "INVENTORY_MANAGE")
  const { query, save, saving } = useInventoryModel()
  const current = query.data?.restaurant.inventoryModel ?? null
  const [choice, setChoice] = useState<InventoryModel | null>(null)
  const [message, setMessage] = useState<{
    tone: "error" | "success"
    text: string
  } | null>(null)
  const selected = choice ?? current
  const notes =
    current && selected && selected !== current
      ? switchNotes(current, selected)
      : []

  async function submit() {
    if (!selected || selected === current) return
    try {
      setMessage(null)
      await save({ variables: { model: selected } })
      setChoice(null)
      setMessage({ tone: "success", text: "Inventory model saved." })
    } catch (error) {
      setMessage({
        tone: "error",
        text: mutationMessage(error, "Could not change the inventory model."),
      })
    }
  }

  return (
    <>
      <SettingsHeader
        title="Inventory"
        description="Choose how this restaurant keeps track of stock."
      />
      <SettingsBody>
        {query.loading && !query.data ? (
          <LoadingState className="mt-6" label="inventory settings" />
        ) : query.error ? (
          <ErrorState
            title="Couldn’t load inventory settings."
            onRetry={() => void query.refetch()}
          />
        ) : (
          <div className="max-w-2xl space-y-5 py-6">
            <InventoryModelPicker
              value={selected}
              onChange={(value) => {
                setMessage(null)
                setChoice(value)
              }}
              disabled={!canManage || saving}
            />
            {!canManage && (
              <p className="text-sm text-muted-foreground">
                Only an owner or manager who can manage inventory can change
                this.
              </p>
            )}
            {notes.length > 0 && (
              <div className="rounded-lg border border-border/70 bg-muted/40 p-4">
                <p className="text-sm font-medium">When you switch</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-muted-foreground">
                  {notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
            {canManage && (
              <Button
                onClick={() => void submit()}
                disabled={saving || !selected || selected === current}
              >
                {saving ? "Saving…" : "Save inventory model"}
              </Button>
            )}
            {message && (
              <p
                role={message.tone === "error" ? "alert" : "status"}
                className={`text-sm ${message.tone === "error" ? "text-destructive" : "text-muted-foreground"}`}
              >
                {message.text}
              </p>
            )}
          </div>
        )}
      </SettingsBody>
    </>
  )
}

/** Owner onboarding: pick a model before the menu goes in. */
export function OnboardingInventoryStep({
  onContinue,
}: {
  onContinue: () => void
}) {
  const { query, save, saving } = useInventoryModel()
  const [choice, setChoice] = useState<InventoryModel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const current = query.data?.restaurant.inventoryModel ?? null
  // Suggest the stock-take model: it is how most small kitchens already work.
  const selected = choice ?? "SHIFT_COUNT"

  async function submit() {
    try {
      setError(null)
      if (selected !== current) await save({ variables: { model: selected } })
      onContinue()
    } catch (mutationError) {
      setError(
        mutationMessage(mutationError, "Could not save the inventory model.")
      )
    }
  }

  return (
    <div className="mt-6 max-w-2xl space-y-5">
      <InventoryModelPicker value={selected} onChange={setChoice} />
      <p className="text-xs leading-5 text-muted-foreground">
        You can change this later in Settings → Inventory.
      </p>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <Button
        size="lg"
        onClick={() => void submit()}
        disabled={saving || query.loading}
      >
        {saving ? "Saving…" : "Save and continue"}
      </Button>
    </div>
  )
}
