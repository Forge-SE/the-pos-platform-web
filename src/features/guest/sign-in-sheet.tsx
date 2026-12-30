import { useEffect, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { DeviceMobileIcon, UserIcon } from "@phosphor-icons/react"

import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { useGuestLanguage } from "@/features/guest/guest-language"
import {
  GuestButton,
  GuestError,
  GuestSheet,
  errorMessage,
} from "@/features/guest/guest-sheet"
import {
  readGuestSession,
  updateStoredAccount,
  writeGuestSession,
} from "@/features/guest/guest-session"
import type { GuestSession } from "@/features/guest/guest-session"
import { ORDER_TEXT_HINT } from "@/features/guest/labels"
import {
  GUEST_AUTH_OPTIONS,
  REQUEST_GUEST_OTP,
  START_GUEST_SESSION,
  UPDATE_MY_PROFILE,
  VERIFY_GUEST_OTP,
} from "@/features/guest/operations"

const CODE_LENGTH = 6
const MIN_NAME_LENGTH = 2
const MAX_NAME_LENGTH = 60

type Step = "name" | "phone" | "code"

const storeSession = (session: GuestSession) =>
  writeGuestSession({
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    account: session.account,
  })

/**
 * Getting a guest ready to order, the way pay-at-table apps do it: just a
 * name (and, if they like, a number for order updates). No text message, no
 * password; this phone keeps the session. Signing in with a texted code is an
 * extra, shown only when the platform turns it on.
 */
export function SignInSheet({
  open,
  onOpenChange,
  slug,
  reason,
  phoneFirst = false,
  onSignedIn,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  slug: string
  reason?: string
  /** For what needs a confirmed number, such as points. */
  phoneFirst?: boolean
  onSignedIn: (newAccount: boolean) => void
}) {
  const { t } = useGuestLanguage()
  const [name, setName] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  // Kept from opening, so the sheet doesn't change while it closes.
  const [confirming, setConfirming] = useState(phoneFirst)
  const [phone, setPhone] = useState("")
  const [code, setCode] = useState("")
  const [step, setStep] = useState<Step>("name")
  const [error, setError] = useState<string | null>(null)
  const options = useQuery(GUEST_AUTH_OPTIONS, { skip: !open })
  const phoneSignIn = Boolean(options.data?.guestAuthOptions.phoneSignIn)
  const [start, startState] = useMutation(START_GUEST_SESSION)
  const [saveProfile, profileState] = useMutation(UPDATE_MY_PROFILE)
  const [requestOtp, otpState] = useMutation(REQUEST_GUEST_OTP)
  const [verifyOtp, verifyState] = useMutation(VERIFY_GUEST_OTP)

  useEffect(() => {
    if (!open) {
      setCode("")
      setError(null)
      setStep("name")
      return
    }
    // Someone already on this phone (signed in, just no name yet) keeps their account.
    const account = readGuestSession()?.account
    setName(account?.displayName ?? "")
    setContactPhone(account?.contactPhone ?? "")
    setConfirming(phoneFirst)
    if (phoneFirst) {
      setPhone(account?.contactPhone ?? "")
      setStep("phone")
    }
  }, [open, phoneFirst])

  const trimmedName = name.trim()
  const saving = startState.loading || profileState.loading

  const submitName = async () => {
    if (trimmedName.length < MIN_NAME_LENGTH || saving) return
    setError(null)
    try {
      if (readGuestSession()) {
        const { data } = await saveProfile({
          variables: {
            input: {
              displayName: trimmedName,
              contactPhone: contactPhone.trim() || null,
            },
          },
        })
        if (data) updateStoredAccount(data.updateMyProfile)
        onSignedIn(false)
        return
      }
      const { data } = await start({
        variables: {
          input: {
            displayName: trimmedName,
            contactPhone: contactPhone.trim() || null,
            slug,
          },
        },
      })
      if (!data) return
      storeSession(data.startGuestSession)
      onSignedIn(true)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  const sendCode = async () => {
    setError(null)
    try {
      await requestOtp({ variables: { phone, slug } })
      setStep("code")
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  const verify = async (value: string) => {
    setError(null)
    try {
      const { data } = await verifyOtp({
        variables: { phone, code: value, slug },
      })
      const session = data?.verifyGuestOtp
      if (!session) return
      storeSession(session)
      // Staff call orders out by name, so everyone gives one once.
      if (!session.account.displayName?.trim()) {
        setName("")
        setStep("name")
        return
      }
      onSignedIn(session.newAccount)
    } catch (failure) {
      setCode("")
      setError(errorMessage(failure))
    }
  }

  const nameValid = trimmedName.length >= MIN_NAME_LENGTH

  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        step === "name"
          ? t("What's your name?")
          : step === "phone"
            ? t("Sign in with your phone")
            : t("Enter your code")
      }
      description={
        step === "name"
          ? t(
              (confirming ? undefined : reason) ??
                "Staff use it to bring your order to you. No sign-up needed."
            )
          : step === "phone"
            ? t(
                confirming && reason
                  ? reason
                  : "We'll text you a code, so your profile follows you to any phone."
              )
            : t("We sent a {length}-digit code to {phone}.", {
                length: CODE_LENGTH,
                phone,
              })
      }
      footer={
        step === "name" ? (
          <div className="space-y-2">
            <GuestError message={error} />
            <GuestButton
              className="w-full"
              disabled={!nameValid || saving}
              onClick={() => void submitName()}
            >
              {saving ? t("Saving…") : t("Continue")}
            </GuestButton>
            {phoneSignIn && !readGuestSession() ? (
              <GuestButton
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setError(null)
                  setStep("phone")
                }}
              >
                {t("Ordered with us before? Sign in with your phone")}
              </GuestButton>
            ) : null}
          </div>
        ) : step === "phone" ? (
          <div className="space-y-2">
            <GuestButton
              className="w-full"
              disabled={phone.replace(/\D/g, "").length < 9 || otpState.loading}
              onClick={() => void sendCode()}
            >
              {otpState.loading ? t("Sending…") : t("Text me a code")}
            </GuestButton>
            {confirming ? null : (
              <GuestButton
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setError(null)
                  setStep("name")
                }}
              >
                {t("Just use my name")}
              </GuestButton>
            )}
          </div>
        ) : (
          <div className="flex gap-2">
            <GuestButton
              variant="secondary"
              className="flex-1"
              onClick={() => setStep("phone")}
            >
              {t("Change number")}
            </GuestButton>
            <GuestButton
              variant="secondary"
              className="flex-1"
              disabled={otpState.loading}
              onClick={() => void sendCode()}
            >
              {t("Resend code")}
            </GuestButton>
          </div>
        )
      }
    >
      <div className="space-y-4 pt-2">
        {step === "name" ? (
          <>
            <label className="flex h-14 items-center gap-3 rounded-2xl border border-neutral-200 px-4 focus-within:border-neutral-900">
              <UserIcon className="size-5 text-neutral-400" />
              <span className="sr-only">{t("Your name")}</span>
              <input
                autoFocus
                autoComplete="given-name"
                autoCapitalize="words"
                placeholder={t("e.g. Ama")}
                maxLength={MAX_NAME_LENGTH}
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void submitName()
                }}
                className="h-full flex-1 bg-transparent text-lg outline-none placeholder:text-neutral-300"
              />
            </label>
            {/* Asked for the phone first: it is confirmed by now. */}
            {confirming ? null : (
              <label className="block">
                <span className="mb-2 block text-sm text-neutral-500">
                  {t("Phone number")}{" "}
                  <span className="text-neutral-400">{t("(optional)")}</span>
                </span>
                <span className="flex h-12 items-center gap-3 rounded-2xl border border-neutral-200 px-4 focus-within:border-neutral-900">
                  <DeviceMobileIcon className="size-5 text-neutral-400" />
                  <input
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="024 123 4567"
                    value={contactPhone}
                    onChange={(event) => setContactPhone(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void submitName()
                    }}
                    className="h-full flex-1 bg-transparent outline-none placeholder:text-neutral-300"
                  />
                </span>
                <span className="mt-2 block text-xs text-neutral-500">
                  {t(ORDER_TEXT_HINT)}
                </span>
              </label>
            )}
          </>
        ) : step === "phone" ? (
          <label className="flex h-14 items-center gap-3 rounded-2xl border border-neutral-200 px-4 focus-within:border-neutral-900">
            <DeviceMobileIcon className="size-5 text-neutral-400" />
            <span className="sr-only">{t("Phone number")}</span>
            <input
              autoFocus
              inputMode="tel"
              autoComplete="tel"
              placeholder="024 123 4567"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void sendCode()
              }}
              className="h-full flex-1 bg-transparent text-lg outline-none placeholder:text-neutral-300"
            />
          </label>
        ) : (
          <div className="flex justify-center py-2">
            <InputOTP
              autoFocus
              maxLength={CODE_LENGTH}
              value={code}
              disabled={verifyState.loading}
              inputMode="numeric"
              autoComplete="one-time-code"
              onChange={setCode}
              onComplete={(value: string) => void verify(value)}
            >
              <InputOTPGroup className="gap-2">
                {Array.from({ length: CODE_LENGTH }, (_, index) => (
                  <InputOTPSlot
                    key={index}
                    index={index}
                    className="size-12 rounded-xl border border-neutral-200 bg-white text-lg font-semibold first:rounded-l-xl last:rounded-r-xl data-[active=true]:border-neutral-900 data-[active=true]:bg-white data-[active=true]:ring-neutral-900/10"
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
        )}
        {step !== "name" ? <GuestError message={error} /> : null}
        <p className="text-xs leading-relaxed text-neutral-400">
          {t(
            "Restaurants you order from see your name and any allergies or dietary needs you add, so the kitchen can cook safely. This phone remembers you; you can delete your profile at any time."
          )}
        </p>
      </div>
    </GuestSheet>
  )
}
