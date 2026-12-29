import { useEffect, useState } from "react"
import type { FormEvent, ReactNode } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import {
  ArrowsClockwiseIcon,
  ArrowsLeftRightIcon,
  CheckIcon,
  ContactlessPaymentIcon,
  CopyIcon,
  DownloadSimpleIcon,
  PencilSimpleIcon,
  PlusIcon,
  PrinterIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

import { ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { usePlanAccess } from "@/lib/plan-access"
import type { PlanFeature } from "@/lib/plan-access"
import { LoadingState } from "@/components/loading-state"
import {
  SettingRow,
  SettingsBody,
  SettingsHeader,
} from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import {
  CREATE_ORDER_POINT,
  GUEST_ORDERING_SETTINGS,
  ORDER_POINTS,
  ROTATE_ORDER_POINT_TOKEN,
  UPDATE_GUEST_ORDERING_SETTINGS,
  UPDATE_ORDER_POINT,
} from "./operations"
import type {
  GuestOrderingSettings,
  OrderPoint,
  OrderPointKind,
} from "./operations"
import { MoveCodeDialog } from "./move-code"
import { AreasOrdering, OrderingSwitch, takesOrders } from "./ordering-switch"
import { RoundReminderRow } from "./round-reminder-setting"
import { TagDialog } from "./tag-dialog"
import { TipPercentsRow } from "./tip-settings"
import { downloadQrCard, printQrCodes, qrDataUrl } from "./qr-image"

type SettingKey =
  | "tableOrderingEnabled"
  | "walkInOrderingEnabled"
  | "roomOrderingEnabled"
  | "roomChargeEnabled"
  | "tableCashEnabled"
  | "tipsEnabled"
  | "suggestionsEnabled"

/** A mode the plan leaves out can be seen here but not switched on. */
const TOGGLE_FEATURES: Record<SettingKey, PlanFeature[]> = {
  tableOrderingEnabled: ["QR_TABLE_ORDERING"],
  walkInOrderingEnabled: ["QR_WALK_IN_ORDERING"],
  roomOrderingEnabled: ["QR_WALK_IN_ORDERING"],
  roomChargeEnabled: ["QR_WALK_IN_ORDERING"],
  tableCashEnabled: ["QR_TABLE_ORDERING"],
  tipsEnabled: ["QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING"],
  suggestionsEnabled: ["QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING"],
}

const TOGGLES: Array<{ key: SettingKey; title: string; description: string }> =
  [
    {
      key: "tableOrderingEnabled",
      title: "Table ordering",
      description:
        "Guests scan the code on their table, order, and pay from their phone. When this is off, they can still scan it to pay for what staff rang up, if Paystack is connected.",
    },
    {
      key: "walkInOrderingEnabled",
      title: "Walk-in ordering",
      description:
        "Guests scan a code at the counter or door and order for pickup, without a table.",
    },
    {
      key: "roomOrderingEnabled",
      title: "Hotel room ordering",
      description:
        "Guests scan a code in their room, order, and pay by card or mobile money. Needs Paystack.",
    },
    {
      key: "roomChargeEnabled",
      title: "Charge to room",
      description:
        "Lets room guests ask to put an order on their room. Staff check the name and room and accept each one in Tables before the kitchen starts. The hotel bills the guest.",
    },
    {
      key: "tableCashEnabled",
      title: "Cash at the table",
      description:
        "Lets table guests say they will pay cash. Staff are told the amount and the change to bring.",
    },
    {
      key: "tipsEnabled",
      title: "Tips",
      description:
        "Asks guests paying by phone if they want to add a tip. Nothing is chosen for them.",
    },
    {
      key: "suggestionsEnabled",
      title: "Suggestions in the cart",
      description:
        "Offers guests up to three things that go with what they have picked. Choose what goes together under Restaurant, or leave it and they see what is often bought together here.",
    },
  ]

const KINDS: Record<OrderPointKind, { label: string; example: string }> = {
  TABLE: { label: "Table", example: "Table 4" },
  ROOM: { label: "Room", example: "Room 204" },
  WALK_IN: { label: "Walk-in", example: "Counter" },
}

/** What a point's printed card says. */
function cardFor(point: OrderPoint, tap: boolean) {
  const how = tap ? "Tap or scan" : "Scan"
  return {
    label: point.label,
    url: point.url,
    caption: `${how} to order${point.kind === "WALK_IN" ? "" : " & pay"}`,
    tap,
  }
}

async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast({ title: `${what} copied`, status: "success" })
  } catch {
    toast({
      title: `Could not copy the ${what.toLowerCase()}`,
      status: "error",
    })
  }
}

