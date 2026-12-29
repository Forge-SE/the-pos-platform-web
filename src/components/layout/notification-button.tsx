import { useEffect, useState } from "react"
import { gql } from "@apollo/client"
import {
  useApolloClient,
  useMutation,
  useQuery,
  useSubscription,
} from "@apollo/client/react"
import { Popover } from "@base-ui/react/popover"
import { BellIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/language-provider"
import { toast } from "@/components/ui/toaster"
import { POLL_INTERVAL } from "@/lib/polling"
import { manages } from "@/lib/roles"
import { useUrlState } from "@/lib/url-state"
import { useSessionProfile } from "@/lib/use-session-profile"

type Notice = {
  id: string
  kind: string
  title: string
  body: string
  href: string | null
  readAt: string | null
  createdAt: string
}

/** Matches the server, which returns the newest 40 notifications. */
const NOTIFICATION_LIMIT = 40

/** These can't wait for someone to look at the bell. */
const URGENT = new Set([
  "REQUEST_WAITING",
  "LOW_RATING",
  "PAYMENT_FAILURE",
  "STATION_OFFLINE",
  "ROOM_CHARGE",
])

const NOTIFICATIONS_QUERY = gql`
  query RestaurantNotifications {
    notifications {
      id
      kind
      title
      body
      href
      readAt
      createdAt
    }
  }
`

const MARK_READ = gql`
  mutation MarkNotificationsRead {
    markNotificationsRead
  }
`

const RAISED = gql`
  subscription NotificationRaised {
    notificationRaised {
      id
      kind
      title
      body
      href
      readAt
      createdAt
    }
  }
`

function when(value: string, locale: string) {
  const then = new Date(value).getTime()
  const minutes = Math.max(1, Math.round((Date.now() - then) / 60_000))
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
  if (minutes < 60) return relative.format(-minutes, "minute")
  const hours = Math.round(minutes / 60)
  if (hours < 24) return relative.format(-hours, "hour")
  const days = Math.round(hours / 24)
  return relative.format(-days, "day")
}

export function NotificationButton() {
  const { t, locale } = useLanguage()
  const [, setSettings] = useUrlState("settings")
  const [tab, setTab] = useState<"all" | "inbox" | "archived">("all")
  const client = useApolloClient()
  const manager = manages(useSessionProfile())
  const { data, refetch } = useQuery<{ notifications: Notice[] }>(
    NOTIFICATIONS_QUERY,
    // New notices arrive over the subscription; the poll only repairs gaps.
    { pollInterval: POLL_INTERVAL.FALLBACK }
  )
  const { data: raised } = useSubscription<{ notificationRaised: Notice }>(
    RAISED
  )
  const [markRead] = useMutation(MARK_READ)
  const notices = data?.notifications ?? []

  useEffect(() => {
    const notice = raised?.notificationRaised
    if (!notice) return
    // Prepend the pushed notice instead of re-downloading the whole list.
    client.cache.updateQuery<{ notifications: Notice[] }>(
      { query: NOTIFICATIONS_QUERY },
      (current) =>
        current
          ? {
              notifications: [
                notice,
                ...current.notifications.filter(({ id }) => id !== notice.id),
              ].slice(0, NOTIFICATION_LIMIT),
            }
          : current
    )
    // There can be two bells on a page; the id keeps it to one message.
    if (manager && URGENT.has(notice.kind))
      toast({
        id: notice.id,
        title: notice.title,
        description: notice.body,
        href: notice.href ?? undefined,
        status: "error",
      })
  }, [raised, client, manager])

  const visible = notices.filter((notice) => {
    if (tab === "inbox") return !notice.readAt
    if (tab === "archived") return Boolean(notice.readAt)
    return true
  })
  const unread = notices.filter((notice) => !notice.readAt).length

  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("Notifications")}
            className="relative text-muted-foreground data-popup-open:bg-muted data-popup-open:text-foreground"
          />
        }
      >
        <BellIcon aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute top-2 right-2 size-2 rounded-full bg-destructive ring-2 ring-card" />
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="end"
          sideOffset={12}
          className="z-50 outline-none"
        >
          <Popover.Popup className="motion-popup mobile-notification-panel w-[min(28rem,calc(100vw-2.25rem))] overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-[0_0_0_1px_oklch(0_0_0/0.08),0_12px_32px_oklch(0.18_0.03_150/0.14)] outline-none">
            <div className="flex h-14 items-center justify-between px-5">
              <span className="text-sm font-semibold">
                {t("Notifications")}
              </span>
              <Button
                variant="link"
                size="sm"
                className="h-auto px-0 text-secondary"
                onClick={() => {
                  void markRead().then(() => refetch())
                }}
              >
                {t("Mark all as read")}
              </Button>
            </div>
            <div className="flex gap-2 px-5 pb-3">
              {(
                [
                  ["all", "All"],
                  ["inbox", "Inbox"],
                  ["archived", "Archived"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${tab === value ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground"}`}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <div className="max-h-96 overflow-y-auto border-t border-border/70">
              {visible.length === 0 ? (
                <p className="px-5 py-8 text-sm text-muted-foreground">
                  {t(
                    "Nothing here. Guests kept waiting, payment problems, low stock and other alerts show up here."
                  )}
                </p>
              ) : (
                visible.map((notice) => (
                  <a
                    key={notice.id}
                    href={notice.href ?? "/overview"}
                    className="block border-b border-border/60 px-5 py-3 last:border-0 hover:bg-muted/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium">{notice.title}</p>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {when(notice.createdAt, locale)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-5 text-muted-foreground">
                      {notice.body}
                    </p>
                  </a>
                ))
              )}
            </div>
            {manager && (
              <Popover.Close
                render={
                  <a
                    href="?settings=alerts"
                    onClick={(event) => {
                      event.preventDefault()
                      setSettings("alerts")
                    }}
                  />
                }
                nativeButton={false}
                className="flex min-h-12 items-center border-t border-border/70 px-5 text-sm font-medium text-secondary hover:bg-muted/50"
              >
                {t("Choose your alerts")}
              </Popover.Close>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
