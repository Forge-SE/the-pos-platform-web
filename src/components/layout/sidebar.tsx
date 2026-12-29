import {
  primaryNavigationFor,
  managementNavigation,
  planShows,
  seesManagementItem,
} from "./navigation-model"
import { useState } from "react"
import { gql } from "@apollo/client"
import { useQuery } from "@apollo/client/react"
import type { Icon } from "@phosphor-icons/react"
import { SidebarIcon } from "@phosphor-icons/react"
import { Link, useRouterState } from "@tanstack/react-router"

import { BranchSwitcher, useBranches } from "@/features/brands/branch-switcher"
import { ProfileMenu } from "@/components/layout/profile-menu"
import { usePlanAccess } from "@/lib/plan-access"
import { useLanguage } from "@/components/language-provider"
import { OvaalMark } from "@/components/ovaal-mark"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import type { AccessTokenProfile } from "@/lib/auth-token"
import type { Permission } from "@/lib/permissions"
import { rolesLabel } from "@/lib/roles"

export {
  primaryNavigationFor,
  managementNavigation,
  seesManagementItem,
} from "./navigation-model"

const SIDEBAR_PROFILE_QUERY = gql`
  query SidebarProfile {
    me {
      avatarUrl
    }
  }
`

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
}

function NavigationSection({
  label,
  items,
  collapsed,
  onOpenSettings,
}: {
  label: string
  items: ReadonlyArray<{
    label: string
    to: string
    icon: Icon
    permission?: Permission
  }>
  collapsed: boolean
  onOpenSettings?: () => void
}) {
  const { t } = useLanguage()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  return (
    <nav aria-label={t(label)} className="mt-7 first:mt-8">
      {!collapsed && (
        <p className="px-2.5 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
          {t(label)}
        </p>
      )}
      <ul className="mt-2 space-y-1">
        {items.map((item) => {
          const active = pathname === item.to
          const className = `flex min-h-10 flex-1 items-center rounded-md text-sm font-medium transition-[background-color,color,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 ${collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"} ${active ? "bg-primary/25 text-secondary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`
          return (
            <li key={item.label} className="flex items-center gap-1">
              <span
                aria-hidden="true"
                className={`h-6 w-[3px] shrink-0 rounded-full bg-secondary transition-opacity duration-150 ${active ? "opacity-100" : "opacity-0"}`}
              />
              {item.to === "/settings" ? (
                <button
                  type="button"
                  data-nav={item.to}
                  onClick={onOpenSettings}
                  aria-label={collapsed ? t(item.label) : undefined}
                  title={collapsed ? t(item.label) : undefined}
                  className={className}
                >
                  <item.icon aria-hidden="true" className="size-4" />
                  {!collapsed && t(item.label)}
                </button>
              ) : (
                <Link
                  to={item.to}
                  data-nav={item.to}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? t(item.label) : undefined}
                  title={collapsed ? t(item.label) : undefined}
                  className={className}
                >
                  <item.icon
                    aria-hidden="true"
                    className="size-4"
                    weight={active ? "fill" : "regular"}
                  />
                  {!collapsed && t(item.label)}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function Sidebar({
  profile,
  collapsed,
  onCollapsedChange,
  onSignOut,
  onOpenSettings,
  onOpenPreferences,
  onReplayWalkthrough,
}: {
  profile: AccessTokenProfile
  collapsed: boolean
  onCollapsedChange: () => void
  onSignOut: () => void
  onOpenSettings?: () => void
  onOpenPreferences?: () => void
  onReplayWalkthrough?: () => void
}) {
  const { t } = useLanguage()
  const { has } = usePlanAccess()
  const { canSwitch } = useBranches()
  const [switching, setSwitching] = useState(false)
  const management = managementNavigation.filter(
    (item) =>
      seesManagementItem(profile, item) && planShows(profile, item.to, has)
  )
  const me = useQuery<{ me: { avatarUrl: string | null } }>(
    SIDEBAR_PROFILE_QUERY
  )
  const avatarUrl = me.data?.me.avatarUrl

  return (
    <aside
      className={`hidden min-h-0 flex-col overflow-hidden py-4 lg:flex lg:h-full ${collapsed ? "px-2" : "px-3"}`}
    >
      <div
        className={`flex min-h-12 shrink-0 items-center ${collapsed ? "justify-center" : "gap-2"}`}
      >
        {!collapsed && (
          <Link
            to="/overview"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-1 font-brand focus-visible:outline-2 focus-visible:outline-ring"
          >
            <OvaalMark elevated={false} />
            <span className="min-w-0">
              <span className="block text-sm font-semibold tracking-[-0.025em]">
                Ovaal
              </span>
              <span className="block truncate text-[10px] text-muted-foreground">
                {t("Point of Sale")}
              </span>
            </span>
          </Link>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onCollapsedChange}
          aria-label={t(collapsed ? "Expand sidebar" : "Collapse sidebar")}
          aria-expanded={!collapsed}
          title={t(collapsed ? "Expand sidebar" : "Collapse sidebar")}
          className="shrink-0"
        >
          <SidebarIcon
            aria-hidden="true"
            weight={collapsed ? "regular" : "fill"}
          />
        </Button>
      </div>

      <div className="min-h-0 flex-1 [scrollbar-width:none] overflow-y-auto pb-4 [&::-webkit-scrollbar]:hidden">
        <NavigationSection
          label="General"
          items={primaryNavigationFor(profile).filter((item) =>
            planShows(profile, item.to, has)
          )}
          collapsed={collapsed}
        />
        {management.length > 0 && (
          <NavigationSection
            label="Manage"
            items={management}
            collapsed={collapsed}
            onOpenSettings={onOpenSettings}
          />
        )}
      </div>

      <div className="shrink-0 border-t border-sidebar-border pt-4">
        <div
          className={`flex items-center ${collapsed ? "justify-center" : "gap-3 px-2"}`}
        >
          <Avatar size="lg">
            {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
            <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
              {initials(profile.name)}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{profile.name}</p>
              <p className="text-[10px] text-muted-foreground">
                {rolesLabel(profile, t)}
              </p>
            </div>
          )}
          <ProfileMenu
            onSignOut={onSignOut}
            onOpenSettings={onOpenSettings}
            onOpenPreferences={onOpenPreferences}
            onReplayWalkthrough={onReplayWalkthrough}
            onSwitchBranch={canSwitch ? () => setSwitching(true) : undefined}
          />
        </div>
      </div>
      <BranchSwitcher open={switching} onOpenChange={setSwitching} />
    </aside>
  )
}
