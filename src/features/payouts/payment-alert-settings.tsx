import { useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { TrashIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { SettingRow } from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import { cedisToPesewas, mutationMessage } from "@/features/menu/model"

interface Recipient {
  name: string
  phone: string
}

interface Settings {
  enabled: boolean
  /** In pesewas. */
  minimumAmount: number
  recipients: Recipient[]
}

/** The same settings while they are being typed. */
interface Draft extends Omit<Settings, "minimumAmount"> {
  minimum: string
}

/** Same limit as the API. */
const MAX_RECIPIENTS = 5

const PAYMENT_ALERT_SETTINGS = gql`
  query PaymentAlertSettings {
    paymentAlertSettings {
      enabled
      minimumAmount
      recipients {
        name
        phone
      }
    }
  }
`

const UPDATE_PAYMENT_ALERT_SETTINGS = gql`
  mutation UpdatePaymentAlertSettings($input: PaymentAlertSettingsInput!) {
    updatePaymentAlertSettings(input: $input) {
      enabled
      minimumAmount
      recipients {
        name
        phone
      }
    }
  }
`

function draftOf(settings: Settings): Draft {
  return {
    enabled: settings.enabled,
    minimum: settings.minimumAmount
      ? (settings.minimumAmount / 100).toFixed(2)
      : "",
    recipients: settings.recipients.map(({ name, phone }) => ({ name, phone })),
  }
}

/** Owners only. Who is texted when a payment is confirmed, and from what amount. */
export function PaymentAlertSettings() {
  const { t } = useLanguage()
  const [edited, setEdited] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { data, error: loadError } = useQuery<{
    paymentAlertSettings: Settings
  }>(PAYMENT_ALERT_SETTINGS)
  const [save, { loading: saving }] = useMutation<{
    updatePaymentAlertSettings: Settings
  }>(UPDATE_PAYMENT_ALERT_SETTINGS, {
    update(cache, { data: saved }) {
      if (saved)
        cache.writeQuery({
          query: PAYMENT_ALERT_SETTINGS,
          data: { paymentAlertSettings: saved.updatePaymentAlertSettings },
        })
    },
  })
  const draft = edited ?? (data ? draftOf(data.paymentAlertSettings) : null)

  function change(next: Partial<Draft>) {
    if (!draft) return
    setError(null)
    setEdited({ ...draft, ...next })
  }

  function changeRecipient(index: number, next: Partial<Recipient>) {
    change({
      recipients: draft?.recipients.map((recipient, at) =>
        at === index ? { ...recipient, ...next } : recipient
      ),
    })
  }

  async function submit() {
    if (!draft) return
    setError(null)
    const minimumAmount = draft.minimum.trim()
      ? cedisToPesewas(draft.minimum)
      : 0
    if (minimumAmount === null) {
      setError(t("Enter the minimum in cedis, for example 50 or 50.00."))
      return
    }
    try {
      await save({
        variables: {
          input: {
            enabled: draft.enabled,
            minimumAmount,
            recipients: draft.recipients,
          },
        },
      })
      setEdited(null)
      toast({ title: t("Payment texts saved"), status: "success" })
    } catch (caught) {
      setError(t(mutationMessage(caught, "Could not save this.")))
    }
  }

  return (
    <SettingRow
      title="Payment texts"
      description="Get an SMS when a mobile money or QR payment is confirmed. Texts cost money: each person on the list gets one for every payment at or above the minimum."
    >
      {!draft ? (
        <p
          role={loadError ? "alert" : undefined}
          className="text-xs text-muted-foreground"
        >
          {t(loadError ? "Could not load payment texts." : "Loading…")}
        </p>
      ) : (
        <form
          className="flex w-full max-w-sm flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Switch
            checked={draft.enabled}
            aria-label={t("Payment texts")}
            onCheckedChange={(enabled) =>
              change({
                enabled,
                recipients:
                  enabled && draft.recipients.length === 0
                    ? [{ name: "", phone: "" }]
                    : draft.recipients,
              })
            }
          />
          {(draft.enabled || draft.recipients.length > 0) && (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-xs font-medium">
                  {t("Who gets a text")}
                </legend>
                {draft.recipients.map((recipient, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      required
                      maxLength={60}
                      value={recipient.name}
                      placeholder={t("Name")}
                      aria-label={`${t("Name")} ${index + 1}`}
                      onChange={(event) =>
                        changeRecipient(index, { name: event.target.value })
                      }
                    />
                    <Input
                      required
                      type="tel"
                      value={recipient.phone}
                      placeholder="024 123 4567"
                      aria-label={`${t("Mobile number")} ${index + 1}`}
                      onChange={(event) =>
                        changeRecipient(index, { phone: event.target.value })
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${t("Remove")} ${index + 1}`}
                      onClick={() =>
                        change({
                          recipients: draft.recipients.filter(
                            (_, at) => at !== index
                          ),
                        })
                      }
                    >
                      <TrashIcon aria-hidden="true" />
                    </Button>
                  </div>
                ))}
                {draft.recipients.length < MAX_RECIPIENTS && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={() =>
                      change({
                        recipients: [
                          ...draft.recipients,
                          { name: "", phone: "" },
                        ],
                      })
                    }
                  >
                    {t("Add person")}
                  </Button>
                )}
              </fieldset>
              <div>
                <Label htmlFor="payment-alert-minimum" className="text-xs">
                  {t("Minimum payment (GHS)")}
                </Label>
                <Input
                  id="payment-alert-minimum"
                  className="mt-2"
                  inputMode="decimal"
                  value={draft.minimum}
                  placeholder="0.00"
                  aria-describedby="payment-alert-minimum-help"
                  onChange={(event) => change({ minimum: event.target.value })}
                />
                <p
                  id="payment-alert-minimum-help"
                  className="mt-1 text-xs text-muted-foreground"
                >
                  {t("Leave empty to be texted about every payment.")}
                </p>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          {edited && (
            <Button type="submit" className="self-start" disabled={saving}>
              {t(saving ? "Saving…" : "Save")}
            </Button>
          )}
        </form>
      )}
    </SettingRow>
  )
}
