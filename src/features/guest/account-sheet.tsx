import { useEffect, useState } from "react"
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react"

import { BirthdayFields } from "@/components/birthday-fields"
import { isWholeBirthday } from "@/lib/birthday"
import { cn } from "@/lib/utils"
import { useGuestLanguage } from "@/features/guest/guest-language"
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
import type { GuestSession } from "@/features/guest/guest-session"
import { MyOffers } from "@/features/guest/my-offers"
import { MyRecords } from "@/features/guest/my-records"
import { ORDER_TEXT_HINT, codeLabel } from "@/features/guest/labels"
import {
  DELETE_MY_ACCOUNT,
  GUEST_PROFILE_OPTIONS,
  LOGOUT_GUEST,
  UPDATE_MY_PROFILE,
} from "@/features/guest/operations"

const toggle = (list: string[], code: string) =>
  list.includes(code) ? list.filter((item) => item !== code) : [...list, code]

/** The guest's own profile: name, allergies and dietary needs, shared with restaurants they order from. */
export function AccountSheet({
  open,
  onOpenChange,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: GuestSession
}) {
  const { t, language } = useGuestLanguage()
  const client = useApolloClient()
  const account = session.account
  const [name, setName] = useState(account.displayName ?? "")
  const [contactPhone, setContactPhone] = useState(account.contactPhone ?? "")
  const [allergies, setAllergies] = useState(account.allergies)
  const [dietary, setDietary] = useState(account.dietaryPreferences)
  const [notes, setNotes] = useState(account.allergyNotes ?? "")
  const [birthday, setBirthday] = useState(account.birthday ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(account.displayName ?? "")
    setContactPhone(account.contactPhone ?? "")
    setAllergies(account.allergies)
    setDietary(account.dietaryPreferences)
    setNotes(account.allergyNotes ?? "")
    setBirthday(account.birthday ?? "")
    setError(null)
    setConfirmDelete(false)
  }, [open, account])
  // Not with the rest: saving changes the account, which would clear it at once.
  useEffect(() => setSaved(false), [open])

  const options = useQuery(GUEST_PROFILE_OPTIONS, { skip: !open })
  const [update, updateState] = useMutation(UPDATE_MY_PROFILE)
  const [logout] = useMutation(LOGOUT_GUEST)
  const [remove, removeState] = useMutation(DELETE_MY_ACCOUNT)

  const signOut = async () => {
    try {
      await logout({ variables: { refreshToken: session.refreshToken } })
    } catch {
      // Signing out locally is what matters; the token expires on its own.
    }
    writeGuestSession(null)
    await client.clearStore()
    onOpenChange(false)
  }

  const save = async () => {
    setError(null)
    try {
      const { data } = await update({
        variables: {
          input: {
            displayName: name.trim() || null,
            // Only when changed, so an older phone can't undo it.
            ...(birthday === (account.birthday ?? "")
              ? {}
              : { birthday: birthday || null }),
            ...(account.phoneVerified
              ? {}
              : { contactPhone: contactPhone.trim() || null }),
            allergies,
            dietaryPreferences: dietary,
            allergyNotes: notes.trim() || null,
            acceptProfileTerms: true,
          },
        },
      })
      if (data) updateStoredAccount(data.updateMyProfile)
      setSaved(true)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  const deleteAccount = async () => {
    setError(null)
    try {
      await remove()
      writeGuestSession(null)
      await client.clearStore()
      onOpenChange(false)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  const chips = (
    codes: string[] | undefined,
    chosen: string[],
    set: (next: string[]) => void
  ) => (
    <div className="flex flex-wrap gap-2">
      {(codes ?? []).map((code) => {
        const on = chosen.includes(code)
        return (
          <button
            key={code}
            type="button"
            aria-pressed={on}
            onClick={() => {
              setSaved(false)
              set(toggle(chosen, code))
            }}
            className={cn(
              "h-9 rounded-full border px-3.5 text-sm font-medium transition",
              on
                ? "border-guest-accent bg-guest-accent text-guest-on-accent"
                : "border-neutral-200 text-neutral-700"
            )}
          >
            {t(codeLabel(code))}
          </button>
        )
      })}
    </div>
  )

  return (
    <GuestSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("Your profile")}
      description={
        account.phoneVerified && account.phone
          ? account.phone
          : t("Saved on this phone")
      }
      footer={
        <div className="space-y-2">
          <GuestError message={error} />
          <GuestButton
            className="w-full"
            disabled={updateState.loading || !isWholeBirthday(birthday)}
            onClick={() => void save()}
          >
            {updateState.loading
              ? t("Saving…")
              : saved
                ? t("Saved")
                : t("Save")}
          </GuestButton>
        </div>
      }
    >
      <div className="space-y-6 pt-1">
        <label className="block">
          <span className="mb-2 block text-sm font-semibold">
            {t("Name for your orders")}
          </span>
          <input
            value={name}
            maxLength={60}
            onChange={(event) => {
              setSaved(false)
              setName(event.target.value)
            }}
            placeholder={t("So staff know whose order it is")}
            className="h-12 w-full rounded-2xl border border-neutral-200 px-4 outline-none placeholder:text-neutral-300 focus:border-neutral-900"
          />
        </label>

        {account.phoneVerified ? null : (
          <label className="block">
            <span className="mb-2 block text-sm font-semibold">
              {t("Phone number")}{" "}
              <span className="font-normal text-neutral-400">
                {t("(optional)")}
              </span>
            </span>
            <input
              inputMode="tel"
              autoComplete="tel"
              value={contactPhone}
              onChange={(event) => {
                setSaved(false)
                setContactPhone(event.target.value)
              }}
              placeholder="024 123 4567"
              className="h-12 w-full rounded-2xl border border-neutral-200 px-4 outline-none placeholder:text-neutral-300 focus:border-neutral-900"
            />
            <span className="mt-2 block text-xs text-neutral-500">
              {t(ORDER_TEXT_HINT)}
            </span>
          </label>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold">{t("Allergies")}</h3>
          {chips(
            options.data?.guestProfileOptions.allergies,
            allergies,
            setAllergies
          )}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">
            {t("Dietary preferences")}
          </h3>
          {chips(
            options.data?.guestProfileOptions.dietaryPreferences,
            dietary,
            setDietary
          )}
        </section>

        <label className="block">
          <span className="mb-2 block text-sm font-semibold">
            {t("Anything else the kitchen should know?")}
          </span>
          <textarea
            value={notes}
            maxLength={200}
            rows={2}
            onChange={(event) => {
              setSaved(false)
              setNotes(event.target.value)
            }}
            placeholder={t("e.g. severe peanut allergy, carry an EpiPen")}
            className="w-full resize-none rounded-2xl border border-neutral-200 px-4 py-3 text-sm outline-none placeholder:text-neutral-300 focus:border-neutral-900"
          />
        </label>

        {account.phoneVerified ? (
          <section>
            <h3 className="mb-2 text-sm font-semibold">
              {t("Birthday")}{" "}
              <span className="font-normal text-neutral-400">
                {t("(optional)")}
              </span>
            </h3>
            <BirthdayFields
              value={birthday}
              onChange={(next) => {
                setSaved(false)
                setBirthday(next)
              }}
              locale={language === "en" ? "en-GH" : language}
              labels={{ day: t("Day"), month: t("Month") }}
              className="h-12 flex-1 rounded-2xl border border-neutral-200 bg-white px-4 outline-none focus:border-neutral-900"
            />
            <p className="mt-2 text-xs text-neutral-500">
              {t(
                "Add it if you'd like birthday offers by text. Only restaurants you get offers from see it. Clear it any time."
              )}
            </p>
          </section>
        ) : null}

        {open ? <MyOffers /> : null}
        {open ? <MyRecords /> : null}

        <p className="rounded-2xl bg-neutral-100 px-4 py-3 text-xs leading-relaxed text-neutral-700">
          {t(
            "Saving shows your name, allergies and dietary needs to the restaurants you order from, on each order you place. Always tell staff about a severe allergy too."
          )}
        </p>

        <div className="flex flex-col gap-2 border-t border-neutral-100 pt-4">
          {/* Without a phone sign-in there is no way back in, so only offer deleting. */}
          {account.phoneVerified ? (
            <GuestButton variant="secondary" onClick={() => void signOut()}>
              {t("Sign out")}
            </GuestButton>
          ) : null}
          {confirmDelete ? (
            <div className="space-y-2 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
              <p>
                {t(
                  "This deletes your profile and signs you out everywhere. To remove your details from a restaurant's past orders too, do that first under What restaurants hold. This can't be undone."
                )}
              </p>
              <div className="flex gap-2">
                <GuestButton
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setConfirmDelete(false)}
                >
                  {t("Keep it")}
                </GuestButton>
                <GuestButton
                  variant="danger"
                  className="flex-1 bg-red-600 text-white"
                  disabled={removeState.loading}
                  onClick={() => void deleteAccount()}
                >
                  {t("Delete account")}
                </GuestButton>
              </div>
            </div>
          ) : (
            <GuestButton variant="ghost" onClick={() => setConfirmDelete(true)}>
              {t("Delete my account")}
            </GuestButton>
          )}
        </div>
      </div>
    </GuestSheet>
  )
}
