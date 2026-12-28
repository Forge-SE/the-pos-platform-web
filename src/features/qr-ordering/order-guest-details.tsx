import { QrCodeIcon, WarningIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { codeLabel, formatPesewas } from "@/features/qr-ordering/labels"
import type { OrderGuestFields } from "@/features/qr-ordering/operations"

/** "Table 4", "Room 204" or "QR · Front counter" for orders placed from a QR code. */
export function OrderPointBadge({ order }: { order: OrderGuestFields }) {
  if (!order.orderPoint) return null
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-info px-1.5 py-0.5 text-[11px] font-semibold text-info-foreground">
      <QrCodeIcon aria-hidden="true" className="size-3" />
      {order.orderPoint.kind === "WALK_IN"
        ? `QR · ${order.orderPoint.label}`
        : order.orderPoint.label}
    </span>
  )
}

/** Whether a guest put this order on the table's tab, or which of the staff did. */
export function AddedBy({
  order,
}: {
  order: {
    channel: string
    createdBy?: { name: string } | null
    guestProfile?: { displayName: string | null } | null
  }
}) {
  const { t } = useLanguage()
  if (order.channel.startsWith("qr"))
    return (
      <span>
        {t("Added by")}{" "}
        <span className="ph-mask">
          {order.guestProfile?.displayName || t("a guest")}
        </span>{" "}
        ({t("QR")})
      </span>
    )
  if (!order.createdBy) return null
  return (
    <span>
      {t("Added by")} {order.createdBy.name}
    </span>
  )
}

/**
 * What a QR guest shared: allergies and diet the kitchen must see, and the
 * cash they said they'd hand over (so staff bring change). Their name is
 * already the order's customer name.
 */
export function OrderGuestDetails({
  order,
  className = "",
}: {
  order: OrderGuestFields
  className?: string
}) {
  const { t } = useLanguage()
  const profile = order.guestProfile
  const cash =
    order.declaredPayment?.method === "CASH" ? order.declaredPayment : null
  const toRoom = order.declaredPayment?.method === "ROOM"
  const allergies = profile?.allergies ?? []
  const dietary = profile?.dietaryPreferences ?? []
  if (
    allergies.length === 0 &&
    !profile?.allergyNotes &&
    dietary.length === 0 &&
    !cash?.cashTendered &&
    !toRoom
  )
    return null
  return (
    <div className={`grid gap-2 text-xs ${className}`}>
      {allergies.length > 0 || profile?.allergyNotes ? (
        <div
          role="note"
          className="rounded-lg bg-red-50 px-3 py-2 text-red-900 dark:bg-red-500/10 dark:text-red-100"
        >
          <p className="flex items-center gap-1.5 font-semibold">
            <WarningIcon
              aria-hidden="true"
              weight="fill"
              className="size-3.5"
            />
            Allergies: {allergies.map(codeLabel).join(", ") || "see note"}
          </p>
          {profile?.allergyNotes ? (
            <p className="ph-mask mt-0.5">{profile.allergyNotes}</p>
          ) : null}
        </div>
      ) : null}
      {dietary.length > 0 ? (
        <p className="flex flex-wrap gap-1">
          {dietary.map((code) => (
            <span
              key={code}
              className="rounded-md bg-success px-1.5 py-0.5 font-medium text-success-foreground"
            >
              {codeLabel(code)}
            </span>
          ))}
        </p>
      ) : null}
      {cash?.cashTendered ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <span className="font-semibold">Paying cash:</span>{" "}
          {formatPesewas(cash.cashTendered)}
          {cash.changeDue
            ? ` · bring ${formatPesewas(cash.changeDue)} change`
            : " · exact amount"}
        </p>
      ) : null}
      {toRoom ? (
        <p className="rounded-lg bg-info px-3 py-2 font-semibold text-info-foreground">
          {t("Charged to the guest’s room")}
        </p>
      ) : null}
    </div>
  )
}
