/**
 * Guests pick their network on Paystack's page, which can't leave AT out, so
 * they are told before they get there.
 */
export function AtNotice({ cashAllowed }: { cashAllowed: boolean }) {
  return (
    <p
      role="status"
      className="rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-800"
    >
      AT payments are temporarily unavailable, please use MTN
      {cashAllowed ? ", Telecel or cash" : " or Telecel"}.
    </p>
  )
}
