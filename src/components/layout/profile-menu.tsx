import { Menu } from "@base-ui/react/menu"
import {
  DotsThreeCircleIcon,
  GearIcon,
  GlobeIcon,
  MoonIcon,
  QuestionIcon,
  SignOutIcon,
  StorefrontIcon,
  SunIcon,
} from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/components/theme-provider"
import { useLanguage } from "@/components/language-provider"
import { APP_VERSION } from "@/lib/app-version"

export function ProfileMenu({
  onSignOut,
  onOpenSettings,
  onOpenPreferences,
  onSwitchBranch,
  onReplayWalkthrough,
}: {
  onSignOut: () => void
  onOpenSettings?: () => void
  onOpenPreferences?: () => void
  onSwitchBranch?: () => void
  onReplayWalkthrough?: () => void
}) {
  const { theme, setTheme } = useTheme()
  const { t } = useLanguage()
  const menuItemClass =
    "flex min-h-9 cursor-default items-center gap-2 rounded-md px-2.5 text-xs font-medium outline-none select-none data-highlighted:bg-muted data-highlighted:text-foreground"

  return (
    <Menu.Root>
      <Menu.Trigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("Open profile menu")}
            title={t("Profile actions")}
          />
        }
      >
        <DotsThreeCircleIcon aria-hidden="true" weight="bold" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="top"
          align="end"
          sideOffset={8}
          className="z-50 outline-none"
        >
          <Menu.Popup className="motion-popup min-w-40 rounded-lg bg-popover p-1.5 text-popover-foreground shadow-[0_0_0_1px_oklch(0_0_0/0.08),0_8px_24px_oklch(0.18_0.03_150/0.12)] outline-none dark:shadow-[0_0_0_1px_oklch(1_0_0/0.1)]">
            {onSwitchBranch && (
              <Menu.Item className={menuItemClass} onClick={onSwitchBranch}>
                <StorefrontIcon aria-hidden="true" className="size-4" />
                {t("Switch branch")}
              </Menu.Item>
            )}
            {onOpenSettings && (
              <Menu.Item className={menuItemClass} onClick={onOpenSettings}>
                <GearIcon aria-hidden="true" className="size-4" />
                {t("Settings")}
              </Menu.Item>
            )}
            {!onOpenSettings && onOpenPreferences && (
              <Menu.Item className={menuItemClass} onClick={onOpenPreferences}>
                <GlobeIcon aria-hidden="true" className="size-4" />
                {t("Preferences")}
              </Menu.Item>
            )}
            {onReplayWalkthrough && (
              <Menu.Item
                className={menuItemClass}
                onClick={onReplayWalkthrough}
              >
                <QuestionIcon aria-hidden="true" className="size-4" />
                {t("Show me around")}
              </Menu.Item>
            )}
            <Menu.Item
              className={menuItemClass}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? (
                <SunIcon aria-hidden="true" className="size-4" />
              ) : (
                <MoonIcon aria-hidden="true" className="size-4" />
              )}
              {t(theme === "dark" ? "Light mode" : "Dark mode")}
            </Menu.Item>
            <Menu.Item
              className={`${menuItemClass} text-destructive data-highlighted:bg-destructive/10 data-highlighted:text-destructive`}
              onClick={onSignOut}
            >
              <SignOutIcon aria-hidden="true" className="size-4" />
              {t("Log out")}
            </Menu.Item>
            <p className="mt-1 border-t border-border px-2.5 pt-1.5 pb-0.5 text-[11px] text-muted-foreground tabular-nums">
              v{APP_VERSION}
            </p>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
