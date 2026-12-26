import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery } from "@apollo/client/react"
import { MopedIcon } from "@phosphor-icons/react"

import { EmptyState, ErrorState } from "@/components/content-state"
import { useLanguage } from "@/components/language-provider"
import { LoadingState } from "@/components/loading-state"
import {
  SettingRow,
  SettingsBody,
  SettingsHeader,
} from "@/components/settings/settings-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import { mutationMessage } from "@/features/menu/model"
import { useUrlState } from "@/lib/url-state"
import {
  DELIVERY_PLATFORMS,
  FINISH_DELIVERY_LINK,
  START_DELIVERY_LINK,
  UNLINK_DELIVERY_STORE,
  UPDATE_DELIVERY_STORE,
} from "./model"
import type { DeliveryPlatform, DeliveryStore } from "./model"

const MINUTES = [3, 5, 10, 15, 20, 30]

export function IntegrationsSettings() {
  const { t } = useLanguage()
  const { data, loading, error, refetch } = useQuery(DELIVERY_PLATFORMS)
  const [finish, { loading: finishing }] = useMutation(FINISH_DELIVERY_LINK)
  const [linkError, setLinkError] = useState<string | null>(null)
  // What the platform adds to the address when it sends the manager back.
  const [code, setCode] = useUrlState("code")
  const [state, setState] = useUrlState("state")
  const [refused, setRefused] = useUrlState("error")
  const finished = useRef<string | null>(null)

  async function finishLink(linkState: string, linkCode: string) {
    setLinkError(null)
    try {
      await finish({ variables: { state: linkState, code: linkCode } })
      await refetch()
      toast({ title: t("Store linked"), status: "success" })
      return true
    } catch (caught) {
      setLinkError(mutationMessage(caught, t("Try again in a moment.")))
      return false
    }
  }

  useEffect(() => {
    if (!state || (!code && !refused) || finished.current === state) return
    finished.current = state
    // They work once, so they are of no use in the address or the history.
    setCode(null)
    setState(null)
    setRefused(null)
    if (code) void finishLink(state, code)
    else setLinkError(t("The store was not linked. Start again to allow it."))
  })

  return (
    <>
      <SettingsHeader
        title="Integrations"
        description="Take orders from delivery apps in Ovaal."
      />
      <SettingsBody>
        {linkError && (
          <p role="alert" className="pt-6 text-sm text-destructive">
            {linkError}
          </p>
        )}
        {(loading && !data) || finishing ? (
          <LoadingState label={t("delivery apps")} />
        ) : error && !data ? (
          <ErrorState
            title={t("Could not load delivery apps.")}
            onRetry={refetch}
          />
        ) : !data?.deliveryPlatforms.length ? (
          <EmptyState
            icon={<MopedIcon />}
            action={null}
            title={t("No delivery app is available yet")}
            description={t(
              "Ovaal can’t connect to a delivery app yet. You will link your store here once it can."
            )}
          />
        ) : (
          data.deliveryPlatforms.map((platform) => (
            <Platform
              key={platform.key}
              platform={platform}
              onFinish={finishLink}
              onError={setLinkError}
            />
          ))
        )}
      </SettingsBody>
    </>
  )
}

