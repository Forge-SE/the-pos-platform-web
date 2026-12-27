import { useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { SettingRow } from "@/components/settings/settings-layout"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"

const GOOGLE_REVIEW_URL = gql`
  query GoogleReviewUrl {
    googleReviewUrl
  }
`
const SET_GOOGLE_REVIEW_URL = gql`
  mutation SetGoogleReviewUrl($url: String) {
    setGoogleReviewUrl(url: $url)
  }
`

/** Where guests can review the restaurant on Google after rating their visit. */
export function GoogleReviewSetting() {
  const { t } = useLanguage()
  const [edited, setEdited] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { data, error: loadError } = useQuery<{
    googleReviewUrl: string | null
  }>(GOOGLE_REVIEW_URL)
  const [save, { loading: saving }] = useMutation<{
    setGoogleReviewUrl: string | null
  }>(SET_GOOGLE_REVIEW_URL, {
    update: (cache, { data: result }) => {
      if (result)
        cache.writeQuery({
          query: GOOGLE_REVIEW_URL,
          data: { googleReviewUrl: result.setGoogleReviewUrl },
        })
    },
  })
  const saved = data?.googleReviewUrl ?? null
  const url = edited ?? saved ?? ""

  async function submit(next: string | null) {
    setError(null)
    try {
      await save({ variables: { url: next?.trim() || null } })
      setEdited(null)
      toast({
        title: t(
          next?.trim()
            ? "Google review link saved"
            : "Guests are no longer asked for a Google review"
        ),
        status: "success",
      })
    } catch (caught) {
      setError(t(mutationMessage(caught, "Could not save this.")))
    }
  }

  return (
    <SettingRow
      title="Google reviews"
      description="After rating their visit, guests get a button to review you on Google. Everyone who rates sees it, because Google doesn't allow asking only happy guests."
    >
      {!data ? (
        <p
          role={loadError ? "alert" : undefined}
          className="text-xs text-muted-foreground"
        >
          {t(loadError ? "Could not load the Google review link." : "Loading…")}
        </p>
      ) : (
        <form
          className="flex w-full max-w-sm flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit(url)
          }}
        >
          <Input
            value={url}
            inputMode="url"
            autoComplete="off"
            maxLength={500}
            placeholder="https://g.page/r/…"
            aria-label={t("Google review link")}
            aria-invalid={Boolean(error)}
            onChange={(event) => {
              setError(null)
              setEdited(
                event.target.value === (saved ?? "") ? null : event.target.value
              )
            }}
          />
          <p className="text-xs leading-5 text-muted-foreground">
            {t(
              "In your Google Business Profile, choose Read reviews, then Get more reviews, and copy the link."
            )}
          </p>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {edited !== null && (
              <Button type="submit" disabled={saving}>
                {t(saving ? "Saving…" : "Save")}
              </Button>
            )}
            {saved && edited === null && (
              <>
                <a
                  href={saved}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline" })}
                >
                  {t("Try the link")}
                </a>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => void submit(null)}
                >
                  {t("Stop asking")}
                </Button>
              </>
            )}
          </div>
        </form>
      )}
    </SettingRow>
  )
}
