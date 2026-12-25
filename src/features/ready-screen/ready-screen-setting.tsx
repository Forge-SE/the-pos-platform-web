import { useState } from "react"
import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { SettingRow } from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"

const READY_SCREEN: TypedDocumentNode<{ readyScreenUrl: string | null }> = gql`
  query ReadyScreen {
    readyScreenUrl
  }
`

const SET_READY_SCREEN: TypedDocumentNode<
  { setReadyScreen: string | null },
  { enabled: boolean }
> = gql`
  mutation SetReadyScreen($enabled: Boolean!) {
    setReadyScreen(enabled: $enabled)
  }
`

/** Switches the customers' screen on and off, and gives its link. */
export function ReadyScreenSetting() {
  const { t } = useLanguage()
  const [error, setError] = useState<string | null>(null)
  const { data } = useQuery(READY_SCREEN)
  const [save, { loading }] = useMutation(SET_READY_SCREEN, {
    update: (cache, result) => {
      if (result.data)
        cache.writeQuery({
          query: READY_SCREEN,
          data: { readyScreenUrl: result.data.setReadyScreen },
        })
    },
  })
  const url = data?.readyScreenUrl
    ? new URL(data.readyScreenUrl, window.location.origin).href
    : null

  async function change(enabled: boolean) {
    setError(null)
    try {
      await save({ variables: { enabled } })
    } catch (caught) {
      setError(mutationMessage(caught, t("Could not change the Ready screen.")))
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      toast({ title: t("Link copied"), status: "success" })
    } catch {
      toast({ title: t("Could not copy the link"), status: "error" })
    }
  }

  return (
    <SettingRow
      title="Ready screen"
      description="A counter screen with the first names of customers whose orders are ready. Names leave when collected, or after 15 minutes. Open the link on that screen; nobody needs to sign in."
    >
      <div className="flex flex-col gap-3">
        <Switch
          checked={Boolean(url)}
          disabled={!data || loading}
          aria-label={t("Ready screen")}
          onCheckedChange={(next) => void change(next)}
        />
        {url && (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<a href={url} target="_blank" rel="noreferrer" />}
              >
                {t("Open screen")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void copy(url)}
              >
                {t("Copy link")}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t(
                "Switching it off closes every open screen. Switching it on again makes a new link."
              )}
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </SettingRow>
  )
}