function Platform({
  platform,
  onFinish,
  onError,
}: {
  platform: DeliveryPlatform
  onFinish: (state: string, code: string) => Promise<boolean>
  onError: (message: string | null) => void
}) {
  const { t } = useLanguage()
  const [start, { loading: starting }] = useMutation(START_DELIVERY_LINK)
  const [unlink, { loading: unlinking }] = useMutation(UNLINK_DELIVERY_STORE, {
    refetchQueries: [DELIVERY_PLATFORMS],
    awaitRefetchQueries: true,
  })
  const [confirming, setConfirming] = useState(false)
  // Set while waiting for a code, for a platform without its own sign-in page.
  const [linkState, setLinkState] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const { store } = platform

  async function link() {
    onError(null)
    try {
      const { data } = await start({ variables: { platform: platform.key } })
      const started = data!.startDeliveryLink
      if (started.url) window.location.assign(started.url)
      else setLinkState(started.state)
    } catch (caught) {
      onError(mutationMessage(caught, t("Try again in a moment.")))
    }
  }

  async function remove(id: string) {
    onError(null)
    try {
      await unlink({ variables: { id } })
      toast({ title: t("Store unlinked"), status: "success" })
    } catch (caught) {
      onError(mutationMessage(caught, t("Try again in a moment.")))
    }
    setConfirming(false)
  }

  return (
    <section aria-label={platform.name} className="py-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {platform.name}
            {store && <StatusBadge tone="success">{t("Linked")}</StatusBadge>}
          </h3>
          <p className="mt-1 text-xs break-words text-muted-foreground">
            {store?.name ?? t("Not linked")}
          </p>
        </div>
        {!store && !linkState && (
          <Button
            className="h-11"
            disabled={starting}
            onClick={() => void link()}
          >
            {t("Link store")}
          </Button>
        )}
        {store && !confirming && (
          <Button
            variant="outline"
            className="h-11"
            onClick={() => setConfirming(true)}
          >
            {t("Unlink")}
          </Button>
        )}
      </div>
      {store && confirming && (
        <div className="mt-4 rounded-lg bg-muted/50 p-4">
          <p className="text-sm">
            {t("New orders from this app will stop arriving in Ovaal.")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="destructive"
              className="h-11"
              disabled={unlinking}
              onClick={() => void remove(store.id)}
            >
              {t("Unlink store")}
            </Button>
            <Button
              variant="ghost"
              className="h-11"
              onClick={() => setConfirming(false)}
            >
              {t("Keep it linked")}
            </Button>
          </div>
        </div>
      )}
      {linkState && !store && (
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            // The state works once, so a wrong code means starting again.
            void onFinish(linkState, code).then(() => {
              setLinkState(null)
              setCode("")
            })
          }}
        >
          <label className="min-w-0 flex-1 text-sm font-medium">
            {t("Code from the delivery app")}
            <Input
              className="mt-1.5 h-11"
              autoComplete="off"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <Button type="submit" className="h-11" disabled={!code.trim()}>
            {t("Link store")}
          </Button>
        </form>
      )}
      {store && <StoreSettings store={store} />}
    </section>
  )
}

function StoreSettings({ store }: { store: DeliveryStore }) {
  const { t } = useLanguage()
  const [save, { loading }] = useMutation(UPDATE_DELIVERY_STORE)
  const [error, setError] = useState<string | null>(null)
  const choices = MINUTES.includes(store.acceptMinutes)
    ? MINUTES
    : [...MINUTES, store.acceptMinutes].sort((a, b) => a - b)

  async function change(next: Partial<DeliveryStore>) {
    setError(null)
    try {
      await save({
        variables: {
          id: store.id,
          autoAccept: store.autoAccept,
          acceptMinutes: store.acceptMinutes,
          ...next,
        },
      })
    } catch (caught) {
      setError(mutationMessage(caught, t("Try again in a moment.")))
    }
  }

  return (
    <div className="mt-4 border-t border-dashed border-border/70">
      <SettingRow
        title="Accept orders automatically"
        description="Orders go straight to the kitchen while a shift is open. One that can’t be accepted, such as a sold-out item, waits for you."
      >
        <Switch
          checked={store.autoAccept}
          disabled={loading}
          aria-label={t("Accept orders automatically")}
          onCheckedChange={(autoAccept) => void change({ autoAccept })}
        />
      </SettingRow>
      <SettingRow
        title="Time to accept"
        description="An alarm sounds while an order waits. If nobody accepts it in time, it is rejected on the delivery app."
      >
        <select
          aria-label={t("Time to accept")}
          className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-40"
          value={store.acceptMinutes}
          disabled={loading}
          onChange={(event) =>
            void change({ acceptMinutes: Number(event.target.value) })
          }
        >
          {choices.map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes} {t("minutes")}
            </option>
          ))}
        </select>
      </SettingRow>
      {error && (
        <p role="alert" className="pt-3 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
