import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useQuery } from "@apollo/client/react"

import { formatMoney } from "@/features/menu/model"
import { codeLabel } from "@/features/qr-ordering/labels"

interface Profile {
  customerId: string
  phoneConfirmed: boolean
  visits: number
  lastVisitAt: string | null
  totalSpent: number
  averageSpent: number
  favourites: Array<{ name: string; times: number }>
  allergies: string[]
  dietaryPreferences: string[]
  allergyNotes: string | null
  unconfirmedOrders: number
}

export const CUSTOMER_PROFILE: TypedDocumentNode<
  { customerProfile: Profile },
  { customerId: string }
> = gql`
  query CustomerProfile($customerId: ID!) {
    customerProfile(customerId: $customerId) {
      customerId
      phoneConfirmed
      visits
      lastVisitAt
      totalSpent
      averageSpent
      favourites {
        name
        times
      }
      allergies
      dietaryPreferences
      allergyNotes
      unconfirmedOrders
    }
  }
`

/** What a restaurant knows about one customer, from the till and from QR orders. */
export function CustomerProfile({ customerId }: { customerId: string }) {
  const { data, loading, error } = useQuery(CUSTOMER_PROFILE, {
    variables: { customerId },
    fetchPolicy: "network-only",
  })
  const profile = data?.customerProfile
  if (!profile)
    return loading ? (
      <p className="text-sm text-muted-foreground">Loading profile…</p>
    ) : error ? (
      <p role="alert" className="text-sm text-destructive">
        Could not load this customer's profile.
      </p>
    ) : null

  const facts = [
    ["Visits", String(profile.visits)],
    [
      "Last visit",
      profile.lastVisitAt
        ? new Date(profile.lastVisitAt).toLocaleDateString("en-GH", {
            dateStyle: "medium",
          })
        : "—",
    ],
    ["Total spent", formatMoney(profile.totalSpent)],
    ["Average visit", formatMoney(profile.averageSpent)],
  ]
  const allergies = profile.allergies.map(codeLabel).join(", ")
  return (
    <section>
      <h2 className="text-base font-semibold">Profile</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
        {profile.favourites.length > 0 && (
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Orders most</dt>
            <dd className="mt-0.5">
              {profile.favourites
                .map(({ name, times }) => `${name} (${times})`)
                .join(", ")}
            </dd>
          </div>
        )}
        {(allergies || profile.allergyNotes) && (
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Allergies</dt>
            <dd className="ph-mask mt-0.5 font-medium text-destructive">
              {[allergies, profile.allergyNotes].filter(Boolean).join(". ")}
            </dd>
          </div>
        )}
        {profile.dietaryPreferences.length > 0 && (
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Diet</dt>
            <dd className="ph-mask mt-0.5">
              {profile.dietaryPreferences.map(codeLabel).join(", ")}
            </dd>
          </div>
        )}
      </dl>
      {profile.unconfirmedOrders > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {profile.unconfirmedOrders === 1
            ? "1 QR order with this number isn't counted, because the guest hasn't confirmed the number is theirs."
            : `${profile.unconfirmedOrders} QR orders with this number aren't counted, because the guest hasn't confirmed the number is theirs.`}
        </p>
      )}
    </section>
  )
}
