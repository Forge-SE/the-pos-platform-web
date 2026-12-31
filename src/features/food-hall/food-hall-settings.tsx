import { useRef, useState } from "react"
import type { FormEvent } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import {
  SettingRow,
  SettingsBody,
  SettingsHeader,
} from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { Switch } from "@/components/ui/switch"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import { FoodHallReport } from "./food-hall-report"
import {
  FOOD_HALL,
  INVITE_VENDOR,
  FOOD_HALL_REPORT,
  LEAVE_HALL,
  MARK_REFUNDED,
  REMOVE_VENDOR,
  SET_FOOD_HALL,
} from "./operations"
import type { FoodHall, Membership, Refund } from "./operations"
import { PayoutForm } from "./payout-form"

/** Owners only: it decides who sells here and where the money goes. */
export function FoodHallSettings() {
  const { data, error, refetch } = useQuery(FOOD_HALL, {
    fetchPolicy: "cache-and-network",
  })
  const inHall = data?.foodHallMemberships.some(
    ({ status }) => status === "ACTIVE"
  )
  return (
    <>
      <SettingsHeader
        title="Food hall"
        description="Several vendors behind one QR code. Guests order from any of them and pay once."
      />
      <SettingsBody>
        {data ? (
          <>
            {data.foodHall.refundsDue.length > 0 ? (
              <RefundsDue
                refunds={data.foodHall.refundsDue}
                onChanged={refetch}
              />
            ) : null}
            {data.foodHallMemberships.map((membership) => (
              <MembershipRow
                key={membership.id}
                membership={membership}
                onChanged={refetch}
              />
            ))}
            {/* A vendor can't be a food hall too. */}
            {inHall ? null : <Hall hall={data.foodHall} onChanged={refetch} />}
          </>
        ) : error ? (
          <ErrorState
            title="Could not load your food hall"
            onRetry={() => void refetch()}
          />
        ) : (
          <LoadingState label="Food hall" />
        )}
      </SettingsBody>
    </>
  )
}

/** Runs a change, shows why it failed, and always loads what is true now. */
function useChange(onChanged: () => Promise<unknown>) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const change = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    let worked = true
    try {
      await action()
    } catch (caught) {
      worked = false
      setError(t(mutationMessage(caught, "Could not save this.")))
    }
    await onChanged().catch(() => undefined)
    setBusy(false)
    return worked
  }
  const problem = error ? (
    <p role="alert" className="mt-2 text-xs text-destructive">
      {error}
    </p>
  ) : null
  return { busy, change, problem }
}

/** The confirm button takes the first one's place, so a double-click would land on it. */
const DOUBLE_CLICK_MS = 1000

