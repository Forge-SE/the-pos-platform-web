import { useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { SettingRow } from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import {
  MAX_ORDER_TEXT,
  countTexts,
  previewOrderText,
} from "@/features/order-texts/order-text"

interface OrderReadyText {
  id: string
  restaurantName: string
  message: string
  defaultMessage: string
  sender: string
  ownSender: boolean
}

const FIELDS = `id restaurantName message defaultMessage sender ownSender`

const ORDER_READY_TEXT = gql`
  query OrderReadyText {
    orderReadyText { ${FIELDS} }
  }
`
const SET_ORDER_READY_TEXT = gql`
  mutation SetOrderReadyText($message: String) {
    setOrderReadyText(message: $message) { ${FIELDS} }
  }
`

const FILL_INS = [
  { label: "Customer's first name", value: "{name}" },
  { label: "Order number", value: "{order}" },
]

/** The text customers get when their order is ready, in the restaurant's words. */
export function OrderTextSetting() {
  const { t } = useLanguage()
  const [edited, setEdited] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const { data, error: loadError } = useQuery<{
    orderReadyText: OrderReadyText
  }>(ORDER_READY_TEXT)
  const [save, { loading: saving }] = useMutation(SET_ORDER_READY_TEXT)
  const saved = data?.orderReadyText
  const message = edited ?? saved?.message ?? ""

  function change(next: string) {
    setError(null)
    setEdited(next === saved?.message ? null : next)
  }

  /** Puts a fill-in where the cursor is. */
  function insert(value: string) {
    const start = field.current?.selectionStart ?? message.length
    const end = field.current?.selectionEnd ?? start
    change(message.slice(0, start) + value + message.slice(end))
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(
        start + value.length,
        start + value.length
      )
    })
  }

  async function submit(next: string | null) {
    setError(null)
    try {
      await save({ variables: { message: next } })
      setEdited(null)
      toast({ title: t("Order-ready text saved"), status: "success" })
    } catch (caught) {
      setError(t(mutationMessage(caught, "Could not save this.")))
    }
  }

  const preview = saved
    ? previewOrderText(message || saved.defaultMessage, saved.restaurantName)
    : ""
  const { texts, special } = countTexts(preview)

  return (
    <SettingRow
      title="Order-ready text"
      description="The SMS customers get when their order is ready, if they gave their number for updates. Your restaurant's name is always included."
    >
      {!saved ? (
        <p
          role={loadError ? "alert" : undefined}
          className="text-xs text-muted-foreground"
        >
          {t(loadError ? "Could not load the order-ready text." : "Loading…")}
        </p>
      ) : (
        <form
          className="flex w-full max-w-sm flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit(message)
          }}
        >
          <Textarea
            ref={field}
            value={message}
            maxLength={MAX_ORDER_TEXT}
            aria-label={t("Order-ready text")}
            aria-invalid={Boolean(error)}
            onChange={(event) => change(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {FILL_INS.map(({ label, value }) => (
              <Button
                key={value}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => insert(value)}
              >
                + {t(label)}
              </Button>
            ))}
          </div>
          <figure className="rounded-xl bg-muted/50 p-3">
            <figcaption className="text-xs text-muted-foreground">
              {t("From")}{" "}
              <strong className="font-medium text-foreground">
                {saved.sender}
              </strong>
            </figcaption>
            <p
              data-testid="order-text-preview"
              className="mt-2 w-fit max-w-full rounded-2xl rounded-bl-sm bg-background px-3 py-2 text-sm leading-5 break-words"
            >
              {preview}
            </p>
          </figure>
          <p className="text-xs leading-5 text-muted-foreground">
            {texts === 1
              ? t("Sent as 1 text.")
              : `${t("Texts used for each customer:")} ${texts}.`}{" "}
            {special &&
              t(
                "Emoji and some special letters leave less room in each text."
              )}{" "}
            {!saved.ownSender &&
              t(
                "To send from your restaurant's own name, ask the Ovaal team to register it."
              )}
          </p>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {edited !== null && (
              <Button type="submit" disabled={saving}>
                {t(saving ? "Saving…" : "Save")}
              </Button>
            )}
            {saved.message !== saved.defaultMessage && (
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => void submit(null)}
              >
                {t("Use the standard text")}
              </Button>
            )}
          </div>
        </form>
      )}
    </SettingRow>
  )
}
