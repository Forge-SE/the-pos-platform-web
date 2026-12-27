import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import {
  SettingRow,
  SettingsBody,
  SettingsHeader,
} from "@/components/settings/settings-layout"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"

interface Settings {
  /** The alerts this person turned off. */
  muted: string[]
  requestMinutes: number
}

const FIELDS = `muted requestMinutes`

const ALERT_SETTINGS = gql`
  query ManagerAlertSettings {
    managerAlertSettings { ${FIELDS} }
  }
`

const SET_ALERT = gql`
  mutation SetManagerAlert($alert: ManagerAlert!, $on: Boolean!) {
    setManagerAlert(alert: $alert, on: $on) { ${FIELDS} }
  }
`

const SET_MINUTES = gql`
  mutation SetRequestAlertMinutes($minutes: Int!) {
    setRequestAlertMinutes(minutes: $minutes) { ${FIELDS} }
  }
`

/** The most urgent during service first. */
const ALERTS = [
  {
    id: "WAITING_REQUESTS",
    title: "Guests kept waiting",
    description:
      "A table called a waiter, asked for the bill or wants to pay cash, and nobody has answered.",
  },
  {
    id: "PAYMENTS",
    title: "Payment problems",
    description:
      "A payment failed, still isn't confirmed after 10 minutes, or needs a refund.",
  },
  {
    id: "LOW_RATINGS",
    title: "Low ratings",
    description: "A guest gave their visit 3 stars or fewer.",
  },
  {
    id: "STATIONS",
    title: "Kitchen screens offline",
    description:
      "An order needs a station whose screen has stopped responding.",
  },
  {
    id: "DELIVERY",
    title: "Delivery orders",
    description: "An order is waiting, was missed or was cancelled.",
  },
  {
    id: "PAID_QR_ORDERS",
    title: "New paid QR orders",
    description: "A walk-in guest ordered and paid from their phone.",
  },
  {
    id: "STOCK",
    title: "Low stock",
    description: "An item is at or below its reorder level.",
  },
  {
    id: "VOIDS_AND_CASH",
    title: "Large voids and cash differences",
    description:
      "A large order was voided, or counted cash didn't match at the end of a shift.",
  },
  {
    id: "FAILED_TEXTS",
    title: "Texts that didn't send",
    description: "A receipt, order-ready or payment text wasn't delivered.",
  },
]

const MINUTES = [2, 3, 5, 10, 15, 20, 30]

/** Which alerts the signed-in manager gets, and how long guests may wait. */
export function AlertSettings() {
  const { t } = useLanguage()
  const { data, error, refetch } = useQuery<{ managerAlertSettings: Settings }>(
    ALERT_SETTINGS
  )
  const settings = data?.managerAlertSettings
  const [setAlert, alert] = useMutation<{ setManagerAlert: Settings }>(
    SET_ALERT,
    {
      update: (cache, { data: saved }) => {
        if (saved)
          cache.writeQuery({
            query: ALERT_SETTINGS,
            data: { managerAlertSettings: saved.setManagerAlert },
          })
      },
    }
  )
  const [setMinutes, minutes] = useMutation<{
    setRequestAlertMinutes: Settings
  }>(SET_MINUTES, {
    update: (cache, { data: saved }) => {
      if (saved)
        cache.writeQuery({
          query: ALERT_SETTINGS,
          data: { managerAlertSettings: saved.setRequestAlertMinutes },
        })
    },
  })

  function save(saving: Promise<unknown>) {
    saving.catch((caught) =>
      toast({
        title: t(mutationMessage(caught, "Could not save this.")),
        status: "error",
      })
    )
  }

  const choices = settings
    ? [...new Set([...MINUTES, settings.requestMinutes])].sort((a, b) => a - b)
    : []

  return (
    <>
      <SettingsHeader
        title="Alerts"
        description="Choose what you're told about while you work. This is only for you, on every device you sign in on. Security, billing and offline order conflicts always arrive."
      />
      <SettingsBody>
        {settings ? (
          <>
            {ALERTS.map(({ id, title, description }) => (
              <SettingRow key={id} title={title} description={description}>
                <Switch
                  aria-label={t(title)}
                  checked={!settings.muted.includes(id)}
                  disabled={alert.loading}
                  onCheckedChange={(on) =>
                    save(setAlert({ variables: { alert: id, on } }))
                  }
                />
              </SettingRow>
            ))}
            <SettingRow
              title="How long guests can wait"
              description="Managers are told when nobody answers a table in this time. This applies to the whole restaurant."
            >
              <Select
                value={String(settings.requestMinutes)}
                disabled={minutes.loading}
                onValueChange={(value) =>
                  save(setMinutes({ variables: { minutes: Number(value) } }))
                }
              >
                <SelectTrigger
                  className="w-40"
                  aria-label={t("How long guests can wait")}
                >
                  <SelectValue>
                    {(value) => `${String(value)} ${t("minutes")}`}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {choices.map((count) => (
                    <SelectItem key={count} value={String(count)}>
                      {`${count} ${t("minutes")}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingRow>
          </>
        ) : error ? (
          <ErrorState
            title="Could not load your alerts"
            onRetry={() => refetch()}
          />
        ) : (
          <LoadingState label="alerts" />
        )}
      </SettingsBody>
    </>
  )
}
