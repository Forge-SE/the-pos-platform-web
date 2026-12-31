import { useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { campaignValue, DISCOUNTS_QUERY } from "@/features/pricing/model"
import type { Campaign as Discount } from "@/features/pricing/model"

const NONE = "none"

/** An active discount code to put in an offer, or none. */
export function VoucherSelect({
  value,
  onChange,
}: {
  value: string | null
  onChange: (id: string | null) => void
}) {
  const { t } = useLanguage()
  const { data } = useQuery<{ discountCampaigns: Discount[] }>(
    DISCOUNTS_QUERY,
    { fetchPolicy: "cache-and-network" }
  )
  const codes = (data?.discountCampaigns ?? []).filter(
    ({ id, scheduleType, status }) =>
      scheduleType === "CODE" && (status === "ACTIVE" || id === value)
  )
  const items = [
    { value: NONE, label: t("No discount code") },
    ...codes.map((code) => ({
      value: code.id,
      label: `${code.code} (${campaignValue(code)})`,
    })),
  ]
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">{t("Discount code")}</span>
      <Select
        items={items}
        value={value ?? NONE}
        onValueChange={(next) => onChange(next === NONE ? null : next)}
      >
        <SelectTrigger className="w-full" aria-label={t("Discount code")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {t(
          "Guests give the code at the till. Codes don't work on QR orders yet."
        )}
      </p>
    </div>
  )
}
