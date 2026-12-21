import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
} from "@/features/menu/model"
import {
  ASSIGN_PLAN,
  endOfDay,
  OPS_PLANS,
} from "@/features/ops/ops-billing-model"
import { PAGE_SIZE, RESTAURANTS_QUERY } from "@/features/ops/ops-model"
import type { PlatformRestaurant } from "@/features/ops/ops-model"
import { OpsModal } from "@/features/ops/ops-overlays"
import { INTERVAL_LABEL, INTERVAL_UNIT } from "@/features/subscriptions/model"
import type { BillingInterval } from "@/features/subscriptions/model"
import { opsAuthContext } from "@/lib/ops-token"

export interface CustomPriceDraft {
  amount: string
  reason: string
  endsAt: string
}

export const NO_CUSTOM_PRICE: CustomPriceDraft = {
  amount: "",
  reason: "",
  endsAt: "",
}

/** The API's input, or what is missing. Zero is a real price: a free plan. */
export function customPriceInput(draft: CustomPriceDraft) {
  const amount = draft.amount.trim() ? cedisToPesewas(draft.amount) : null
  if (amount == null || amount < 0)
    return { error: "Enter the agreed price in cedis. Use 0 for free." }
  const reason = draft.reason.trim()
  if (reason.length < 3) return { error: "Say why this price was agreed." }
  return { input: { amount, reason, endsAt: endOfDay(draft.endsAt) } }
}

export function CustomPriceFields({
  value,
  onChange,
}: {
  value: CustomPriceDraft
  onChange: (value: CustomPriceDraft) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor="custom-price">Agreed price (GHS)</FieldLabel>
        <Input
          id="custom-price"
          inputMode="decimal"
          placeholder="0 for free"
          value={value.amount}
          onChange={(event) =>
            onChange({ ...value, amount: event.target.value })
          }
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="custom-price-end">Until (optional)</FieldLabel>
        <Input
          id="custom-price-end"
          type="date"
          value={value.endsAt}
          onChange={(event) =>
            onChange({ ...value, endsAt: event.target.value })
          }
        />
      </Field>
      <Field className="sm:col-span-2">
        <FieldLabel htmlFor="custom-price-reason">Why</FieldLabel>
        <Input
          id="custom-price-reason"
          placeholder="e.g. Pilot partner, agreed in May"
          maxLength={300}
          value={value.reason}
          onChange={(event) =>
            onChange({ ...value, reason: event.target.value })
          }
        />
      </Field>
    </div>
  )
}

