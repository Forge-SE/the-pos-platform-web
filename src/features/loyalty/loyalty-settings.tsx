import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react"

import { ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import {
  SettingRow,
  SettingsBody,
  SettingsHeader,
} from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import {
  MENU_MANAGEMENT_QUERY,
  cedisToPesewas,
  formatMoney,
  mutationMessage,
} from "@/features/menu/model"
import type { MenuManagementData } from "@/features/menu/model"
import {
  LOYALTY_PROGRAM,
  REMOVE_LOYALTY_REWARD,
  SAVE_LOYALTY_REWARD,
  UPDATE_LOYALTY_PROGRAM,
} from "./operations"
import type { LoyaltyProgram, LoyaltyReward } from "./operations"

const failed = (error: unknown, fallback: string) =>
  toast({ title: mutationMessage(error, fallback), status: "error" })

const inCedis = (pesewas: number) =>
  pesewas % 100 ? (pesewas / 100).toFixed(2) : String(pesewas / 100)

/** How customers earn points, and what they can spend them on. */
export function LoyaltySettings() {
  const { data, error, refetch } = useQuery(LOYALTY_PROGRAM, {
    fetchPolicy: "cache-and-network",
  })
  const program = data?.loyaltyProgram
  return (
    <>
      <SettingsHeader
        title="Loyalty points"
        description="Customers earn points each time they pay and spend them on rewards you choose."
      />
      <SettingsBody>
        {program ? (
          <Program program={program} />
        ) : error ? (
          <ErrorState
            title="Could not load your points settings"
            onRetry={() => void refetch()}
          />
        ) : (
          <LoadingState label="Points settings" />
        )}
      </SettingsBody>
    </>
  )
}

function Program({ program }: { program: LoyaltyProgram }) {
  const [update, { loading }] = useMutation(UPDATE_LOYALTY_PROGRAM, {
    update: (cache, { data }) => {
      if (data)
        cache.writeQuery({
          query: LOYALTY_PROGRAM,
          data: { loyaltyProgram: data.updateLoyaltyProgram },
        })
    },
  })
  const [rate, setRate] = useState(inCedis(program.spendPerPoint))
  const spendPerPoint = cedisToPesewas(rate)

  async function save(next: { enabled: boolean; spendPerPoint: number }) {
    try {
      await update({ variables: next })
    } catch (error) {
      failed(error, "Could not save this.")
    }
  }

  return (
    <>
      <SettingRow
        title="Collect points"
        description="Customers join on their phone when they order by QR, or at the till with their number. Turning this off keeps their points."
      >
        <Switch
          aria-label="Collect points"
          checked={program.enabled}
          disabled={loading}
          onCheckedChange={(enabled) =>
            void save({ enabled, spendPerPoint: program.spendPerPoint })
          }
        />
      </SettingRow>
      <SettingRow
        title="Spend for one point (GHS)"
        description="Tips and delivery fees don't earn points. A change applies to new payments only."
      >
        <form
          className="flex w-full flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (spendPerPoint)
              void save({ enabled: program.enabled, spendPerPoint })
          }}
        >
          <Input
            aria-label="Spend for one point (GHS)"
            inputMode="decimal"
            value={rate}
            aria-invalid={!spendPerPoint}
            onChange={(event) => setRate(event.target.value)}
            className="min-w-0 flex-1"
          />
          <Button
            type="submit"
            variant="outline"
            disabled={
              loading ||
              !spendPerPoint ||
              spendPerPoint === program.spendPerPoint
            }
          >
            Save
          </Button>
          <p
            role={spendPerPoint ? undefined : "alert"}
            className={`w-full text-xs ${spendPerPoint ? "text-muted-foreground" : "text-destructive"}`}
          >
            {spendPerPoint
              ? `A GHS 100 order earns ${Math.floor(10_000 / spendPerPoint)} points.`
              : "Enter an amount in cedis, like 1 or 0.50."}
          </p>
        </form>
      </SettingRow>
      <Rewards program={program} />
    </>
  )
}

