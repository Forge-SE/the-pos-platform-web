import { CheckIcon, StorefrontIcon } from "@phosphor-icons/react"
import type { ReactNode } from "react"

import { MotionList } from "@/components/motion/motion-list"
import { MotionValue } from "@/components/motion/motion-value"
import { useGuestLanguage } from "@/features/guest/guest-language"
import { formatMoney } from "@/features/guest/money"
import type { GuestBill } from "@/features/guest/operations"

/** How much of the table's bill is paid or being paid, and by whom. */
export function BillProgress({
  bill,
  currency,
}: {
  bill: GuestBill
  currency: string
}) {
  const { t } = useGuestLanguage()
  if (bill.paid === 0 && bill.beingPaid === 0) return null
  const part = (amount: number) =>
    bill.total > 0 ? Math.min(1, amount / bill.total) : 0
  return (
    <section aria-label={t("Who has paid")} className="motion-enter space-y-3">
      <div
        role="progressbar"
        aria-label={t("Bill paid")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(part(bill.paid) * 100)}
        className="relative h-2.5 overflow-hidden rounded-full bg-neutral-100"
      >
        <span
          style={{ transform: `scaleX(${part(bill.paid + bill.beingPaid)})` }}
          className="absolute inset-0 origin-left rounded-full bg-amber-300 transition-transform duration-(--motion-slow)"
        />
        <span
          style={{ transform: `scaleX(${part(bill.paid)})` }}
          className="absolute inset-0 origin-left rounded-full bg-emerald-500 transition-transform duration-(--motion-slow)"
        />
      </div>
      <MotionList className="space-y-2">
        {bill.payers.map((payer) => {
          const name = payer.mine ? t("You") : (payer.name ?? t("A guest"))
          return (
            <Row
              key={payer.id}
              id={payer.id}
              icon={name.slice(0, 1).toUpperCase()}
              name={name}
              amount={formatMoney(payer.amount, currency)}
            >
              <MotionValue value={payer.status}>
                {payer.status === "PAID" ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckIcon weight="bold" className="size-3.5" />
                    {t("Paid")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-800">
                    <span className="motion-attention size-2 rounded-full bg-amber-500" />
                    {t("Paying now")}
                  </span>
                )}
              </MotionValue>
            </Row>
          )
        })}
        {bill.paidWithStaff > 0 ? (
          <Row
            id="staff"
            icon={<StorefrontIcon className="size-4" />}
            name={t("Paid with staff")}
            amount={formatMoney(bill.paidWithStaff, currency)}
          />
        ) : null}
      </MotionList>
    </section>
  )
}

function Row({
  id,
  icon,
  name,
  amount,
  children,
}: {
  id: string
  icon: ReactNode
  name: string
  amount: string
  children?: ReactNode
}) {
  return (
    <li data-motion-id={id} className="flex items-center gap-3 text-sm">
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-full bg-neutral-100 text-xs font-bold"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{name}</span>
        {children ? (
          <span className="block text-xs font-medium">{children}</span>
        ) : null}
      </span>
      <span className="shrink-0 tabular-nums">{amount}</span>
    </li>
  )
}
