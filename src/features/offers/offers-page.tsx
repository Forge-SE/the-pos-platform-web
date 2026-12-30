import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { Navigate } from "@tanstack/react-router"

import { ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { SectionPage } from "@/components/layout/section-page"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { StatusBadge } from "@/components/ui/status-badge"
import { toast } from "@/components/ui/toaster"
import { formatMoney, mutationMessage } from "@/features/menu/model"
import { AutomatedMessages } from "@/features/offers/automated-messages"
import { ComposeOffer } from "@/features/offers/compose-offer"
import { GroupDialog } from "@/features/offers/group-dialog"
import {
  CANCEL_CAMPAIGN,
  DELETE_GROUP,
  OFFERS,
} from "@/features/offers/operations"
import type {
  Campaign,
  CampaignInput,
  GuestGroup,
  OfferTexts,
} from "@/features/offers/operations"
import { Results } from "@/features/offers/results"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { sendsOffers } from "@/lib/permissions"

const VISIT_DAYS = [7, 14, 30]

function Spending({ texts }: { texts: OfferTexts }) {
  const { t } = useLanguage()
  return (
    <div className="mt-6 rounded-md bg-muted/40 p-4 text-sm">
      {texts.blocked && (
        <p role="status" className="mb-1 font-medium">
          {t(
            texts.blocked === "NO_PRICE"
              ? "The price of a text isn't set yet. You can prepare offers now and send them once it is."
              : "Texts can't be sent yet, because texting or the guest website isn't set up. You can prepare offers now."
          )}
        </p>
      )}
      <p className="text-muted-foreground tabular-nums">
        {texts.pricePerText !== null && (
          <>
            {t("Each text costs")} {formatMoney(texts.pricePerText)}.{" "}
          </>
        )}
        {t("This month:")} {texts.textsThisMonth} {t("texts")},{" "}
        {formatMoney(texts.costThisMonth)}.
      </p>
    </div>
  )
}

function CampaignRow({
  campaign,
  onEdit,
  onCancel,
}: {
  campaign: Campaign
  onEdit: () => void
  onCancel: () => void
}) {
  const { t, locale } = useLanguage()
  const draft = campaign.status === "DRAFT"
  return (
    <li className="grid gap-3 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          {t(campaign.segmentName)}{" "}
          <span className="text-xs font-normal text-muted-foreground">
            {new Date(campaign.sentAt ?? campaign.createdAt).toLocaleString(
              locale,
              { dateStyle: "medium", timeStyle: "short" }
            )}
          </span>
        </p>
        <StatusBadge tone={campaign.status === "SENT" ? "success" : "neutral"}>
          {draft
            ? t("Draft")
            : campaign.status === "CANCELLED"
              ? t("Stopped")
              : t(campaign.results.waiting ? "Sending" : "Sent")}
        </StatusBadge>
      </div>
      <p className="text-sm break-words text-muted-foreground">
        {campaign.message}
        {campaign.voucherCode && ` (${campaign.voucherCode})`}
      </p>
      {!draft && <Results results={campaign.results} />}
      {(draft ||
        (campaign.status === "SENT" && campaign.results.waiting > 0)) && (
        <div className="flex gap-2">
          {draft && (
            <Button size="sm" variant="outline" onClick={onEdit}>
              {t("Open draft")}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onCancel}>
            {t(draft ? "Delete" : "Stop the rest")}
          </Button>
        </div>
      )}
    </li>
  )
}

export function OffersPage() {
  const { t } = useLanguage()
  const allowed = sendsOffers(getAccessTokenProfile())
  const [visitDays, setVisitDays] = useState(14)
  const [composing, setComposing] = useState<
    (CampaignInput & { id: string | null }) | null
  >(null)
  const [group, setGroup] = useState<GuestGroup | "new" | null>(null)
  const { data, previousData, error, refetch } = useQuery(OFFERS, {
    variables: { visitDays },
    skip: !allowed,
    fetchPolicy: "cache-and-network",
  })
  const [cancel] = useMutation(CANCEL_CAMPAIGN)
  const [removeGroup] = useMutation(DELETE_GROUP)
  const shown = data ?? previousData

  if (!allowed) return <Navigate to="/overview" replace />

  async function change(action: () => Promise<unknown>) {
    try {
      await action()
    } catch (caught) {
      toast({
        title: t("Could not save this."),
        description: t(mutationMessage(caught, "Try again.")),
        status: "error",
      })
    }
    await refetch()
  }

  return (
    <SectionPage
      title="Offers"
      description="Text offers to guests who agreed to get them, and see who came back."
    >
      {!shown ? (
        error ? (
          <ErrorState title="Could not load offers." onRetry={refetch} />
        ) : (
          <p className="mt-6 text-sm text-muted-foreground">{t("Loading…")}</p>
        )
      ) : (
        <>
          <Spending texts={shown.offerTexts} />

          <section className="mt-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{t("Groups")}</h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setGroup("new")}
              >
                {t("New group")}
              </Button>
            </div>
            <ul className="content-region mt-3 divide-y divide-border/60 rounded-md bg-card">
              {shown.guestSegments.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <p className="text-sm">
                    <span className="font-medium">
                      {entry.readyMade ? t(entry.name) : entry.name}
                    </span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {t("Guests who agreed to offers:")} {entry.guests}
                    </span>
                  </p>
                  <div className="flex gap-2">
                    {!entry.readyMade && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t("Edit {name}").replace(
                            "{name}",
                            entry.name
                          )}
                          onClick={() => setGroup(entry)}
                        >
                          {t("Edit")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t("Delete {name}").replace(
                            "{name}",
                            entry.name
                          )}
                          onClick={() =>
                            void change(() =>
                              removeGroup({ variables: { id: entry.id } })
                            )
                          }
                        >
                          {t("Delete")}
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={t("Text {name}").replace(
                        "{name}",
                        entry.readyMade ? t(entry.name) : entry.name
                      )}
                      onClick={() =>
                        setComposing({
                          id: null,
                          segmentName: entry.name,
                          rules: entry.rules,
                          message: "",
                          voucherId: null,
                        })
                      }
                    >
                      {t("Write a text")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{t("Campaigns")}</h2>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {t("Count visits within")}
                <Select
                  items={VISIT_DAYS.map((days) => ({
                    value: days,
                    label: `${days} ${t("days")}`,
                  }))}
                  value={visitDays}
                  onValueChange={(days) => days && setVisitDays(days)}
                >
                  <SelectTrigger
                    size="sm"
                    aria-label={t("Count visits within")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VISIT_DAYS.map((days) => (
                      <SelectItem key={days} value={days}>
                        {days} {t("days")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {shown.smsCampaigns.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                {t("Nothing sent yet. Choose a group above to write to.")}
              </p>
            ) : (
              <ul className="content-region mt-3 divide-y divide-border/60 rounded-md bg-card">
                {shown.smsCampaigns.map((campaign) => (
                  <CampaignRow
                    key={campaign.id}
                    campaign={campaign}
                    onEdit={() => setComposing(campaign)}
                    onCancel={() =>
                      void change(() =>
                        cancel({ variables: { id: campaign.id } })
                      )
                    }
                  />
                ))}
              </ul>
            )}
          </section>

          <AutomatedMessages texts={shown.offerTexts} visitDays={visitDays} />

          {composing && (
            <ComposeOffer
              start={composing}
              groups={shown.guestSegments}
              texts={shown.offerTexts}
              onClose={() => setComposing(null)}
              onChanged={() => void refetch()}
            />
          )}
          {group && (
            <GroupDialog
              group={group === "new" ? null : group}
              onClose={() => setGroup(null)}
              onSaved={() => void refetch()}
            />
          )}
        </>
      )}
    </SectionPage>
  )
}