export function QrOrderingSettings({
  restaurantName,
  children,
}: {
  restaurantName: string
  /** Shown between the switches and the codes. */
  children?: ReactNode
}) {
  const { has } = usePlanAccess()
  const settingsQuery = useQuery(GUEST_ORDERING_SETTINGS)
  const pointsQuery = useQuery(ORDER_POINTS)
  // The settings have no id, so the cache can't match the answer to the query.
  const [updateSettings] = useMutation(UPDATE_GUEST_ORDERING_SETTINGS, {
    update: (cache, { data }) => {
      if (!data) return
      cache.writeQuery({
        query: GUEST_ORDERING_SETTINGS,
        data: { guestOrderingSettings: data.updateGuestOrderingSettings },
      })
    },
  })
  const [saving, setSaving] = useState<SettingKey | null>(null)
  const [tapCards, setTapCards] = useState(false)

  const settings = settingsQuery.data?.guestOrderingSettings
  const points = pointsQuery.data?.orderPoints ?? []
  const tables = points.filter((point) => point.kind === "TABLE")
  const allowed = (key: SettingKey) => has(...TOGGLE_FEATURES[key])
  const toggles = TOGGLES.filter(
    ({ key }) => key !== "roomChargeEnabled" || settings?.roomOrderingEnabled
  )

  async function toggle(key: SettingKey, value: boolean) {
    if (!settings) return
    setSaving(key)
    try {
      await updateSettings({
        variables: { input: { [key]: value } },
        optimisticResponse: {
          updateGuestOrderingSettings: {
            __typename: "GuestOrderingSettings",
            ...settings,
            [key]: value,
          } as GuestOrderingSettings,
        },
      })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not save the setting."),
        status: "error",
      })
    } finally {
      setSaving(null)
    }
  }

  async function saveTips(tipPercents: number[]) {
    try {
      await updateSettings({ variables: { input: { tipPercents } } })
      toast({ title: "Suggested tips saved", status: "success" })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not save the suggested tips."),
        status: "error",
      })
    }
  }

  async function saveRoundReminder(roundReminderMinutes: number) {
    try {
      await updateSettings({ variables: { input: { roundReminderMinutes } } })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not save the reminder."),
        status: "error",
      })
    }
  }

  return (
    <>
      <SettingsHeader
        title="QR ordering"
        description="Let guests order and pay from their phone by scanning a code on the table or at the counter."
      />
      <SettingsBody>
        {settingsQuery.loading && !settings ? (
          <LoadingState label="QR ordering" />
        ) : settingsQuery.error || !settings ? (
          <ErrorState
            title="Could not load QR ordering settings"
            onRetry={() => settingsQuery.refetch()}
          />
        ) : (
          <>
            {!settings.paystackConnected && (
              <p
                role="note"
                className="mt-6 flex gap-2 rounded-md bg-amber-500/10 p-3 text-xs leading-5 text-amber-800 dark:text-amber-200"
              >
                <WarningCircleIcon className="mt-0.5 size-4 shrink-0" />
                Guests can't pay online until the owner connects Paystack in
                Settings → Payouts. Cash at the table still works.
              </p>
            )}
            {toggles.map((item) => (
              <SettingRow
                key={item.key}
                title={item.title}
                description={
                  allowed(item.key)
                    ? item.description
                    : "This isn't in your plan."
                }
              >
                <Switch
                  aria-label={item.title}
                  checked={allowed(item.key) && settings[item.key]}
                  disabled={saving === item.key || !allowed(item.key)}
                  onCheckedChange={(value) => void toggle(item.key, value)}
                />
              </SettingRow>
            ))}
            {settings.tipsEnabled && allowed("tipsEnabled") && (
              <TipPercentsRow
                key={settings.tipPercents.join()}
                percents={settings.tipPercents}
                onSave={saveTips}
              />
            )}
            <RoundReminderRow
              minutes={settings.roundReminderMinutes}
              allowed={has("QR_TABLE_ORDERING", "QR_WALK_IN_ORDERING")}
              onSave={saveRoundReminder}
            />
            {settings.paystackWebhookUrl && (
              <SettingRow
                title="Paystack webhook"
                description="Paste this into your Paystack dashboard under Settings → API Keys & Webhooks, so guest payments are confirmed even if the guest closes their phone."
              >
                <div className="flex w-full min-w-0 gap-2">
                  <Input
                    readOnly
                    aria-label="Paystack webhook URL"
                    value={settings.paystackWebhookUrl}
                    onFocus={(event) => event.currentTarget.select()}
                    className="min-w-0 flex-1 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Copy webhook URL"
                    onClick={() =>
                      void copyText(
                        settings.paystackWebhookUrl ?? "",
                        "Webhook URL"
                      )
                    }
                  >
                    <CopyIcon />
                  </Button>
                </div>
              </SettingRow>
            )}
          </>
        )}

        {children}

        <section aria-labelledby="qr-codes-heading" className="py-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="qr-codes-heading" className="text-sm font-medium">
                QR codes
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                One code per table or hotel room, plus one for walk-in guests.
                Print them and stick them where guests can scan.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!points.some((point) => point.active)}
              onClick={() =>
                printQrCodes(
                  restaurantName,
                  points
                    .filter((point) => point.active)
                    .map((point) => cardFor(point, tapCards))
                )
              }
            >
              <PrinterIcon />
              Print all
            </Button>
          </div>
          <label className="mt-3 flex items-center gap-3 text-xs leading-5 text-muted-foreground">
            <Switch
              aria-label="Cards for stands with NFC tags"
              checked={tapCards}
              onCheckedChange={setTapCards}
            />
            Print “Tap or scan” cards, for stands that also have an NFC tag
          </label>
          <AddOrderPoint />
          <AreasOrdering tables={tables} />
          {pointsQuery.loading && !pointsQuery.data ? (
            <LoadingState label="QR codes" />
          ) : pointsQuery.error ? (
            <ErrorState
              title="Could not load QR codes"
              onRetry={() => pointsQuery.refetch()}
            />
          ) : points.length === 0 ? (
            <p className="mt-4 rounded-md border border-dashed border-border/70 p-4 text-center text-sm text-muted-foreground">
              No codes yet. Add your tables above.
            </p>
          ) : (
            <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2">
              {points.map((point) => (
                <OrderPointRow
                  key={point.id}
                  point={point}
                  tables={tables}
                  tapCards={tapCards}
                  restaurantName={restaurantName}
                />
              ))}
            </ul>
          )}
        </section>
      </SettingsBody>
    </>
  )
}

