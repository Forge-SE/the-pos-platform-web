import { useMemo } from "react"
import { useLanguage } from "@/components/language-provider"
import { AdaptiveDialogPopup } from "@/components/mobile/adaptive-dialog-popup"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { Dialog } from "@base-ui/react/dialog"
import { PrinterIcon, XIcon } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { EmptyState, ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { DigitalReceipt } from "./digital-receipt"
import type { ReceiptDetails } from "./digital-receipt"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { qrSvg, svgDataUrl } from "@/features/qr-ordering/qr-art"
import { uiAction } from "@/lib/analytics/ui-actions"

const RETRY_RECEIPT = gql`
  mutation RetryOrderReceipt($orderId: ID!) {
    reprintReceipt(orderId: $orderId) {
      id
      status
    }
  }
`

const RECEIPT_QUERY = gql`
  query OrderReceipt($orderId: ID!) {
    receipt(orderId: $orderId) {
      id
      receiptNumber
      status
      text
      payUrl
      details {
        restaurantName
        restaurantAddress
        restaurantLogoUrl
        currency
        orderId
        ticketNumber
        diningType
        deliveryAddress
        createdAt
        lines {
          name
          quantity
          unitPrice
          lineTotal
          notes
          modifiers
        }
        subtotal
        discount
        isComp
        taxAmount
        taxes {
          name
          rateBps
          amount
          inclusive
        }
        tip
        total
        paymentMethod
        amountPaid
        cashReceived
        changeDue
      }
    }
  }
`

interface ReceiptData {
  receipt: {
    id: string
    receiptNumber: string
    status: string
    text: string
    /** What the bill's QR code opens. Null once there is nothing to pay by phone. */
    payUrl: string | null
    details: ReceiptDetails
  } | null
}

export function ReceiptDialog({
  orderId,
  open,
  onOpenChange,
}: {
  orderId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data, loading, error, refetch } = useQuery<ReceiptData>(
    RECEIPT_QUERY,
    {
      skip: !open || !orderId,
      variables: { orderId: orderId ?? "" },
      fetchPolicy: "network-only",
    }
  )
  const receipt =
    data?.receipt?.details.orderId === orderId ? data.receipt : null
  const { t } = useLanguage()
  const payUrl = receipt?.payUrl
  const payCode = useMemo(
    () => (payUrl ? svgDataUrl(qrSvg(payUrl)) : null),
    [payUrl]
  )
  const [retryReceipt, { loading: retrying }] = useMutation(RETRY_RECEIPT)
  async function retryDelivery() {
    if (!orderId || retrying) return
    try {
      await retryReceipt({ variables: { orderId } })
      toast({
        title: "Receipt retry queued",
        description: "Payment status is unchanged.",
        status: "success",
      })
      await refetch()
    } catch (caught) {
      toast({
        title: "Couldn’t retry receipt delivery",
        description: mutationMessage(
          caught,
          "Payment status is unchanged. You can still print the digital receipt."
        ),
        status: "error",
      })
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="motion-backdrop fixed inset-0 z-50 bg-black/40 print:hidden" />
        <AdaptiveDialogPopup className="fixed top-1/2 left-1/2 z-50 flex max-h-[min(92svh,760px)] w-[min(24rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-lg print:static print:max-h-none print:w-full print:translate-none print:border-0 print:shadow-none">
          <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 print:hidden">
            <div>
              <Dialog.Title className="text-base font-semibold tracking-[-0.02em]">
                {t(payCode ? "Bill" : "Receipt")}{" "}
                {receipt ? `#${receipt.receiptNumber}` : ""}
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted-foreground">
                {t(
                  payCode
                    ? "Guests scan the code to pay this order by phone."
                    : "Your digital copy, ready to view or print."
                )}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close receipt"
              className="flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </Dialog.Close>
          </div>
          <div className="content-region min-h-0 flex-1 overflow-y-auto bg-muted/30 p-4 print:overflow-visible print:p-0">
            {loading && !receipt ? (
              <LoadingState label="receipt" />
            ) : error ? (
              <ErrorState
                title="Couldn’t load the receipt."
                onRetry={refetch}
              />
            ) : receipt ? (
              <>
                {payCode && (
                  <div className="mb-3 rounded-xl border border-border/70 bg-white p-4 text-center text-black print:hidden">
                    <img
                      src={payCode}
                      alt={t("QR code to pay this bill")}
                      className="mx-auto size-44"
                    />
                    <p className="mt-2 text-sm font-semibold">
                      {t("Scan to pay this bill")}
                    </p>
                  </div>
                )}
                <div className="print:hidden">
                  <DigitalReceipt
                    receiptNumber={receipt.receiptNumber}
                    details={receipt.details}
                  />
                </div>
                <div className="hidden print:block">
                  {receipt.details.restaurantLogoUrl && (
                    <img
                      src={receipt.details.restaurantLogoUrl}
                      alt={`${receipt.details.restaurantName} logo`}
                      className="mx-auto mb-2 size-16 object-contain"
                    />
                  )}
                  <pre className="receipt-print mx-auto hidden w-fit font-mono text-[11px] leading-[1.5] whitespace-pre text-black print:block">
                    {receipt.text}
                  </pre>
                  {payCode && (
                    <div className="text-center text-[11px] text-black">
                      <img src={payCode} alt="" className="mx-auto size-40" />
                      {t("Scan to pay this bill")}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <EmptyState
                title="No receipt is available for this order yet."
                action={
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => void refetch().catch(() => {})}
                  >
                    Check again
                  </Button>
                }
              />
            )}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-border/60 p-3 print:hidden">
            <Button
              className="flex-1"
              disabled={!receipt || loading || Boolean(error)}
              {...uiAction("receipt_printed")}
              onClick={() => {
                if (!receipt) return
                const printWindow = window.open(
                  "",
                  "_blank",
                  "width=420,height=720"
                )
                if (!printWindow) {
                  toast({
                    title: "Allow popups to print the receipt",
                    status: "error",
                  })
                  return
                }
                printWindow.opener = null
                printWindow.document.title = `Receipt ${receipt.receiptNumber}`
                const style = printWindow.document.createElement("style")
                style.textContent =
                  "body{margin:16px;background:white;color:black}pre{font:11px/1.5 monospace;white-space:pre;width:fit-content;margin:auto}figure{margin:0;text-align:center;font:12px/1.5 monospace}img{width:40mm;height:40mm}@page{margin:8mm}"
                printWindow.document.head.append(style)
                const text = printWindow.document.createElement("pre")
                text.textContent = receipt.text
                printWindow.document.body.append(text)
                if (payCode) {
                  const code = printWindow.document.createElement("figure")
                  const image = printWindow.document.createElement("img")
                  image.src = payCode
                  code.append(image, document.createElement("br"))
                  code.append(t("Scan to pay this bill"))
                  printWindow.document.body.append(code)
                }
                printWindow.setTimeout(() => {
                  if (printWindow.closed) return
                  printWindow.focus()
                  printWindow.print()
                }, 150)
                onOpenChange(false)
              }}
            >
              <PrinterIcon aria-hidden="true" data-icon="inline-start" />
              {t(payCode ? "Print bill" : "Print receipt")}
            </Button>
            <Button
              variant="outline"
              disabled={!receipt || loading || retrying || Boolean(error)}
              onClick={() => void retryDelivery()}
              {...uiAction("receipt_delivery_retried")}
            >
              {retrying ? "Queueing…" : "Retry delivery"}
            </Button>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </AdaptiveDialogPopup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
