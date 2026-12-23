import type { ReactNode } from "react"
import { CookingPotIcon, ReceiptIcon } from "@phosphor-icons/react"

import { CashierDesk } from "@/features/orders/cashier-desk"
import { KitchenDisplay } from "@/features/orders/kitchen-display"
import { OwnerOrders } from "@/features/orders/owner-orders"
import { cooks, manages, sells } from "@/lib/roles"
import { useUrlState } from "@/lib/url-state"
import { useSessionProfile } from "@/lib/use-session-profile"

export function Orders() {
  const profile = useSessionProfile()
  if (sells(profile)) return <CashierOrders cooking={cooks(profile)} />
  if (!cooks(profile)) return <OwnerOrders />
  return manages(profile) ? <ManagerOrders /> : <KitchenDisplay />
}

function CashierOrders({ cooking }: { cooking: boolean }) {
  const [desk, setDesk] = useUrlState("desk")
  const status = desk === "status"
  const switcher = (
    <div
      className="grid shrink-0 grid-cols-3 rounded-xl bg-secondary p-1"
      role="group"
      aria-label="Order page"
    >
      <DeskButton
        active={!status && desk !== "history"}
        onClick={() => setDesk(null)}
        icon={<ReceiptIcon aria-hidden="true" />}
      >
        Take orders
      </DeskButton>
      <DeskButton
        active={status}
        onClick={() => setDesk("status")}
        icon={<CookingPotIcon aria-hidden="true" />}
      >
        {cooking ? "Kitchen" : "Order status"}
      </DeskButton>
      <DeskButton
        active={desk === "history"}
        onClick={() => setDesk("history")}
        icon={<ReceiptIcon aria-hidden="true" />}
      >
        History
      </DeskButton>
    </div>
  )
  const selling = !status && desk !== "history"
  // Keep the bag while moving between the cashier's bottom navigation tabs.
  return (
    <>
      <div className={selling ? "contents" : "hidden"}>
        <CashierDesk
          active={selling}
          switcher={<div className="hidden lg:contents">{switcher}</div>}
        />
      </div>
      {desk === "history" && (
        <OwnerOrders
          switcher={<div className="hidden lg:contents">{switcher}</div>}
        />
      )}
      {status && (
        <KitchenDisplay
          readOnly={!cooking}
          switcher={<div className="hidden lg:contents">{switcher}</div>}
        />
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
