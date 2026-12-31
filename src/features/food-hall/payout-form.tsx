import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Input } from "@/components/ui/input"
import { mutationMessage } from "@/features/menu/model"
import { FOOD_HALL_BANKS, JOIN_HALL } from "./operations"

interface Bank {
  value: string
  label: string
}

/** Where a food hall's Paystack sends this restaurant's money. */
export function PayoutForm({
  membershipId,
  submitLabel,
  onDone,
  onCancel,
}: {
  membershipId: string
  submitLabel: string
  onDone: () => void
  onCancel: () => void
}) {
  const { t } = useLanguage()
  const banks = useQuery(FOOD_HALL_BANKS, { variables: { membershipId } })
  const choices = useMemo<Bank[]>(
    () =>
      (banks.data?.foodHallBanks ?? []).map(({ code, name }) => ({
        value: code,
        label: name,
      })),
    [banks.data]
  )
  const [bank, setBank] = useState<Bank | null>(null)
  const [businessName, setBusinessName] = useState("")
  const [accountNumber, setAccountNumber] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [join, { loading }] = useMutation(JOIN_HALL)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const number = accountNumber.replace(/[\s-]/g, "")
    if (!businessName.trim()) return setError("Enter the name on the account.")
    if (!bank) return setError("Choose a bank or mobile money network.")
    if (!/^\d{6,20}$/.test(number))
      return setError("Enter the account or wallet number, digits only.")
    setError(null)
    try {
      await join({
        variables: {
          membershipId,
          account: {
            businessName: businessName.trim(),
            bankCode: bank.value,
            accountNumber: number,
          },
        },
      })
      onDone()
    } catch (caught) {
      setError(mutationMessage(caught, "Could not save this."))
    }
  }

  const problem =
    error ??
    (banks.error ? "Could not load the banks. Close this and try again." : null)
  return (
    <form
      aria-label={t("Payout account")}
      onSubmit={(event) => void submit(event)}
      className="mt-4 grid gap-3 rounded-md border border-border/70 p-4"
    >
      <Input
        aria-label={t("Name on the account")}
        placeholder={t("Name on the account")}
        maxLength={100}
        value={businessName}
        onChange={(event) => setBusinessName(event.target.value)}
      />
      <Combobox
        items={choices}
        value={bank}
        onValueChange={setBank}
        isItemEqualToValue={(a, b) => a.value === b.value}
      >
        <ComboboxInput
          aria-label={t("Bank or mobile money network")}
          placeholder={t("Bank or mobile money network")}
        />
        <ComboboxContent>
          <ComboboxEmpty>{t("No bank matches.")}</ComboboxEmpty>
          <ComboboxList>
            {(choice: Bank) => (
              <ComboboxItem key={choice.value} value={choice}>
                {choice.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <Input
        aria-label={t("Account or wallet number")}
        placeholder={t("Account or wallet number")}
        inputMode="numeric"
        autoComplete="off"
        maxLength={30}
        value={accountNumber}
        onChange={(event) => setAccountNumber(event.target.value)}
        className="ph-mask"
      />
      {problem ? (
        <p role="alert" className="text-xs text-destructive">
          {t(problem)}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={loading}>
          {t(submitLabel)}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  )
}
