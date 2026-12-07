import { useEffect, useState } from "react"
import { useMutation } from "@apollo/client/react"
import { DeviceMobileIcon, UserIcon } from "@phosphor-icons/react"

import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import {
  GuestButton,
  GuestError,
  GuestSheet,
  errorMessage,
} from "@/features/guest/guest-sheet"
import {
  updateStoredAccount,
  writeGuestSession,
} from "@/features/guest/guest-session"
import {
  REQUEST_GUEST_OTP,
  UPDATE_MY_PROFILE,
  VERIFY_GUEST_OTP,
} from "@/features/guest/operations"

const CODE_LENGTH = 6
const MIN_NAME_LENGTH = 2
const MAX_NAME_LENGTH = 60

/**
 * Phone sign-in. One account works at every restaurant, so a guest signs in
 * once and their allergies follow them.
 */
export function SignInSheet({
  open,
  onOpenChange,
  slug,
  reason,
  nameOnly = false,
  onSignedIn,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  slug: string
  reason?: string
  /** Already signed in but never gave a name: ask for it alone. */
  nameOnly?: boolean
  onSignedIn: (newAccount: boolean) => void
}) {
  const [phone, setPhone] = useState("")
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [newAccount, setNewAccount] = useState(false)
  const [step, setStep] = useState<"phone" | "code" | "name">("phone")
  const [error, setError] = useState<string | null>(null)
  const [requestOtp, otpState] = useMutation(REQUEST_GUEST_OTP)
  const [verifyOtp, verifyState] = useMutation(VERIFY_GUEST_OTP)
  const [saveName, nameState] = useMutation(UPDATE_MY_PROFILE)

  useEffect(() => {
    if (open && nameOnly) setStep("name")
    if (!open) {
      setCode("")
      setName("")
      setError(null)
      setStep("phone")
    }
  }, [open, nameOnly])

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
      writeGuestSession({
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        account: session.account,
      })
      // Staff call orders out by name, so everyone gives one once.
      if (!session.account.displayName?.trim()) {
        setNewAccount(session.newAccount)
        setStep("name")
        return
      }
      onSignedIn(session.newAccount)
    } catch (failure) {
      setCode("")
      setError(errorMessage(failure))
    }
  }

  const trimmedName = name.trim()
  const submitName = async () => {
    if (trimmedName.length < MIN_NAME_LENGTH) return
    setError(null)
    try {
      const { data } = await saveName({
        variables: { input: { displayName: trimmedName } },
      })
      if (data) updateStoredAccount(data.updateMyProfile)
      onSignedIn(newAccount)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        step === "phone"
          ? "Sign in with your phone"
          : step === "code"
            ? "Enter your code"
            : "What's your name?"
      }
      description={
        step === "phone"
          ? (reason ??
            "We'll text you a code. One account works at every restaurant.")
          : step === "code"
            ? `We sent a ${CODE_LENGTH}-digit code to ${phone}.`
            : "Staff use it to bring your order to you. You only do this once."
      }
      footer={
        step === "phone" ? (
          <GuestButton
            className="w-full"
            disabled={phone.replace(/\D/g, "").length < 9 || otpState.loading}
            onClick={() => void sendCode()}
          >
            {otpState.loading ? "Sending…" : "Text me a code"}
          </GuestButton>
        ) : step === "name" ? (
          <div className="space-y-2">
            <GuestError message={error} />
            <GuestButton
              className="w-full"
              disabled={
                trimmedName.length < MIN_NAME_LENGTH || nameState.loading
              }
              onClick={() => void submitName()}
            >
              {nameState.loading ? "Saving…" : "Continue"}
            </GuestButton>
          </div>
        ) : (
          <div className="flex gap-2">
            <GuestButton
              variant="secondary"
              className="flex-1"
              onClick={() => setStep("phone")}
            >
              Change number
            </GuestButton>
            <GuestButton
              variant="secondary"
              className="flex-1"
              disabled={otpState.loading}
              onClick={() => void sendCode()}
            >
              Resend code
            </GuestButton>
          </div>
        )
      }
    >
      <div className="space-y-4 pt-2">
        {step === "phone" ? (
          <label className="flex h-14 items-center gap-3 rounded-2xl border border-neutral-200 px-4 focus-within:border-neutral-900">
            <DeviceMobileIcon className="size-5 text-neutral-400" />
            <span className="sr-only">Phone number</span>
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
        ) : step === "name" ? (
          <label className="flex h-14 items-center gap-3 rounded-2xl border border-neutral-200 px-4 focus-within:border-neutral-900">
            <UserIcon className="size-5 text-neutral-400" />
            <span className="sr-only">Your name</span>
            <input
              autoFocus
              autoComplete="given-name"
              autoCapitalize="words"
              placeholder="e.g. Ama"
              maxLength={MAX_NAME_LENGTH}
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submitName()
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
          Restaurants you order from see your name and any allergies or dietary
          needs you add, so the kitchen can cook safely. You can delete your
          account at any time.
        </p>
      </div>
    </GuestSheet>
  )
}