/** Puts a restaurant on a plan, at the standard price or an agreed one. */
export function OpsAssignPlan({
  restaurant,
  planId: fixedPlanId,
  interval: currentInterval,
  email: currentEmail,
  phone: currentPhone,
  onClose,
  onSaved,
}: {
  /** Leave out to choose one here. */
  restaurant?: { id: string; name: string }
  planId?: string
  interval?: BillingInterval
  email?: string | null
  phone?: string | null
  onClose: () => void
  onSaved: () => Promise<unknown>
}) {
  const [search, setSearch] = useState("")
  const [chosen, setChosen] = useState(restaurant ?? null)
  const [planId, setPlanId] = useState(fixedPlanId ?? "")
  const [interval, setBillingInterval] = useState(currentInterval)
  const [firstPaymentAt, setFirstPaymentAt] = useState("")
  const [agreed, setAgreed] = useState(false)
  const [custom, setCustom] = useState(NO_CUSTOM_PRICE)
  const [email, setEmail] = useState(currentEmail ?? "")
  const [phone, setPhone] = useState(currentPhone ?? "")
  const [error, setError] = useState<string | null>(null)
  const plans = useQuery(OPS_PLANS, { context: opsAuthContext() })
  const restaurants = useQuery<
    { platformRestaurants: { items: PlatformRestaurant[] } },
    { search: string | null; limit: number; offset: number }
  >(RESTAURANTS_QUERY, {
    variables: { search: search.trim() || null, limit: PAGE_SIZE, offset: 0 },
    context: opsAuthContext(),
    skip: Boolean(restaurant),
  })
  const [assign, { loading }] = useMutation(ASSIGN_PLAN, {
    context: opsAuthContext(),
  })

  const plan = plans.data?.platformSubscriptionPlans.find(
    ({ id }) => id === planId
  )
  // A plan may not be sold on the interval picked for the last one.
  const price =
    plan?.prices.find((row) => row.interval === interval) ?? plan?.prices[0]
  // The one already picked stays listed when a new search leaves it out.
  const found = [
    ...(chosen ? [chosen] : []),
    ...(restaurants.data?.platformRestaurants.items ?? []).filter(
      ({ id }) => id !== chosen?.id
    ),
  ]

  async function save() {
    if (!chosen || !plan || !price) {
      setError("Choose a restaurant and a plan.")
      return
    }
    const agreedPrice = agreed ? customPriceInput(custom) : null
    if (agreedPrice?.error) {
      setError(agreedPrice.error)
      return
    }
    setError(null)
    try {
      await assign({
        variables: {
          input: {
            restaurantId: chosen.id,
            planId: plan.id,
            interval: price.interval,
            firstPaymentAt: firstPaymentAt || null,
            customPrice: agreedPrice?.input ?? null,
            billingEmail: email.trim() || null,
            billingPhone: phone.trim() || null,
          },
        },
      })
      await onSaved()
    } catch (failure) {
      setError(mutationMessage(failure, "Could not put them on this plan."))
    }
  }

  return (
    <OpsModal
      wide
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={restaurant ? `Put ${restaurant.name} on a plan` : "Assign a plan"}
      description="We tell the owner the plan, the price and when the first payment is due, using the billing email or phone below."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={loading} onClick={() => void save()}>
            {loading ? "Saving…" : "Put on plan"}
          </Button>
        </>
      }
    >
      <div className="mt-5 space-y-4">
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {!restaurant && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="assign-search">Find a restaurant</FieldLabel>
              <Input
                id="assign-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="assign-restaurant">Restaurant</FieldLabel>
              <Select
                items={Object.fromEntries(
                  found.map(({ id, name }) => [id, name])
                )}
                value={chosen?.id ?? null}
                onValueChange={(value) =>
                  setChosen(found.find(({ id }) => id === value) ?? null)
                }
              >
                <SelectTrigger id="assign-restaurant" className="w-full">
                  <SelectValue
                    placeholder={
                      restaurants.loading ? "Loading…" : "Choose a restaurant"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {found.map(({ id, name }) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="assign-plan">Plan</FieldLabel>
            <Select
              items={Object.fromEntries(
                (plans.data?.platformSubscriptionPlans ?? []).map(
                  ({ id, name }) => [id, name]
                )
              )}
              value={planId || null}
              onValueChange={(value) => setPlanId(value ?? "")}
            >
              <SelectTrigger id="assign-plan" className="w-full">
                <SelectValue placeholder="Choose a plan" />
              </SelectTrigger>
              <SelectContent>
                {plans.data?.platformSubscriptionPlans.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="assign-interval">Paid</FieldLabel>
            <Select
              items={INTERVAL_LABEL}
              value={price?.interval ?? null}
              disabled={!plan}
              onValueChange={(value) => setBillingInterval(value ?? undefined)}
            >
              <SelectTrigger id="assign-interval" className="w-full">
                <SelectValue placeholder="Choose a plan first" />
              </SelectTrigger>
              <SelectContent>
                {plan?.prices.map((row) => (
                  <SelectItem key={row.interval} value={row.interval}>
                    {INTERVAL_LABEL[row.interval]} · {formatMoney(row.amount)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        {price && (
          <p className="text-sm text-muted-foreground">
            Standard price: {formatMoney(price.amount)} /{" "}
            {INTERVAL_UNIT[price.interval]}
          </p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <Switch
            aria-label="Use an agreed price"
            checked={agreed}
            onCheckedChange={setAgreed}
          />
          Use an agreed price
        </label>
        {agreed && <CustomPriceFields value={custom} onChange={setCustom} />}
        <Field>
          <FieldLabel htmlFor="assign-first">
            First payment due (optional)
          </FieldLabel>
          <Input
            id="assign-first"
            type="date"
            className="sm:max-w-56"
            value={firstPaymentAt}
            onChange={(event) => setFirstPaymentAt(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Left empty, it is due when their trial or paid time ends, or today
            if they have neither.
          </p>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="assign-email">Billing email</FieldLabel>
            <Input
              id="assign-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="assign-phone">Phone for texts</FieldLabel>
            <Input
              id="assign-phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </Field>
        </div>
      </div>
    </OpsModal>
  )
}
