import { useState } from "react"
import { gql } from "@apollo/client"
import { useMutation, useQuery } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { SettingRow } from "@/components/settings/settings-layout"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { refreshAccessToken } from "@/lib/auth-session"

const SMALL_TEAM_MODE = gql`
  query SmallTeamMode {
    restaurant {
      id
      smallTeamMode
    }
  }
`

const SET_SMALL_TEAM_MODE = gql`
  mutation SetSmallTeamMode($enabled: Boolean!) {
    setSmallTeamMode(enabled: $enabled) {
      id
      smallTeamMode
    }
  }
`

/** Owners only. Puts the whole team on the Order & Kitchen screen. */
export function SmallTeamSetting() {
  const { t } = useLanguage()
  const [error, setError] = useState<string | null>(null)
  const { data } = useQuery<{ restaurant: { smallTeamMode: boolean } }>(
    SMALL_TEAM_MODE
  )
  const [save, { loading }] = useMutation(SET_SMALL_TEAM_MODE)
  const enabled = data?.restaurant.smallTeamMode ?? false

  async function change(next: boolean) {
    setError(null)
    try {
      await save({ variables: { enabled: next } })
      toast({
        title: t(next ? "Small team mode is on" : "Small team mode is off"),
        description: t(
          next
            ? "Everyone now sells and cooks from one screen."
            : "Everyone is back to their own roles."
        ),
        status: "success",
      })
      // This changes the owner's own roles too, so show them right away.
      await refreshAccessToken().catch(() => undefined)
    } catch (caught) {
      setError(mutationMessage(caught, "Could not change small team mode."))
    }
  }

  return (
    <SettingRow
      title="Small team mode"
      description="Everyone on the team takes orders, takes payment and runs the kitchen from one screen. Switch it off and each person goes back to their own roles."
    >
      <div className="flex flex-col gap-2">
        <Switch
          checked={enabled}
          disabled={!data || loading}
          aria-label={t("Small team mode")}
          onCheckedChange={(next) => void change(next)}
        />
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </SettingRow>
  )
}