function Rewards({ program }: { program: LoyaltyProgram }) {
  const [editing, setEditing] = useState<LoyaltyReward | "new" | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [remove] = useMutation(REMOVE_LOYALTY_REWARD, {
    update: (cache, { data }) => {
      if (data)
        cache.writeQuery({
          query: LOYALTY_PROGRAM,
          data: { loyaltyProgram: data.removeLoyaltyReward },
        })
    },
  })

  async function onRemove(id: string) {
    setRemoving(id)
    try {
      await remove({ variables: { id } })
    } catch (error) {
      failed(error, "Could not remove the reward.")
    } finally {
      setRemoving(null)
    }
  }

  return (
    <section aria-labelledby="rewards-heading" className="py-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id="rewards-heading" className="text-sm font-medium">
            Rewards
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Money off, or something from the menu for free. Customers choose one
            per order.
          </p>
        </div>
        {editing !== "new" && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setEditing("new")}
          >
            <PlusIcon />
            Add reward
          </Button>
        )}
      </div>
      {editing === "new" && <RewardForm onDone={() => setEditing(null)} />}
      {program.rewards.length > 0 ? (
        <ul className="mt-4 grid gap-2">
          {program.rewards.map((reward) =>
            editing !== "new" && editing?.id === reward.id ? (
              <li key={reward.id}>
                <RewardForm reward={reward} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li
                key={reward.id}
                className="flex items-center gap-2 rounded-md border border-border/70 py-1.5 pr-1.5 pl-3 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{reward.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {reward.points} points, after spending about{" "}
                    {formatMoney(reward.points * program.spendPerPoint)} ·{" "}
                    {reward.amountOff === null
                      ? `Free ${reward.itemName ?? ""}`
                      : `${formatMoney(reward.amountOff)} off`}
                    {reward.available ? "" : " · Sold out, so not offered"}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Change ${reward.name}`}
                  onClick={() => setEditing(reward)}
                >
                  <PencilSimpleIcon />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${reward.name}`}
                  disabled={removing === reward.id}
                  onClick={() => void onRemove(reward.id)}
                >
                  <TrashIcon />
                </Button>
              </li>
            )
          )}
        </ul>
      ) : (
        editing !== "new" && (
          <p className="mt-4 text-sm text-muted-foreground">
            No rewards yet. Add one so points are worth collecting.
          </p>
        )
      )}
    </section>
  )
}

interface Dish {
  value: string
  label: string
}

function RewardForm({
  reward,
  onDone,
}: {
  reward?: LoyaltyReward
  onDone: () => void
}) {
  const menu = useQuery<MenuManagementData>(MENU_MANAGEMENT_QUERY)
  const dishes = useMemo<Dish[]>(
    () =>
      (menu.data?.menuItems ?? [])
        .filter((item) => item.active)
        .map(({ id, name }) => ({ value: id, label: name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [menu.data]
  )
  const [name, setName] = useState(reward?.name ?? "")
  const [points, setPoints] = useState(reward ? String(reward.points) : "")
  const [kind, setKind] = useState<"item" | "money">(
    reward?.amountOff != null ? "money" : "item"
  )
  const [amount, setAmount] = useState(
    reward?.amountOff != null ? inCedis(reward.amountOff) : ""
  )
  const [dish, setDish] = useState<Dish | null>(
    reward?.menuItemId
      ? { value: reward.menuItemId, label: reward.itemName ?? "" }
      : null
  )
  const [error, setError] = useState<string | null>(null)
  const [save, { loading }] = useMutation(SAVE_LOYALTY_REWARD, {
    update: (cache, { data }) => {
      if (data)
        cache.writeQuery({
          query: LOYALTY_PROGRAM,
          data: { loyaltyProgram: data.saveLoyaltyReward },
        })
    },
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    const cost = /^\d+$/.test(points.trim()) ? Number(points) : 0
    const amountOff = cedisToPesewas(amount)
    if (!name.trim()) return setError("Give the reward a name.")
    if (cost < 1) return setError("Enter the points it costs, like 200.")
    if (kind === "item" && !dish) return setError("Choose the free item.")
    if (kind === "money" && !amountOff)
      return setError("Enter the money off in cedis, like 10.")
    setError(null)
    try {
      await save({
        variables: {
          input: {
            ...(reward ? { id: reward.id } : {}),
            name: name.trim(),
            points: cost,
            ...(kind === "item"
              ? { menuItemId: dish?.value }
              : { amountOff: amountOff ?? 0 }),
          },
        },
      })
      onDone()
    } catch (caught) {
      setError(mutationMessage(caught, "Could not save the reward."))
    }
  }

  return (
    <form
      aria-label={reward ? `Change ${reward.name}` : "Add reward"}
      onSubmit={(event) => void submit(event)}
      className="mt-4 grid gap-3 rounded-md border border-border/70 p-4 sm:grid-cols-2"
    >
      <Input
        aria-label="Reward name"
        placeholder="Name, like Free beer"
        maxLength={80}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Input
        aria-label="Points it costs"
        placeholder="Points, like 200"
        inputMode="numeric"
        value={points}
        onChange={(event) => setPoints(event.target.value)}
      />
      <div role="radiogroup" aria-label="What they get" className="flex gap-2">
        {(
          [
            ["item", "Free item"],
            ["money", "Money off"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            variant={kind === value ? "default" : "outline"}
            onClick={() => setKind(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {kind === "item" ? (
        <Combobox
          items={dishes}
          value={dish}
          onValueChange={setDish}
          isItemEqualToValue={(a, b) => a.value === b.value}
        >
          <ComboboxInput aria-label="Free item" placeholder="Choose the item" />
          <ComboboxContent>
            <ComboboxEmpty>Nothing on the menu matches.</ComboboxEmpty>
            <ComboboxList>
              {(choice: Dish) => (
                <ComboboxItem key={choice.value} value={choice}>
                  {choice.label}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      ) : (
        <Input
          aria-label="Money off (GHS)"
          placeholder="GHS, like 10"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      )}
      {kind === "item" && (
        <p className="text-xs text-muted-foreground sm:col-span-2">
          One is free on each order. Customers still pay for extras on it.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={loading}>
          Save reward
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
