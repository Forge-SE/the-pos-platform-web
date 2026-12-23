import { useState } from "react"
import type { ReactNode } from "react"
import { CookingPotIcon, ReceiptIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { CashierDesk } from "@/features/orders/cashier-desk"
import { KitchenDisplay } from "@/features/orders/kitchen-display"
import { LiveQueue } from "@/features/orders/live-queue"
import { OwnerOrders } from "@/features/orders/owner-orders"
import { cooks, manages, sells } from "@/lib/roles"
import { useUrlState } from "@/lib/url-state"
import { useMediaQuery } from "@/lib/use-media-query"
import { useSessionProfile } from "@/lib/use-session-profile"

export function Orders() {
  const profile = useSessionProfile()
  if (sells(profile)) return <CashierOrders cooking={cooks(profile)} />
  if (!cooks(profile)) return <OwnerOrders />
  return manages(profile) ? <ManagerOrders /> : <KitchenDisplay />
}

/**
 * The till. For someone who also cooks it is the Order & Kitchen screen: the
 * till on the left and the live queue on the right, or one at a time on a
 * phone. Both stay mounted, so the bag survives switching between them.
 */
function CashierOrders({ cooking }: { cooking: boolean }) {
  const { t } = useLanguage()
  const [desk, setDesk] = useUrlState("desk")
  const [fullscreen] = useUrlState("fullscreen")
  const wide = useMediaQuery("(min-width: 768px)")
  const [waiting, setWaiting] = useState(0)
  const history = desk === "history"
  const status = desk === "status"
  const selling = !history && (!status || (cooking && wide))
  const switcher = (
    <div
      className={`grid shrink-0 rounded-xl bg-secondary p-1 ${cooking ? "grid-cols-2" : "grid-cols-3"}`}
      role="group"
      aria-label="Order page"
    >
      <DeskButton
        active={cooking ? !history : !status && !history}
        onClick={() => setDesk(null)}
        icon={
          cooking ? (
            <CookingPotIcon aria-hidden="true" />
          ) : (
            <ReceiptIcon aria-hidden="true" />
          )
        }
      >
        {cooking ? t("Order & Kitchen") : "Take orders"}
        {cooking ? "Kitchen" : "Order status"}
      </DeskButton>
      {!cooking && (
        <DeskButton
          active={status}
          onClick={() => setDesk("status")}
          icon={<CookingPotIcon aria-hidden="true" />}
        >
          Order status
        </DeskButton>
      )}
      <DeskButton
        active={history}
        onClick={() => setDesk("history")}
        icon={<ReceiptIcon aria-hidden="true" />}
      >
        History
      </DeskButton>
    </div>
  )
  const desktopSwitcher = <div className="hidden lg:contents">{switcher}</div>
  const paired = cooking && !history
  return (
    <>
      <div
        className={
          history || (status && !cooking)
            ? "hidden"
            : !cooking
              ? "contents"
              : `flex min-h-0 flex-col ${fullscreen === "1" ? "h-full" : "h-[calc(100dvh-var(--mobile-header-height)-var(--mobile-nav-clearance)-var(--mobile-notice-offset,0px))] lg:h-full"}`
        }
      >
        {paired && !wide && (
          <div className="shrink-0 px-4 pt-3">
            <MobileTabs
              label="Order & Kitchen"
              value={status ? "queue" : "till"}
              onChange={(side) => setDesk(side === "queue" ? "status" : null)}
              items={[
                { id: "till", label: "Take orders" },
                { id: "queue", label: "Live orders", count: waiting },
              ]}
            />
          </div>
        )}
        <div
          className={
            cooking
              ? "grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_20rem] lg:grid-cols-[minmax(0,1fr)_24rem] 2xl:grid-cols-[minmax(0,1fr)_28rem]"
              : "contents"
          }
        >
          <div
            className={
              !cooking ? "contents" : selling ? "min-h-0 min-w-0" : "hidden"
            }
          >
            <CashierDesk
              active={selling}
              paired={cooking}
              switcher={desktopSwitcher}
            />
          </div>
          {cooking && (
            <div
              className={
                wide || status
                  ? "min-h-0 min-w-0 border-border/70 md:border-l"
                  : "hidden"
              }
            >
              <LiveQueue onCount={setWaiting} />
            </div>
          )}
        </div>
      </div>
      {history && <OwnerOrders switcher={desktopSwitcher} />}
      {status && !cooking && (
        <KitchenDisplay readOnly switcher={desktopSwitcher} />
      )}
    </>
  )
}

function ManagerOrders() {
  const [desk, setDesk] = useUrlState("desk")
  const history = desk === "history"
  const switcher = (
    <div
      className="grid grid-cols-2 rounded-xl bg-secondary p-1"
      role="group"
      aria-label="Order page"
    >
      <DeskButton
        active={!history}
        onClick={() => setDesk(null)}
        icon={<CookingPotIcon aria-hidden="true" />}
      >
        Kitchen
      </DeskButton>
      <DeskButton
        active={history}
        onClick={() => setDesk("history")}
        icon={<ReceiptIcon aria-hidden="true" />}
      >
        History
      </DeskButton>
    </div>
  )
  return history ? (
    <OwnerOrders
      switcher={<div className="hidden lg:contents">{switcher}</div>}
    />
  ) : (
    <KitchenDisplay
      switcher={<div className="hidden lg:contents">{switcher}</div>}
    />
  )
}

function DeskButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="flex h-10 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold text-secondary-foreground/80 transition-[background-color,color] focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
    >
      <span className="[&>svg]:size-3.5">{icon}</span>
      {children}
    </button>
  )
}
