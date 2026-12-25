import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"
import { Dialog } from "@base-ui/react/dialog"
import { CopyIcon, ShareNetworkIcon, XIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { AdaptiveDialogPopup } from "@/components/mobile/adaptive-dialog-popup"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toaster"
import { receiptRows, receiptText } from "./model"
import type { LedgerPayment } from "./model"

const RESTAURANT_NAME: TypedDocumentNode<{ restaurant: { name: string } }> =
  gql`
    query PaymentReceiptRestaurant {
      restaurant {
        name
      }
    }
  `

export function PaymentReceipt({
  payment,
  onClose,
}: {
  payment: LedgerPayment | null
  onClose: () => void
}) {
  const { t, locale } = useLanguage()
  const { data } = useQuery(RESTAURANT_NAME, { skip: !payment })
  const text = payment
    ? receiptText(data?.restaurant.name ?? "Ovaal", payment, t, locale)
    : ""
  const canShare = "share" in navigator

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: t("Receipt copied"), status: "success" })
    } catch {
      toast({ title: t("Couldn’t copy the receipt"), status: "error" })
    }
  }

  async function share() {
    try {
      await navigator.share({ title: t("Payment receipt"), text })
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error).name !== "AbortError") await copy()
    }
  }

  return (
    <Dialog.Root
      open={Boolean(payment)}
      onOpenChange={(open) => !open && onClose()}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="motion-backdrop fixed inset-0 z-50 bg-black/40" />
        <AdaptiveDialogPopup
          mobileClassName="px-5"
          className="fixed top-1/2 left-1/2 z-50 max-h-[min(90svh,720px)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border/70 bg-card p-5 shadow-lg"
        >
          {payment && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Dialog.Title className="text-lg font-semibold tracking-[-0.03em]">
                    {t("Payment receipt")}
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                    {data?.restaurant.name}
                  </Dialog.Description>
                </div>
                <Dialog.Close
                  aria-label={t("Close receipt")}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted"
                >
                  <XIcon aria-hidden="true" className="size-4" />
                </Dialog.Close>
              </div>
              <dl className="mt-4 divide-y divide-border/70 text-sm">
                {receiptRows(payment, t, locale).map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 py-2">
                    <dt className="shrink-0 text-muted-foreground">{label}</dt>
                    <dd className="text-right font-medium break-all tabular-nums">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {payment.method === "MOMO" && (
                <p className="mt-3 text-xs leading-5 text-muted-foreground">
                  {t(
                    payment.transactionId
                      ? "The network can look this payment up by its transaction ID."
                      : "Paystack can look this payment up by its reference."
                  )}
                </p>
              )}
              {payment.status === "NO_ORDER" && (
                <p className="mt-3 text-sm">
                  {t(
                    "This money came in after the order was cancelled or already paid. Refund it from Paystack."
                  )}
                </p>
              )}
              <div className="mt-5 flex gap-2">
                {canShare && (
                  <Button
                    size="lg"
                    className="flex-1"
                    onClick={() => void share()}
                  >
                    <ShareNetworkIcon aria-hidden data-icon="inline-start" />
                    {t("Share receipt")}
                  </Button>
                )}
                <Button
                  size="lg"
                  variant={canShare ? "outline" : "default"}
                  className="flex-1"
                  onClick={() => void copy()}
                >
                  <CopyIcon aria-hidden data-icon="inline-start" />
                  {t("Copy receipt")}
                </Button>
              </div>
            </>
          )}
        </AdaptiveDialogPopup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
