import { useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { Dialog } from "@base-ui/react/dialog"
import { Link } from "@tanstack/react-router"
import { CaretRightIcon, CheckIcon, XIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { AdaptiveDialogPopup } from "@/components/mobile/adaptive-dialog-popup"
import { Button } from "@/components/ui/button"
import { PinInput } from "@/components/ui/pin-input"
import { mutationMessage } from "@/features/menu/model"
import { readQueue } from "@/features/offline/queue"
import { fill } from "@/features/subscriptions/model"
import { getAccessTokenProfile } from "@/lib/auth-token"
import { rolesLabel } from "@/lib/roles"
import { branchPlace, MY_BRANCHES, needsPin, SWITCH_BRANCH } from "./model"
import type { MyBranch } from "./model"
import { openBranch } from "./open-branch"

/** What the signed-in person can switch between; `canSwitch` hides the rest. */
export function useBranches() {
  const { data } = useQuery(MY_BRANCHES, { skip: !getAccessTokenProfile() })
  const branches = data?.myBranches ?? []
  const brand = data?.myBrand ?? null
  return {
    branches,
    brand,
    canSwitch: branches.length > 1 || Boolean(brand?.isAdmin),
  }
}

export function BranchSwitcher({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useLanguage()
  const { branches, brand } = useBranches()
  const [switchBranch, { loading }] = useMutation(SWITCH_BRANCH)
  const [asking, setAsking] = useState<MyBranch | null>(null)
  const [pin, setPin] = useState("")
  const [error, setError] = useState<string | null>(null)
  const unsent = open
    ? readQueue().filter((item) => item.userId === getAccessTokenProfile()?.sub)
        .length
    : 0

  function reset() {
    setAsking(null)
    setPin("")
    setError(null)
  }

  async function choose(branch: MyBranch, withPin: string | null) {
    setError(null)
    try {
      const { data } = await switchBranch({
        variables: { branchId: branch.id, pin: withPin },
      })
      if (data) openBranch(data.switchBranch)
    } catch (failure) {
      setPin("")
      if (needsPin(failure)) setAsking(branch)
      else setError(mutationMessage(failure, "Could not switch branch."))
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="motion-backdrop fixed inset-0 z-50 bg-black/50" />
        <AdaptiveDialogPopup className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-border/70 bg-card shadow-lg">
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-foreground/10 px-4 pt-4 pb-3 sm:px-5">
            <div>
              <Dialog.Title className="text-lg font-semibold tracking-[-0.025em]">
                {asking ? asking.name : t("Switch branch")}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {asking
                  ? t("Enter the PIN you use at this branch.")
                  : (brand?.name ?? "")}
              </Dialog.Description>
            </div>
            <Dialog.Close
              render={
                <Button variant="ghost" size="icon-sm" aria-label={t("Close")}>
                  <XIcon />
                </Button>
              }
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-5">
            {error && (
              <p role="alert" className="mb-4 text-sm text-destructive">
                {t(error)}
              </p>
            )}
            {asking ? (
              <form
                className="space-y-5"
                onSubmit={(event) => {
                  event.preventDefault()
                  void choose(asking, pin)
                }}
              >
                <label htmlFor="branch-pin" className="sr-only">
                  PIN
                </label>
                <PinInput
                  id="branch-pin"
                  value={pin}
                  onChange={setPin}
                  invalid={Boolean(error)}
                  autoFocus
                />
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={reset}>
                    {t("Back")}
                  </Button>
                  <Button type="submit" disabled={loading || pin.length !== 4}>
                    {t("Open branch")}
                  </Button>
                </div>
              </form>
            ) : (
              <>
                {unsent > 0 && (
                  <p className="mb-4 rounded-md bg-warning p-3 text-sm text-warning-foreground">
                    {fill(
                      t(
                        "{count} offline orders on this till haven't been sent. They're sent when you come back to this branch."
                      ),
                      { count: String(unsent) }
                    )}
                  </p>
                )}
                <ul className="grid gap-1">
                  {branches.map((branch) => (
                    <li key={branch.id}>
                      <button
                        type="button"
                        aria-current={branch.current || undefined}
                        disabled={loading || branch.current || branch.suspended}
                        onClick={() => void choose(branch, null)}
                        className="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:hover:bg-muted aria-[current]:bg-muted/60"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {branch.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {branch.suspended
                              ? t("Suspended")
                              : [rolesLabel(branch, t), branchPlace(branch)]
                                  .filter(Boolean)
                                  .join(" · ")}
                          </span>
                        </span>
                        {branch.current ? (
                          <CheckIcon
                            aria-label={t("Current branch")}
                            className="size-4 shrink-0"
                          />
                        ) : (
                          <CaretRightIcon
                            aria-hidden
                            className="size-4 shrink-0 text-muted-foreground"
                          />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                {brand?.isAdmin && (
                  <Button
                    variant="outline"
                    className="mt-4 w-full"
                    nativeButton={false}
                    render={
                      <Link
                        to="/branches"
                        onClick={() => onOpenChange(false)}
                      />
                    }
                  >
                    {t("Branches and staff")}
                  </Button>
                )}
              </>
            )}
          </div>
        </AdaptiveDialogPopup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
