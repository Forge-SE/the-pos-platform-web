import { useLanguage } from "@/components/language-provider"
import { formatMoney } from "@/features/menu/model"
import type { TextResults } from "@/features/offers/operations"

/** What a set of texts led to. */
export function Results({ results }: { results: TextResults }) {
  const { t } = useLanguage()
  const facts = [
    ["Sent", results.sent],
    ["Came back", results.visited],
    ["Cost", formatMoney(results.cost)],
    ...(results.waiting ? [["Waiting", results.waiting]] : []),
    ...(results.notSent ? [["Not sent", results.notSent]] : []),
  ]
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted-foreground">{t(String(label))}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
