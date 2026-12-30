import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { StatusBadge } from "@/components/ui/status-badge"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toaster"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import {
  AUTOMATED_ESTIMATE,
  AUTOMATED_MESSAGES,
  SAVE_AUTOMATED_MESSAGE,
} from "@/features/offers/automated-operations"
import type {
  AutomatedInput,
  AutomatedMessage,
  Journey,
} from "@/features/offers/automated-operations"
import { MAX_OFFER_TEXT } from "@/features/offers/operations"
import type { OfferTexts } from "@/features/offers/operations"
import { Results } from "@/features/offers/results"
import { useSettled } from "@/features/offers/use-settled"
import { VoucherSelect } from "@/features/offers/voucher-select"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"

const COPY: Record<Journey, { title: string; when: string }> = {
  WELCOME: {
    title: "Welcome",
    when: "A couple of hours after a guest's first visit.",
  },
  BIRTHDAY: {
    title: "Birthday offer",
    when: "On the guest's birthday, if they agreed to share it.",
  },
  MISS_YOU: {
    title: "We miss you",
    when: "When a guest hasn't visited for a while.",
  },
}

function EditMessage({
  saved,
  texts,
  onClose,
  onSaved,
}: {
  saved: AutomatedMessage
  texts: OfferTexts
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useLanguage()
  const [message, setMessage] = useState(saved.message)
  const [voucherId, setVoucherId] = useState(saved.voucherId)
  const [days, setDays] = useState(String(saved.days ?? ""))
  const [error, setError] = useState<string | null>(null)
  const [save, { loading: saving }] = useMutation(SAVE_AUTOMATED_MESSAGE)

  const input: AutomatedInput = {
    journey: saved.journey,
    enabled: false,
    message,
    voucherId,
    days: saved.days === null ? null : Number(days),
  }
  const written = JSON.stringify(input)
  const settled = useSettled(written)
  const {
    data,
    loading,
    error: problem,
  } = useQuery(AUTOMATED_ESTIMATE, {
    variables: { input: JSON.parse(settled) as AutomatedInput },
    skip: !message.trim(),
    fetchPolicy: "network-only",
  })
  // Only a cost worked out for exactly what is on screen may be agreed to.
  const estimate =
    settled === written && !loading && !problem
      ? data?.automatedMessageEstimate
      : undefined
  const each = estimate?.costEach ?? null

  async function submit(enabled: boolean) {
    setError(null)
    try {
      await save({
        variables: {
          input: {
            ...input,
            enabled,
            pricePerText: enabled ? texts.pricePerText : null,
          },
        },
      })
      toast({
        title: t(enabled ? "This message is on" : "Saved. This message is off"),
        status: "success",
      })
      onSaved()
      onClose()
    } catch (caught) {
      setError(t(mutationMessage(caught, "Could not save this.")))
    }
  }

  return (
    <PricingDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t(COPY[saved.journey].title)}
      description={t(COPY[saved.journey].when)}
      footer={
        <div className="grid gap-3">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={saving || !message.trim()}
              onClick={() => void submit(false)}
            >
              {t(saved.enabled ? "Turn off" : "Save, but keep off")}
            </Button>
            <Button
              disabled={saving || Boolean(texts.blocked) || each === null}
              onClick={() => void submit(true)}
            >
              {each === null
                ? t(saved.enabled ? "Save" : "Turn on")
                : t(
                    saved.enabled
                      ? "Save, at {cost} per guest"
                      : "Turn on, at {cost} per guest"
                  ).replace("{cost}", formatMoney(each))}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-5">
        {saved.days !== null && (
          <div className="grid gap-2">
            <Label htmlFor="journey-days">{t("Days without a visit")}</Label>
            <Input
              id="journey-days"
              inputMode="numeric"
              value={days}
              onChange={(event) =>
                setDays(event.target.value.replace(/\D/g, "").slice(0, 3))
              }
            />
            <p className="text-xs text-muted-foreground">
              {t(
                "Counts from when you turn this on. To reach guests who are already away, text the Not seen lately group."
              )}
            </p>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="journey-message">{t("Message")}</Label>
          <Textarea
            id="journey-message"
            value={message}
            maxLength={MAX_OFFER_TEXT}
            rows={4}
            onChange={(event) => setMessage(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {t(
              "Write {name} for the guest's first name. Your restaurant's name and a link to stop offers are always added."
            )}
          </p>
        </div>
        <VoucherSelect value={voucherId} onChange={setVoucherId} />
        <section
          aria-label={t("Cost")}
          aria-live="polite"
          className="grid gap-2 rounded-xl bg-muted/50 p-3 text-sm"
        >
          {!message.trim() ? (
            <p className="text-muted-foreground">
              {t("Write a message to see what it costs.")}
            </p>
          ) : problem && settled === written ? (
            <p className="text-destructive">{t(problem.message)}</p>
          ) : !estimate ? (
            <p className="text-muted-foreground">
              {t("Working out the cost…")}
            </p>
          ) : (
            <>
              <p className="w-fit max-w-full rounded-2xl rounded-bl-sm bg-background px-3 py-2 leading-5 [overflow-wrap:anywhere]">
                {estimate.example}
              </p>
              <p className="tabular-nums">
                {t("Texts per guest:")} <strong>{estimate.partsEach}</strong> ·{" "}
                {t("Guests a month, about:")}{" "}
                <strong>{estimate.monthlyGuests}</strong>
                {each !== null && (
                  <>
                    {" "}
                    · {t("Cost a month, about:")}{" "}
                    <strong>
                      {formatMoney(each * estimate.monthlyGuests)}
                    </strong>
                  </>
                )}
              </p>
            </>
          )}
        </section>
      </div>
    </PricingDialog>
  )
}

/** Messages that send themselves, each switched on by the owner. */
export function AutomatedMessages({
  texts,
  visitDays,
}: {
  texts: OfferTexts
  visitDays: number
}) {
  const { t } = useLanguage()
  const [editing, setEditing] = useState<AutomatedMessage | null>(null)
  const { data, previousData, error, refetch } = useQuery(AUTOMATED_MESSAGES, {
    variables: { visitDays },
    fetchPolicy: "cache-and-network",
  })
  const messages = (data ?? previousData)?.automatedMessages

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{t("Automatic messages")}</h2>
      {!messages ? (
        <p
          role={error ? "alert" : undefined}
          className="mt-3 text-sm text-muted-foreground"
        >
          {t(error ? "Could not load automatic messages." : "Loading…")}
        </p>
      ) : (
        <ul className="content-region mt-3 divide-y divide-border/60 rounded-md bg-card">
          {messages.map((message) => {
            const { title, when } = COPY[message.journey]
            const paused = message.priceWentUp || !message.voucherWorks
            return (
              <li key={message.journey} className="grid gap-3 px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 font-medium">
                      {t(title)}
                      <StatusBadge
                        tone={
                          message.enabled && !paused ? "success" : "neutral"
                        }
                      >
                        {t(!message.enabled ? "Off" : paused ? "Paused" : "On")}
                      </StatusBadge>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t(when)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t("Edit {name}").replace("{name}", t(title))}
                    onClick={() => setEditing(message)}
                  >
                    {t(message.enabled ? "Edit" : "Set up")}
                  </Button>
                </div>
                {message.enabled && paused && (
                  <p className="text-sm text-destructive">
                    {t(
                      message.priceWentUp
                        ? "The price of a text went up. Open this and save it to carry on at the new price."
                        : "Its discount code isn't active, so nothing is sent."
                    )}
                  </p>
                )}
                {(message.enabled || message.results.sent > 0) && (
                  <Results results={message.results} />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {editing && (
        <EditMessage
          saved={editing}
          texts={texts}
          onClose={() => setEditing(null)}
          onSaved={() => void refetch()}
        />
      )}
    </section>
  )
}
