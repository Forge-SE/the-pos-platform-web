import { MobileTabs } from "@/components/mobile/mobile-tabs"
import { SectionPage } from "@/components/layout/section-page"
import { useUrlState } from "@/lib/url-state"
import { DailyCheck } from "./daily-check"
import { PaymentList } from "./payment-list"
import { PayoutList } from "./payout-list"

const views = [
  { id: "payments", label: "Payments" },
  { id: "payouts", label: "Payouts" },
  { id: "check", label: "Daily check" },
]

export function Payments() {
  const [viewParam, setView] = useUrlState("view", "push")
  const view = views.some(({ id }) => id === viewParam) ? viewParam : "payments"
  return (
    <SectionPage
      title="Payments"
      description="Every payment, what Paystack paid out, and whether the two agree."
      fillHeight={view === "payments"}
    >
      <div className="mt-5 max-w-md">
        <MobileTabs
          label="Payments views"
          items={views}
          value={view ?? "payments"}
          onChange={(id) => setView(id === "payments" ? null : id)}
        />
      </div>
      {view === "payouts" ? (
        <PayoutList />
      ) : view === "check" ? (
        <DailyCheck />
      ) : (
        <PaymentList />
      )}
    </SectionPage>
  )
}