/** Guests who paid for an order its vendor couldn't take. */
function RefundsDue({
  refunds,
  onChanged,
}: {
  refunds: Refund[]
  onChanged: () => Promise<unknown>
}) {
  const { t, locale } = useLanguage()
  const { busy, change, problem } = useChange(onChanged)
  // The report counts it as refunded from now on.
  const [mark] = useMutation(MARK_REFUNDED, {
    refetchQueries: [FOOD_HALL_REPORT],
  })
  const [marking, setMarking] = useState<string | null>(null)
  const askedAt = useRef(0)
  const press = (id: string) => {
    if (marking !== id) {
      askedAt.current = Date.now()
      setMarking(id)
    } else if (Date.now() - askedAt.current >= DOUBLE_CLICK_MS) {
      void change(() => mark({ variables: { id } })).then(() =>
        setMarking(null)
      )
    }
  }
  return (
    <section
      aria-labelledby="hall-refunds"
      className="border-b border-dashed border-border/70 py-6"
    >
      <h3 id="hall-refunds" className="text-sm font-medium">
        {t("Refunds to make")}
      </h3>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        {t(
          "Make each refund in Paystack first, then mark it here. Marking it doesn't send any money."
        )}
      </p>
      <ul className="mt-4 grid gap-2">
        {refunds.map((refund) => (
          <li
            key={refund.id}
            className="flex flex-wrap items-center gap-3 rounded-md border border-border/70 px-3 py-2 text-sm"
          >
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-medium">
                {formatMoney(refund.amount)} · {refund.vendor}
              </p>
              <p className="text-xs text-muted-foreground">
                {refund.paidAt
                  ? new Date(refund.paidAt).toLocaleString(locale, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : null}
              </p>
              <p className="text-xs break-all text-muted-foreground select-all">
                {refund.reference}
              </p>
            </div>
            <Button
              size="sm"
              variant={marking === refund.id ? "default" : "outline"}
              disabled={busy}
              aria-label={
                marking === refund.id
                  ? undefined
                  : `${t("Mark as refunded")}: ${formatMoney(refund.amount)}, ${refund.vendor}`
              }
              onClick={() => press(refund.id)}
            >
              {t(
                marking === refund.id
                  ? "Yes, I refunded it in Paystack"
                  : "Mark as refunded"
              )}
            </Button>
          </li>
        ))}
      </ul>
      {problem}
    </section>
  )
}

function Hall({
  hall,
  onChanged,
}: {
  hall: FoodHall
  onChanged: () => Promise<unknown>
}) {
  const { t } = useLanguage()
  const { busy, change, problem } = useChange(onChanged)
  const [setEnabled] = useMutation(SET_FOOD_HALL)
  const [invite] = useMutation(INVITE_VENDOR)
  const [remove] = useMutation(REMOVE_VENDOR)
  const [code, setCode] = useState("")
  const [removing, setRemoving] = useState<string | null>(null)

  const onInvite = async (event: FormEvent) => {
    event.preventDefault()
    const sent = await change(() =>
      invite({ variables: { code: code.trim() } })
    )
    if (sent) setCode("")
  }

  return (
    <>
      <SettingRow
        title="Run a food hall"
        description="Your walk-in QR codes open your vendors' menus instead of your own. Needs your own Paystack account."
      >
        <div>
          <Switch
            aria-label={t("Run a food hall")}
            checked={hall.enabled}
            disabled={busy || (!hall.enabled && !hall.paystackConnected)}
            onCheckedChange={(enabled) =>
              void change(() => setEnabled({ variables: { enabled } }))
            }
          />
          {!hall.paystackConnected ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {t("Connect Paystack in Payouts first.")}
            </p>
          ) : null}
          {hall.enabled ? null : problem}
        </div>
      </SettingRow>
      {hall.enabled ? (
        <>
          <section aria-labelledby="hall-vendors" className="py-6">
            <h3 id="hall-vendors" className="text-sm font-medium">
              {t("Vendors")}
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t(
                "Paystack pays each vendor its own sales, less its share of Paystack's fee. You take no cut."
              )}
            </p>
            {hall.vendors.length > 0 ? (
              <ul className="mt-4 grid gap-2">
                {hall.vendors.map((vendor) => (
                  <li
                    key={vendor.id}
                    className="flex flex-wrap items-center gap-2 rounded-md border border-border/70 py-1.5 pr-1.5 pl-3 text-sm"
                  >
                    <span className="min-w-0 flex-1 font-medium">
                      {vendor.name}
                    </span>
                    <StatusBadge
                      tone={vendor.canBePaid ? "success" : "neutral"}
                    >
                      {t(
                        vendor.status === "INVITED"
                          ? "Waiting for them to agree"
                          : vendor.canBePaid
                            ? "Selling"
                            : "Needs a payout account"
                      )}
                    </StatusBadge>
                    {removing === vendor.id ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy}
                        onClick={() =>
                          void change(() =>
                            remove({ variables: { id: vendor.id } })
                          ).then(() => setRemoving(null))
                        }
                      >
                        {t("Confirm")}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`${t("Remove")} ${vendor.name}`}
                        disabled={busy}
                        onClick={() => setRemoving(vendor.id)}
                      >
                        {t("Remove")}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            <form
              onSubmit={(event) => void onInvite(event)}
              className="mt-4 flex gap-2"
            >
              <Input
                aria-label={t("Vendor's sign-in code")}
                placeholder={t("Vendor's sign-in code")}
                value={code}
                maxLength={40}
                onChange={(event) => setCode(event.target.value)}
                className="min-w-0 flex-1"
              />
              <Button
                type="submit"
                variant="outline"
                disabled={busy || !code.trim()}
              >
                {t("Invite")}
              </Button>
            </form>
            <p className="mt-2 text-xs text-muted-foreground">
              {t(
                "They find it in Settings, under Restaurant. Their owner has to agree and say where to be paid."
              )}
            </p>
            {problem}
          </section>
          <FoodHallReport />
        </>
      ) : null}
    </>
  )
}

function MembershipRow({
  membership,
  onChanged,
}: {
  membership: Membership
  onChanged: () => Promise<unknown>
}) {
  const { t } = useLanguage()
  const { busy, change, problem } = useChange(onChanged)
  const [leave] = useMutation(LEAVE_HALL)
  const [open, setOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const active = membership.status === "ACTIVE"
  const { account } = membership
  return (
    <section
      aria-label={membership.hallName}
      className="border-b border-dashed border-border/70 py-6"
    >
      <h3 className="text-sm font-medium">{membership.hallName}</h3>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        {active
          ? t("You sell in this food hall.")
          : t(
              "This food hall invited you to sell there. You keep your own menu, kitchen screen and reports."
            )}
      </p>
      {account ? (
        <p className="mt-2 text-sm">
          {t("Paid to")}{" "}
          {[account.name, account.bank].filter(Boolean).join(", ")} ••••
          {account.last4}
        </p>
      ) : null}
      {open ? (
        <PayoutForm
          membershipId={membership.id}
          submitLabel={active ? "Save" : "Agree and join"}
          onDone={() => {
            setOpen(false)
            void onChanged()
          }}
          onCancel={() => setOpen(false)}
        />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant={active ? "outline" : "default"}
            disabled={busy}
            onClick={() => setOpen(true)}
          >
            {t(active ? "Change payout account" : "Choose where to be paid")}
          </Button>
          <Button
            variant={leaving ? "destructive" : "ghost"}
            disabled={busy}
            onClick={() =>
              leaving
                ? void change(() =>
                    leave({ variables: { membershipId: membership.id } })
                  ).then(() => setLeaving(false))
                : setLeaving(true)
            }
          >
            {t(leaving ? "Confirm" : active ? "Leave food hall" : "Decline")}
          </Button>
        </div>
      )}
      {problem}
    </section>
  )
}
