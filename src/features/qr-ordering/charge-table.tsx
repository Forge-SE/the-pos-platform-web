import { useEffect, useRef, useState } from "react"
import type { FormEvent } from "react"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { mutationMessage } from "@/features/menu/model"
import { formatPesewas } from "./labels"
import {
  CHECK_TABLE_CHARGE,
  STOP_TABLE_CHARGE,
  SUBMIT_TABLE_CHARGE_CODE,
} from "./operations"
import type { TableCharge } from "./operations"
import { qrDataUrl } from "./qr-image"

const CHECK_EVERY_MS = 4_000

/** Waits for a guest to pay by phone: a prompt to approve, or a page to scan. */
export function ChargeWaiting({
  charge,
  onChange,
  onPaid,
  onBack,
}: {
  charge: TableCharge
  onChange: (charge: TableCharge) => void
  onPaid: (charge: TableCharge) => void
  onBack: () => void
}) {
  const { t } = useLanguage()
  const [check] = useMutation(CHECK_TABLE_CHARGE)
  const [stop, { loading: stopping }] = useMutation(STOP_TABLE_CHARGE)
  const [sendCode, { loading: sending }] = useMutation(SUBMIT_TABLE_CHARGE_CODE)
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [offline, setOffline] = useState(false)
  const latest = useRef({ check, onChange, onPaid })
  useEffect(() => {
    latest.current = { check, onChange, onPaid }
  })

  function take(next: TableCharge | undefined) {
    if (!next) return
    if (next.status === "SUCCESS") latest.current.onPaid(next)
    else latest.current.onChange(next)
  }
  const receive = useRef(take)
  useEffect(() => {
    receive.current = take
  })

  const { id, status } = charge
  useEffect(() => {
    if (status !== "PENDING") return
    let timer: number | undefined
    let ended = false
    const next = () => {
      timer = window.setTimeout(() => {
        latest.current
          .check({ variables: { id } })
          .then(({ data }) => {
            if (ended) return
            setOffline(false)
            receive.current(data?.checkTableCharge)
          })
          .catch(() => {
            if (!ended) setOffline(true)
          })
          .finally(() => {
            if (!ended) next()
          })
      }, CHECK_EVERY_MS)
    }
    next()
    return () => {
      ended = true
      window.clearTimeout(timer)
    }
  }, [id, status])

  async function submitCode(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      const { data } = await sendCode({ variables: { id, code } })
      setCode("")
      take(data?.submitTableChargeCode)
      if (data?.submitTableChargeCode.needsCode)
        setError(t("That code was not accepted. Ask the guest to check it."))
    } catch (caught) {
      setError(mutationMessage(caught, "Couldn’t submit the one-time code."))
    }
  }

  async function cancel() {
    setError(null)
    try {
      const { data } = await stop({ variables: { id } })
      take(data?.stopTableCharge)
      if (data?.stopTableCharge.status === "FAILED") onBack()
    } catch (caught) {
      setError(mutationMessage(caught, "The payment could not be stopped."))
    }
  }

  if (status === "FAILED")
    return (
      <div className="space-y-4">
        <p role="alert" className="text-sm">
          {formatPesewas(charge.amount)} {t("was not paid.")}{" "}
          {charge.displayText}
        </p>
        <Button type="button" className="h-11 w-full" onClick={onBack}>
          {t("Try again")}
        </Button>
      </div>
    )

  return (
    <div className="space-y-5">
      {charge.url && <PayCode url={charge.url} />}
      <div className="space-y-1 text-center">
        <p className="text-2xl font-semibold tabular-nums">
          {formatPesewas(charge.amount)}
        </p>
        <p role="status" className="text-sm text-muted-foreground">
          {offline
            ? t("Can’t reach the server. Still checking…")
            : charge.needsCode
              ? t("The guest was texted a code. Ask for it.")
              : charge.url
                ? t("Ask the guest to scan this with their camera and pay.")
                : t("Ask the guest to approve the prompt on their phone.")}
        </p>
      </div>
      {charge.needsCode && (
        <form
          onSubmit={(event) => void submitCode(event)}
          className="space-y-2"
        >
          <Label htmlFor="table-charge-code">{t("One-time code")}</Label>
          <div className="flex gap-2">
            <Input
              id="table-charge-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="h-11"
              value={code}
              disabled={sending}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 8))
              }
            />
            <Button
              type="submit"
              className="h-11"
              disabled={sending || code.length < 4}
            >
              {t("Send code")}
            </Button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="grid gap-2">
        {charge.url && (
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full"
            onClick={() =>
              window.open(charge.url!, "_blank", "noopener,noreferrer")
            }
          >
            {t("Open the payment page on this phone")}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          className="h-11 w-full"
          disabled={stopping}
          onClick={() => void cancel()}
        >
          {t("Cancel this payment")}
        </Button>
      </div>
    </div>
  )
}

function PayCode({ url }: { url: string }) {
  const { t } = useLanguage()
  const [drawn, setDrawn] = useState<{ url: string; image: string } | null>(
    null
  )
  useEffect(() => {
    let current = true
    void qrDataUrl(url).then((image) => {
      if (current) setDrawn({ url, image })
    })
    return () => {
      current = false
    }
  }, [url])
  return (
    // White in dark mode too, or cameras can't read it.
    <div className="mx-auto size-60 overflow-hidden rounded-xl border bg-white p-2">
      {drawn?.url === url && (
        <img
          src={drawn.image}
          alt={t("QR code to pay")}
          className="size-full"
        />
      )}
    </div>
  )
}
