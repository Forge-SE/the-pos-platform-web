import { useState } from "react"
import { useMutation } from "@apollo/client/react"

import { BirthdayFields } from "@/components/birthday-fields"
import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import {
  CUSTOMER_PROFILE,
  SET_CUSTOMER_BIRTHDAY,
} from "@/features/customers/profile-operations"
import type { Profile } from "@/features/customers/profile-operations"
import { mutationMessage } from "@/features/menu/model"
import { birthdayLabel, isWholeBirthday } from "@/lib/birthday"

/** A customer's birthday. Staff may write it down once the customer agrees. */
export function CustomerBirthday({ profile }: { profile: Profile }) {
  const { t, locale } = useLanguage()
  const { customerId } = profile
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [save, { loading }] = useMutation(SET_CUSTOMER_BIRTHDAY)

  async function submit() {
    setError(null)
    try {
      await save({
        variables: { customerId, birthday: value || null },
        update: (cache, { data }) => {
          if (data)
            cache.writeQuery({
              query: CUSTOMER_PROFILE,
              variables: { customerId },
              data: { customerProfile: data.setCustomerBirthday },
            })
        },
      })
      setEditing(false)
    } catch (caught) {
      setError(t(mutationMessage(caught, "Could not save this.")))
    }
  }

  return (
    <div className="col-span-2">
      <dt className="text-xs text-muted-foreground">{t("Birthday")}</dt>
      <dd className="mt-0.5">
        {editing ? (
          <div className="mt-1 grid gap-2">
            <BirthdayFields
              value={value}
              onChange={setValue}
              locale={locale}
              labels={{ day: t("Day"), month: t("Month") }}
              className="h-10 rounded-md border border-input bg-background px-2 text-sm"
            />
            <p className="text-xs text-muted-foreground">
              {t(
                "Ask first, and save it only if they agree to a birthday offer by text."
              )}
            </p>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={loading || !isWholeBirthday(value)}
                onClick={() => void submit()}
              >
                {t(loading ? "Saving…" : "Save")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditing(false)}
              >
                {t("Cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <span className="flex items-center gap-2">
            <span className="ph-mask">
              {profile.birthday ? birthdayLabel(profile.birthday, locale) : "—"}
            </span>
            {!profile.birthdayFromGuest && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("Change birthday")}
                onClick={() => {
                  setValue(profile.birthday ?? "")
                  setEditing(true)
                }}
              >
                {t(profile.birthday ? "Edit" : "Add")}
              </Button>
            )}
          </span>
        )}
      </dd>
    </div>
  )
}
