import { useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"
import { Navigate, useNavigate } from "@tanstack/react-router"
import {
  CheckCircleIcon,
  ForkKnifeIcon,
  LockKeyIcon,
  PackageIcon,
  UsersThreeIcon,
  ReceiptIcon,
} from "@phosphor-icons/react"

import { OvaalMark } from "@/components/ovaal-mark"
import { OnboardingMenuStep } from "@/features/onboarding/components/onboarding-menu-step"
import { OnboardingStaffStep } from "@/features/onboarding/components/onboarding-staff-step"
import { ChangePinForm } from "@/features/auth/change-pin-form"
import { getAccessTokenProfile, setAuthSession } from "@/lib/auth-token"
import { TaxProfileForm } from "@/features/pricing/tax-profile-form"
import { ErrorState } from "@/components/content-state"
import { OnboardingInventoryStep } from "@/features/inventory/inventory-model-settings"

const ONBOARDING_QUERY = gql`
  query OwnerOnboardingRequired {
    ownerOnboardingRequired
    me {
      id
      pinChangeRequired
    }
  }
`

const COMPLETE_ONBOARDING = gql`
  mutation CompleteOwnerOnboarding {
    completeOwnerOnboarding
  }
`

const pinStep = {
  label: "Your PIN",
  description: "Replace the PIN you were given",
  icon: LockKeyIcon,
} as const

const setupSteps = [
  {
    label: "Taxes",
    description: "Choose your business tax profile",
    icon: ReceiptIcon,
  },
  {
    label: "Stock",
    description: "Choose how you keep track of stock",
    icon: PackageIcon,
  },
  {
    label: "Staff",
    description: "Add the team, or skip and do it later",
    icon: UsersThreeIcon,
  },
  {
    label: "Menu",
    description: "Put the first dishes on the till",
    icon: ForkKnifeIcon,
  },
] as const

type StepId = "pin" | "taxes" | "stock" | "staff" | "menu"

export function OwnerOnboarding() {
  const navigate = useNavigate()
  const profile = getAccessTokenProfile()
  const {
    data,
    loading,
    error: loadError,
    refetch,
  } = useQuery<{
    ownerOnboardingRequired: boolean
    me: { id: string; pinChangeRequired: boolean }
  }>(ONBOARDING_QUERY, {
    skip: profile?.role !== "OWNER",
    fetchPolicy: "network-only",
  })
  const [complete, completeState] = useMutation(COMPLETE_ONBOARDING)
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Decided once from the first load so the step list doesn't shift after the PIN is saved.
  const [needsPin, setNeedsPin] = useState<boolean | null>(null)
  if (needsPin === null && data) setNeedsPin(data.me.pinChangeRequired)

  const stepIds: StepId[] = needsPin
    ? ["pin", "taxes", "stock", "staff", "menu"]
    : ["taxes", "stock", "staff", "menu"]
  const steps = needsPin ? [pinStep, ...setupSteps] : setupSteps
  const current = stepIds[Math.min(step, stepIds.length - 1)]

  if (!profile) return <Navigate to="/" replace />
  if (profile.role !== "OWNER") return <Navigate to="/overview" replace />
  if (loadError)
    return (
      <main className="flex min-h-svh flex-col bg-background p-4">
        <ErrorState
          title="Could not load restaurant setup."
          onRetry={refetch}
        />
      </main>
    )
  if (!loading && data && !data.ownerOnboardingRequired) {
    return <Navigate to="/overview" replace />
  }

  async function finish() {
    try {
      setError(null)
      await complete()
      await navigate({ to: "/overview", replace: true })
    } catch {
      setError("We couldn’t finish setup. Try again.")
    }
  }

  return (
    <main className="min-h-svh bg-background px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-center gap-3">
          <OvaalMark elevated={false} />
          <div>
            <p className="font-brand text-sm font-semibold tracking-[-0.02em]">
              Ovaal
            </p>
            <p className="text-xs text-muted-foreground">
              First sign-in for {profile.name}
            </p>
          </div>
        </div>

        <ol
          className={`mt-8 grid gap-3 ${steps.length === 5 ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}
        >
          {steps.map((item, index) => {
            const done = index < step
            const now = index === step
            const Icon = item.icon
            return (
              <li key={item.label} className="flex items-center gap-3">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full ${done || now ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground"}`}
                >
                  {done ? (
                    <CheckCircleIcon
                      aria-hidden="true"
                      className="size-4"
                      weight="fill"
                    />
                  ) : (
                    <Icon aria-hidden="true" className="size-4" />
                  )}
                </span>
                <span>
                  <span className="block text-sm font-semibold">
                    {item.label}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {item.description}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>

        <header className="mt-8">
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">
            {current === "pin"
              ? "Choose your own PIN"
              : current === "taxes"
                ? "How does your business charge tax?"
                : current === "stock"
                  ? "How do you keep track of stock?"
                  : current === "staff"
                    ? "Who else works the till?"
                    : "Add the opening menu"}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
            {current === "pin"
              ? "Your PIN was set up for you when the restaurant was created. Pick four digits only you know — you’ll use them to sign in and approve manager actions."
              : current === "taxes"
                ? "Choose your VAT registration status and how menu prices include tax. You can update this later in Taxes."
                : current === "stock"
                  ? "Many kitchens take stock when the shift starts and again at closing. Pick what fits how you work today."
                  : current === "staff"
                    ? "Add cashiers, kitchen, or a manager. Each person chooses their own PIN the first time they sign in. You can skip this and add them later."
                    : "Add at least one category and dish. Prices are in Ghana cedis. Photos and modifiers can wait until the menu page."}
          </p>
        </header>

        {error && (
          <p className="mt-4 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        {needsPin === null ? null : current === "pin" ? (
          <div className="mt-6 max-w-sm">
            <ChangePinForm
              userId={profile.sub}
              submitLabel="Save PIN and continue"
              onChanged={(payload) => {
                setAuthSession(payload)
                setStep((value) => value + 1)
              }}
            />
          </div>
        ) : current === "taxes" ? (
          <div className="mt-6">
            <TaxProfileForm
              allowCustom={false}
              onSaved={() => setStep((value) => value + 1)}
            />
          </div>
        ) : current === "stock" ? (
          <OnboardingInventoryStep
            onContinue={() => setStep((value) => value + 1)}
          />
        ) : current === "staff" ? (
          <OnboardingStaffStep
            onContinue={() => setStep((value) => value + 1)}
          />
        ) : (
          <OnboardingMenuStep
            onBack={() => setStep((value) => value - 1)}
            onContinue={() => {
              if (completeState.loading) return
              void finish()
            }}
          />
        )}
      </div>
    </main>
  )
}
