import { useMemo, useState } from "react"
import type { FormEvent } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { ArrowRightIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react"

import { ErrorState } from "@/components/content-state"
import { LoadingState } from "@/components/loading-state"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { toast } from "@/components/ui/toaster"
import { MENU_MANAGEMENT_QUERY, mutationMessage } from "@/features/menu/model"
import type { MenuManagementData } from "@/features/menu/model"
import {
  ADD_MENU_PAIRING,
  MENU_PAIRINGS,
  REMOVE_MENU_PAIRING,
} from "./operations"
import type { MenuPairing } from "./operations"

interface Choice {
  value: string
  label: string
  kind: "Category" | "Item"
}

/** Which dishes and drinks to offer together, on the till and in the guest's cart. */
export function SuggestionPairings() {
  const pairingsQuery = useQuery(MENU_PAIRINGS)
  const menuQuery = useQuery<MenuManagementData>(MENU_MANAGEMENT_QUERY)
  const [removing, setRemoving] = useState<string | null>(null)
  const [remove] = useMutation(REMOVE_MENU_PAIRING, {
    update: (cache, { data }) => {
      if (data)
        cache.writeQuery({
          query: MENU_PAIRINGS,
          data: { menuPairings: data.removeMenuPairing },
        })
    },
  })
  const choices = useMemo<Choice[]>(() => {
    const items = (menuQuery.data?.menuItems ?? []).filter(
      (item) => item.active
    )
    const used = new Set(items.map((item) => item.categoryId))
    const byName = (a: Choice, b: Choice) => a.label.localeCompare(b.label)
    return [
      ...(menuQuery.data?.menuCategories ?? [])
        .filter((category) => used.has(category.id))
        .map(({ id, name }) => ({
          value: id,
          label: name,
          kind: "Category" as const,
        }))
        .sort(byName),
      ...items
        .map(({ id, name }) => ({
          value: id,
          label: name,
          kind: "Item" as const,
        }))
        .sort(byName),
    ]
  }, [menuQuery.data])
  const pairings = pairingsQuery.data?.menuPairings

  async function onRemove(pairing: MenuPairing) {
    setRemoving(pairing.id)
    try {
      await remove({ variables: { id: pairing.id } })
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not remove the pairing."),
        status: "error",
      })
    } finally {
      setRemoving(null)
    }
  }

  return (
    <section
      aria-labelledby="pairings-heading"
      className="border-b border-border/60 py-6"
    >
      <h3 id="pairings-heading" className="text-sm font-medium">
        What goes together
      </h3>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        Offer fries with a burger, or any drink with any main. Staff see it on
        the till when they add the first one, and guests see it in their cart
        when they order by QR.
      </p>
      {(pairingsQuery.error && !pairings) ||
      (menuQuery.error && !menuQuery.data) ? (
        <ErrorState
          title="Could not load your pairings"
          onRetry={() => {
            void pairingsQuery.refetch()
            void menuQuery.refetch()
          }}
        />
      ) : !pairings || !menuQuery.data ? (
        <LoadingState label="Pairings" />
      ) : (
        <>
          <AddPairing choices={choices} />
          {pairings.length > 0 && (
            <ul className="mt-4 grid gap-2">
              {pairings.map((pairing) => (
                <li
                  key={pairing.id}
                  className="flex items-center gap-2 rounded-md border border-border/70 py-1.5 pr-1.5 pl-3 text-sm"
                >
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                    <span className="font-medium">
                      {pairing.categoryId
                        ? `Any ${pairing.name}`
                        : pairing.name}
                    </span>
                    <ArrowRightIcon
                      aria-label="offer"
                      className="size-3.5 text-muted-foreground"
                    />
                    <span>
                      {pairing.suggestedCategoryId
                        ? `Any ${pairing.suggestedName}`
                        : pairing.suggestedName}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Stop offering ${pairing.suggestedName} with ${pairing.name}`}
                    disabled={removing === pairing.id}
                    onClick={() => void onRemove(pairing)}
                  >
                    <TrashIcon />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function AddPairing({ choices }: { choices: Choice[] }) {
  const [source, setSource] = useState<Choice | null>(null)
  const [offer, setOffer] = useState<Choice | null>(null)
  const [add, { loading }] = useMutation(ADD_MENU_PAIRING, {
    update: (cache, { data }) => {
      if (data)
        cache.writeQuery({
          query: MENU_PAIRINGS,
          data: { menuPairings: data.addMenuPairing },
        })
    },
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!source || !offer) return
    try {
      await add({
        variables: {
          input: {
            [source.kind === "Item" ? "itemId" : "categoryId"]: source.value,
            [offer.kind === "Item" ? "suggestedItemId" : "suggestedCategoryId"]:
              offer.value,
          },
        },
      })
      // The first side stays: the next one is often for the same dish.
      setOffer(null)
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not add the pairing."),
        status: "error",
      })
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
    >
      <Pick
        label="When someone orders"
        choices={choices}
        value={source}
        onChange={(choice) => {
          setSource(choice)
          if (choice?.value === offer?.value) setOffer(null)
        }}
      />
      <Pick
        label="Offer"
        choices={choices.filter((choice) => choice.value !== source?.value)}
        value={offer}
        onChange={setOffer}
      />
      <Button
        type="submit"
        variant="outline"
        disabled={!source || !offer || loading}
      >
        <PlusIcon />
        Add
      </Button>
    </form>
  )
}

function Pick({
  label,
  choices,
  value,
  onChange,
}: {
  label: string
  choices: Choice[]
  value: Choice | null
  onChange: (choice: Choice | null) => void
}) {
  return (
    <Combobox
      items={choices}
      value={value}
      onValueChange={onChange}
      isItemEqualToValue={(a, b) => a.value === b.value}
    >
      <ComboboxInput aria-label={label} placeholder={label} />
      <ComboboxContent>
        <ComboboxEmpty>Nothing on the menu matches.</ComboboxEmpty>
        <ComboboxList>
          {(choice: Choice) => (
            <ComboboxItem key={choice.value} value={choice}>
              <span className="min-w-0 flex-1 truncate">{choice.label}</span>
              <span className="text-xs text-muted-foreground">
                {choice.kind}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
