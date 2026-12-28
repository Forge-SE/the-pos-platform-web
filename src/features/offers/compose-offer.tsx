import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toaster"
import {
  cedisToPesewas,
  formatMoney,
  mutationMessage,
} from "@/features/menu/model"
import {
  ESTIMATE,
  MAX_OFFER_TEXT,
  SAVE_CAMPAIGN,
  SEND_CAMPAIGN,
  sendableRules,
} from "@/features/offers/operations"
import type {
  CampaignInput,
  GuestGroup,
  OfferTexts,
} from "@/features/offers/operations"
import { useSettled } from "@/features/offers/use-settled"
import { VoucherSelect } from "@/features/offers/voucher-select"
import { PricingDialog } from "@/features/pricing/modals/pricing-dialog"

/** Writes an offer for a group, showing what it costs before it can be sent. */
export function ComposeOffer({
  start,
  groups,
  texts,
  onClose,
  onChanged,
}: {
  start: CampaignInput & { id: string | null }
  groups: GuestGroup[]
  texts: OfferTexts
  onClose: () => void
  onChanged: () => void
}) {
  const { t } = useLanguage()
  // Kept once saved, so trying again never makes a second campaign.
  const [draftId, setDraftId] = useState(start.id)
  const [groupName, setGroupName] = useState(start.segmentName)
  const [rules, setRules] = useState(sendableRules(start.rules))
  const [spent, setSpent] = useState(
    start.rules.minSpent ? String(start.rules.minSpent / 100) : ""
  )
  const [message, setMessage] = useState(start.message)
  const [voucherId, setVoucherId] = useState(start.voucherId)
  const [error, setError] = useState<string | null>(null)
  const [save, saving] = useMutation(SAVE_CAMPAIGN)
  const [send, sending] = useMutation(SEND_CAMPAIGN)
  const busy = saving.loading || sending.loading

  const input: CampaignInput = {
    segmentName: groupName,
    rules,
    message,
    voucherId,
  }
  const written = JSON.stringify(input)
  const settled = useSettled(written)
  const {
    data,
    loading,
    error: problem,
  } = useQuery(ESTIMATE, {
    variables: { input: JSON.parse(settled) as CampaignInput },
    skip: !message.trim(),
    fetchPolicy: "network-only",
  })
  // Only a cost worked out for exactly what is on screen may be agreed to.
  const estimate =
    settled === written && !loading && !problem
      ? data?.smsCampaignEstimate
      : undefined

  const names = groups.map(({ name }) => name)
  const options = names.includes(groupName) ? names : [groupName, ...names]

  function chooseGroup(name: string | null) {
    const group = groups.find((entry) => entry.name === name)
    if (!group) return
    setGroupName(group.name)
    setRules(sendableRules(group.rules))
    setSpent(group.rules.minSpent ? String(group.rules.minSpent / 100) : "")
  }

  async function keep() {
    const { data: saved } = await save({ variables: { id: draftId, input } })
    const id = saved?.saveSmsCampaign.id
    if (!id) throw new Error("Could not save this.")
    setDraftId(id)
    return id
  }

  async function submit(maxCost: number | null) {
    setError(null)
    try {
      const id = await keep()
      if (maxCost !== null) await send({ variables: { id, maxCost } })
      toast({
        title: t(
          maxCost === null ? "Draft saved" : "Your texts are on the way"
        ),
        status: "success",
      })
      onChanged()
      onClose()
    } catch (caught) {
      setError(t(mutationMessage(caught, "Could not save this.")))
      onChanged()
    }
  }

  const cost = estimate?.cost ?? null
  const canSend = !texts.blocked && cost !== null && cost > 0

  return (
    <PricingDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("Text an offer")}
      description={t("Only guests who agreed to offers get it.")}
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
              disabled={busy || !message.trim()}
              onClick={() => void submit(null)}
            >
              {t("Save draft")}
            </Button>
            <Button
              disabled={busy || !canSend}
              onClick={() => void submit(cost)}
            >
              {sending.loading
                ? t("Sending…")
                : canSend
                  ? t("Send for {cost}").replace("{cost}", formatMoney(cost))
                  : t("Send")}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-5">
        <div className="grid gap-2">
          <span className="text-sm font-medium">{t("Who gets it")}</span>
          <Select
            items={options.map((name) => ({ value: name, label: t(name) }))}
            value={groupName}
            onValueChange={chooseGroup}
          >
            <SelectTrigger className="w-full" aria-label={t("Who gets it")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((name) => (
                <SelectItem key={name} value={name}>
                  {t(name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {rules.notVisitedForDays !== undefined && (
          <div className="grid gap-2">
            <Label htmlFor="offer-away">{t("Days without a visit")}</Label>
            <Input
              id="offer-away"
              inputMode="numeric"
              value={rules.notVisitedForDays || ""}
              onChange={(event) =>
                setRules({
                  ...rules,
                  notVisitedForDays: Number(
                    event.target.value.replace(/\D/g, "").slice(0, 4)
                  ),
                })
              }
            />
          </div>
        )}
        {rules.minSpent !== undefined && (
          <div className="grid gap-2">
            <Label htmlFor="offer-spent">{t("Spent at least (GHS)")}</Label>
            <Input
              id="offer-spent"
              inputMode="decimal"
              value={spent}
              onChange={(event) => {
                setSpent(event.target.value)
                setRules({
                  ...rules,
                  minSpent: cedisToPesewas(event.target.value) ?? 0,
                })
              }}
            />
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="offer-message">{t("Message")}</Label>
          <Textarea
            id="offer-message"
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
                {t("Guests:")} <strong>{estimate.guests}</strong> ·{" "}
                {t("Texts:")} <strong>{estimate.parts}</strong>
                {cost !== null && (
                  <>
                    {" "}
                    · {t("Cost:")} <strong>{formatMoney(cost)}</strong>
                  </>
                )}
              </p>
              {estimate.guests === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t("Nobody in this group has agreed to offers yet.")}
                </p>
              ) : (
                estimate.parts > estimate.guests && (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "A long message, an emoji or some special letters make one message cost as much as several texts."
                    )}
                  </p>
                )
              )}
              <p className="text-xs text-muted-foreground">
                {t(
                  "Texts go out between {from}:00 and {to}:00. Later ones wait for the morning."
                )
                  .replace("{from}", String(texts.from))
                  .replace("{to}", String(texts.to))}
              </p>
            </>
          )}
        </section>
      </div>
    </PricingDialog>
  )
}
