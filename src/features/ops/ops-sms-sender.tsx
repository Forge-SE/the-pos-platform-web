import { useState } from "react"
import { gql } from "@apollo/client"
import { useMutation } from "@apollo/client/react"

import { Button } from "@/components/ui/button"
import { FieldDescription, FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { mutationMessage } from "@/features/menu/model"
import { opsAuthContext } from "@/lib/ops-token"

const SET_SMS_SENDER = gql`
  mutation PlatformSetRestaurantSmsSender($id: ID!, $smsSenderId: String) {
    platformSetRestaurantSmsSender(id: $id, smsSenderId: $smsSenderId) {
      id
      smsSenderId
    }
  }
`

/** The restaurant's own sender name for order-ready texts, once mNotify approves it. */
export function SmsSenderField({
  restaurantId,
  smsSenderId,
}: {
  restaurantId: string
  smsSenderId: string | null
}) {
  const [edited, setEdited] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [save, { loading }] = useMutation(SET_SMS_SENDER, {
    context: opsAuthContext(),
  })
  const value = edited ?? smsSenderId ?? ""
  const changed = value.trim() !== (smsSenderId ?? "")

  async function submit() {
    setError(null)
    setSaved(false)
    try {
      await save({
        variables: { id: restaurantId, smsSenderId: value.trim() || null },
      })
      setEdited(null)
      setSaved(true)
    } catch (caught) {
      setError(mutationMessage(caught, "Could not save the sender name."))
    }
  }

  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="flex gap-2">
        <Input
          aria-label="SMS sender name"
          value={value}
          onChange={(event) => {
            setEdited(event.target.value)
            setSaved(false)
            setError(null)
          }}
          placeholder="Ovaal's name"
          maxLength={11}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
        />
        <Button type="submit" variant="outline" disabled={!changed || loading}>
          {loading ? "Saving…" : "Save"}
        </Button>
      </div>
      {error ? (
        <FieldError>{error}</FieldError>
      ) : (
        <FieldDescription>
          {saved
            ? "Saved. The next order-ready text uses it."
            : "Register the name with mNotify first, and add it here once it is approved. Up to 11 characters. Leave empty to send from Ovaal's name."}
        </FieldDescription>
      )}
    </form>
  )
}