function AddOrderPoint() {
  const { t } = useLanguage()
  const [kind, setKind] = useState<OrderPointKind>("TABLE")
  const [label, setLabel] = useState("")
  const [area, setArea] = useState("")
  const [create, { loading }] = useMutation(CREATE_ORDER_POINT, {
    refetchQueries: [ORDER_POINTS],
    awaitRefetchQueries: true,
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    const name = label.trim()
    if (!name) return
    try {
      await create({
        variables: {
          input: { kind, label: name, area: area.trim() || null },
        },
      })
      setLabel("")
      toast({ title: `${name} added`, status: "success" })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not add the code."),
        status: "error",
      })
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mt-4 grid gap-2 rounded-md border border-border/70 p-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto]"
    >
      <div
        role="radiogroup"
        aria-label="Kind of code"
        className="flex rounded-md border border-border/70 p-0.5 text-xs font-semibold"
      >
        {(["TABLE", "ROOM", "WALK_IN"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={`flex-1 rounded px-3 py-1.5 whitespace-nowrap transition-colors ${kind === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            {t(KINDS[value].label)}
          </button>
        ))}
      </div>
      <Input
        aria-label="Name"
        placeholder={t(KINDS[kind].example)}
        value={label}
        maxLength={60}
        onChange={(event) => setLabel(event.target.value)}
      />
      <Input
        aria-label="Area (optional)"
        placeholder="Area, e.g. Patio (optional)"
        value={area}
        maxLength={60}
        onChange={(event) => setArea(event.target.value)}
      />
      <Button type="submit" disabled={loading || !label.trim()}>
        <PlusIcon />
        Add
      </Button>
    </form>
  )
}

function QrThumb({ url, label }: { url: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let current = true
    void qrDataUrl(url).then((value) => {
      if (current) setSrc(value)
    })
    return () => {
      current = false
    }
  }, [url])
  return src ? (
    <img
      src={src}
      alt={`QR code for ${label}`}
      className="size-16 shrink-0 rounded-sm border border-border/70 bg-white"
    />
  ) : (
    <span className="size-16 shrink-0 animate-pulse rounded-sm bg-muted" />
  )
}

function OrderPointRow({
  point,
  tables,
  tapCards,
  restaurantName,
}: {
  point: OrderPoint
  tables: OrderPoint[]
  tapCards: boolean
  restaurantName: string
}) {
  const { t } = useLanguage()
  const [editing, setEditing] = useState(false)
  const [label, setLabel] = useState(point.label)
  const [area, setArea] = useState(point.area ?? "")
  const [moving, setMoving] = useState(false)
  const [tagging, setTagging] = useState(false)
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [update, { loading: updating }] = useMutation(UPDATE_ORDER_POINT)
  const [rotate, { loading: rotating }] = useMutation(ROTATE_ORDER_POINT_TOKEN)

  async function save(input: { label?: string; area?: string | null }) {
    try {
      await update({ variables: { id: point.id, input } })
      return true
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not save the code."),
        status: "error",
      })
      return false
    }
  }

  async function rename(event: FormEvent) {
    event.preventDefault()
    const name = label.trim()
    if (!name) return
    if (await save({ label: name, area: area.trim() || null })) {
      setEditing(false)
    }
  }

  async function newCode() {
    try {
      await rotate({ variables: { id: point.id } })
      setConfirmRotate(false)
      toast({
        title: `New code for ${point.label}`,
        description:
          "Print it again, and write its NFC tag again if it has one. The old ones no longer work.",
        status: "success",
      })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not make a new code."),
        status: "error",
      })
    }
  }

  return (
    <li
      className={`flex flex-wrap items-center gap-3 rounded-md border border-border/70 p-3 ${takesOrders(point) ? "" : "opacity-60"}`}
    >
      <QrThumb url={point.url} label={point.label} />
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            onSubmit={(event) => void rename(event)}
            className="flex flex-wrap gap-2"
          >
            <Input
              aria-label="Name"
              value={label}
              maxLength={60}
              autoFocus
              onChange={(event) => setLabel(event.target.value)}
              className="w-32"
            />
            <Input
              aria-label="Area (optional)"
              placeholder="Area"
              value={area}
              maxLength={60}
              onChange={(event) => setArea(event.target.value)}
              className="w-32"
            />
            <Button type="submit" size="sm" disabled={updating}>
              <CheckIcon />
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setLabel(point.label)
                setArea(point.area ?? "")
                setEditing(false)
              }}
            >
              Cancel
            </Button>
          </form>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              {point.label}
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {t(KINDS[point.kind].label)}
              </span>
              {point.area && (
                <span className="text-xs font-normal text-muted-foreground">
                  {point.area}
                </span>
              )}
            </p>
            <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
              {point.url}
            </p>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center sm:gap-1">
        {confirmRotate ? (
          <>
            <span className="text-xs text-muted-foreground">
              The printed code and any NFC tag will stop working. A locked tag
              has to be replaced.
            </span>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={rotating}
              onClick={() => void newCode()}
            >
              Make new code
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setConfirmRotate(false)}
            >
              Keep
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Download ${point.label} QR code`}
              title="Download"
              onClick={() =>
                void downloadQrCard(
                  restaurantName,
                  cardFor(point, tapCards)
                ).catch(() =>
                  toast({
                    title: "Could not download the code. Print it instead.",
                    status: "error",
                  })
                )
              }
            >
              <DownloadSimpleIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Print ${point.label} QR code`}
              title="Print"
              onClick={() =>
                printQrCodes(restaurantName, [cardFor(point, tapCards)])
              }
            >
              <PrinterIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Copy ${point.label} link`}
              title="Copy link"
              onClick={() => void copyText(point.url, "Link")}
            >
              <CopyIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Write ${point.label} NFC tag`}
              title="Write tag"
              onClick={() => setTagging(true)}
            >
              <ContactlessPaymentIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Rename ${point.label}`}
              title="Rename"
              onClick={() => setEditing(true)}
            >
              <PencilSimpleIcon />
            </Button>
            {point.kind === "TABLE" && tables.length > 1 && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Move ${point.label} code to another table`}
                title="Move to another table"
                onClick={() => setMoving(true)}
              >
                <ArrowsLeftRightIcon />
              </Button>
            )}
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`New code for ${point.label}`}
              title="New code (if a printed one was copied or lost)"
              onClick={() => setConfirmRotate(true)}
            >
              <ArrowsClockwiseIcon />
            </Button>
          </>
        )}
        <OrderingSwitch
          label={`${point.label} accepts orders`}
          tables={[point]}
          className="ml-2"
        />
      </div>
      {tagging && <TagDialog point={point} onClose={() => setTagging(false)} />}
      {moving && (
        <MoveCodeDialog
          point={point}
          tables={tables}
          onClose={() => setMoving(false)}
        />
      )}
    </li>
  )
}
