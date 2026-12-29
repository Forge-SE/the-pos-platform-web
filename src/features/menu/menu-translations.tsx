import { useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { GUEST_LANGUAGES } from "@/features/guest/guest-language"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { mutationMessage } from "@/features/menu/model"

const KINDS = {
  CATEGORY: "Categories",
  ITEM: "Items",
  DESCRIPTION: "Descriptions",
  CHOICE: "Choices",
  OPTION: "Options",
  STATION: "Stations",
} as const

export interface MenuTranslation {
  source: string
  kind: keyof typeof KINDS
  /** Null while there is none. Guests see the original. */
  text: string | null
  /** Written by the restaurant, so never replaced automatically. */
  corrected: boolean
}

export const MENU_TRANSLATIONS: TypedDocumentNode<
  { menuTranslations: { automatic: boolean; texts: MenuTranslation[] } },
  { language: string }
> = gql`
  query MenuTranslations($language: String!) {
    menuTranslations(language: $language) {
      automatic
      texts {
        source
        kind
        text
        corrected
      }
    }
  }
`

export const CORRECT_TRANSLATION: TypedDocumentNode<
  { correctMenuTranslation: MenuTranslation },
  { language: string; source: string; text: string }
> = gql`
  mutation CorrectMenuTranslation(
    $language: String!
    $source: String!
    $text: String!
  ) {
    correctMenuTranslation(language: $language, source: $source, text: $text) {
      source
      kind
      text
      corrected
    }
  }
`

function TranslationRow({
  entry,
  language,
  automatic,
  onSaved,
}: {
  entry: MenuTranslation
  language: string
  automatic: boolean
  onSaved: () => Promise<unknown>
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [correct, { loading }] = useMutation(CORRECT_TRANSLATION)
  const text = draft ?? entry.text ?? ""

  async function save(next: string) {
    setError(null)
    try {
      await correct({
        variables: { language, source: entry.source, text: next },
      })
      await onSaved()
      setDraft(null)
    } catch (failure) {
      setError(mutationMessage(failure, "Could not save this translation."))
    }
  }

  return (
    <li className="py-3">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save(text)
        }}
      >
        <label className="block text-sm">
          <span className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="font-medium">{entry.source}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {entry.corrected
                ? t("Yours")
                : entry.text === null
                  ? t("Not translated yet")
                  : t("Automatic")}
            </span>
          </span>
          <Input
            lang={language}
            maxLength={2000}
            value={text}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="mt-1.5 text-sm text-destructive">
            {t(error)}
          </p>
        )}
        <div className="mt-2 flex gap-2 empty:hidden">
          {draft !== null && draft.trim() !== (entry.text ?? "") && (
            <Button type="submit" size="sm" disabled={loading}>
              {t("Save")}
            </Button>
          )}
          {entry.corrected && draft === null && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={loading}
              onClick={() => void save("")}
            >
              {automatic ? t("Use the automatic one") : t("Remove")}
            </Button>
          )}
        </div>
      </form>
    </li>
  )
}

/** Where a restaurant reads and corrects what guests see in another language. */
export function MenuTranslationsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage()
  const languages = Object.entries(GUEST_LANGUAGES).filter(
    ([code]) => code !== "en"
  )
  const [language, setLanguage] = useState(languages[0][0])
  const [search, setSearch] = useState("")
  const { data, error, refetch } = useQuery(MENU_TRANSLATIONS, {
    variables: { language },
    fetchPolicy: "network-only",
  })
  const query = search.trim().toLowerCase()
  const shown = (data?.menuTranslations.texts ?? []).filter(
    ({ source, text }) =>
      source.toLowerCase().includes(query) ||
      text?.toLowerCase().includes(query)
  )

  return (
    <MenuDialog
      wide
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("Menu translations")}
      description={t("What guests read when they choose another language.")}
    >
      {error && !data ? (
        <p role="alert" className="text-sm text-destructive">
          {t("Could not load the translations.")}
        </p>
      ) : !data ? (
        <p className="text-sm text-muted-foreground">{t("Loading…")}</p>
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {data.menuTranslations.automatic
              ? t(
                  "New and changed text is translated automatically within a few minutes. Check anything about allergies. What you write here is never replaced."
                )
              : t(
                  "Automatic translation isn’t set up. Guests see the original text until you write a translation."
                )}
          </p>
          <div className="flex gap-2">
            {languages.length > 1 && (
              <select
                aria-label={t("Language")}
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
              >
                {languages.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            <Input
              type="search"
              aria-label={t("Search the menu")}
              placeholder={t("Search the menu")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {Object.entries(KINDS).map(([kind, label]) => {
            const entries = shown.filter((entry) => entry.kind === kind)
            if (entries.length === 0) return null
            return (
              <section key={kind}>
                <h3 className="text-sm font-semibold">{t(label)}</h3>
                <ul className="divide-y divide-border/70">
                  {entries.map((entry) => (
                    <TranslationRow
                      key={`${language} ${entry.source}`}
                      entry={entry}
                      language={language}
                      automatic={data.menuTranslations.automatic}
                      onSaved={refetch}
                    />
                  ))}
                </ul>
              </section>
            )
          })}
          {shown.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("Nothing on the menu matches.")}
            </p>
          )}
        </div>
      )}
    </MenuDialog>
  )
}
