import { LockSimpleIcon } from "@phosphor-icons/react"

import { useLanguage } from "@/components/language-provider"
import { Switch } from "@/components/ui/switch"
import { roleLabels } from "@/features/staff/model"
import type { StaffRole } from "@/features/staff/model"
import { roleLockReason } from "@/features/staff/permission-rules"
import type { PermissionEditor } from "@/features/staff/permission-rules"

const roleHelp: Record<StaffRole, string> = {
  CASHIER: "Takes orders and payments.",
  KITCHEN: "Prepares orders and marks them ready.",
  MANAGER: "Runs the team, menu, stock and settings.",
  OWNER: "Has full control of the restaurant.",
}

/** One switch per role. Someone can hold any mix with the same PIN. */
export function RolePicker({
  idPrefix,
  options,
  selected,
  editor,
  disabled = false,
  onChange,
}: {
  idPrefix: string
  options: readonly StaffRole[]
  selected: readonly StaffRole[]
  editor: PermissionEditor | null
  disabled?: boolean
  onChange: (roles: StaffRole[]) => void
}) {
  const { t } = useLanguage()
  return (
    <ul
      aria-label={t("Roles")}
      className="divide-y divide-border/60 rounded-lg border border-border/60"
    >
      {options.map((role) => {
        const id = `${idPrefix}-${role.toLowerCase()}`
        const checked = selected.includes(role)
        const locked = disabled ? null : roleLockReason(editor, selected, role)
        return (
          <li key={role} className="flex items-center gap-3 px-3 py-3">
            <label htmlFor={id} className="min-w-0 flex-1">
              <span className="block text-sm font-medium">
                {t(roleLabels[role])}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {t(roleHelp[role])}
              </span>
              {locked && (
                <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <LockSimpleIcon
                    aria-hidden="true"
                    className="size-3 shrink-0"
                  />
                  {t(locked)}
                </span>
              )}
            </label>
            <Switch
              id={id}
              checked={checked}
              disabled={disabled || Boolean(locked)}
              onCheckedChange={(on) =>
                onChange(
                  on
                    ? [...selected, role]
                    : selected.filter((value) => value !== role)
                )
              }
            />
          </li>
        )
      })}
    </ul>
  )
}
