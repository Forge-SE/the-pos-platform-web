import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { ArrowsClockwiseIcon, BankIcon } from "@phosphor-icons/react"

import { ContentState, ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import { Button, buttonVariants } from "@/components/ui/button"
import { formatWhen } from "./model"
import type { usePayoutSync } from "./use-payouts"

/** What both payout views share: connecting, reading, and how fresh it is. */
export function PayoutShell({
  payouts,
  loading,
  error,
  onRetry,
  children,
}: {
  payouts: ReturnType<typeof usePayoutSync>
  loading: boolean
  error: boolean
  onRetry: () => void
  children: ReactNode
}) {
  const { t, locale } = useLanguage()
  const { status, sync, syncing, syncError } = payouts
  const info = status.data?.payoutStatus
  if (status.error && !info)
    return (
      <ErrorState
        title="Could not load payouts."
        onRetry={() => status.refetch()}
      />
    )
  if (!info) return <LoadingState label={t("payouts")} />
  if (!info.connected)
    return (
      <ContentState
        icon={<BankIcon />}
        title="Connect Paystack to see payouts"
        description="Payouts are read from your restaurant’s own Paystack account."
        action={
          <Link
            to="/settings"
            search={{ settings: "payouts" } as never}
            className={buttonVariants({ size: "lg" })}
          >
            {t("Open payout settings")}
          </Link>
        }
      />
    )
  return (
    <div className="mt-4 space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {syncing
            ? t("Reading payouts from Paystack…")
            : info.syncedAt
              ? `${t("Last read from Paystack")} ${formatWhen(info.syncedAt, locale)}`
              : t("Payouts have not been read yet.")}
        </p>
        <Button
          variant="outline"
          disabled={syncing}
          onClick={() => void sync()}
        >
          <ArrowsClockwiseIcon aria-hidden data-icon="inline-start" />
          {t("Read again")}
        </Button>
      </div>
      {syncError && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {t("Couldn’t read payouts from Paystack.")} {syncError.message}
        </p>
      )}
      {info.testMode && (
        <p className="rounded-md bg-muted px-4 py-3 text-sm">
          {t(
            "Paystack is connected with a test key, so no real money is taken or paid out."
          )}
        </p>
      )}
      {error ? (
        <ErrorState title="Could not load payouts." onRetry={onRetry} />
      ) : loading ? (
        <LoadingState label={t("payouts")} />
      ) : info.syncedAt ? (
        children
      ) : syncing ? (
        <LoadingState label={t("payouts")} />
      ) : null}
    </div>
  )
}
