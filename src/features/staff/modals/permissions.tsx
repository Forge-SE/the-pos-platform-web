import { useEffect, useMemo, useState } from "react"
import { useMutation } from "@apollo/client/react"
import { Dialog } from "@base-ui/react/dialog"
import {
  ArrowCounterClockwiseIcon,
  LockSimpleIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toaster"
import {
  UPDATE_STAFF_PERMISSIONS,
  readableStaffError,
} from "@/features/staff/model"
import type { StaffMember } from "@/features/staff/model"
import {
  changeSummary,
  editLockReason,
  permissionRows,
  roleDefaults,
  sameSet,
} from "@/features/staff/permission-rules"
import type {
  PermissionChange,
  PermissionEditor,
} from "@/features/staff/permission-rules"
import { PERMISSION_META } from "@/lib/permissions"
import { rolesLabel } from "@/lib/roles"

import { StaffDialog } from "./staff-dialog"

const changeBadge: Record<
  PermissionChange,
  { label: string; className: string } | null
> = {
  default: null,
  off: null,
  granted: {
    label: "Added",
    className:
      "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  revoked: {
    label: "Removed",
    className:
      "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
}

export function StaffPermissionsDialog({
  member,
  editor,
  open,
  onOpenChange,
  onUpdated,
}: {
  member: StaffMember | null
  editor: PermissionEditor | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpdated: () => void
}) {
  const [save, { loading: saving }] = useMutation(UPDATE_STAFF_PERMISSIONS)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [formError, setFormError] = useState<string | null>(null)

  const saved = useMemo(() => member?.permissions ?? [], [member])
  // Start from what is saved whenever the dialog opens or a save lands.
  useEffect(() => {
    setSelected(new Set(saved))
    setFormError(null)
  }, [saved, open])

  const subject = member
    ? {
        id: member.id,
        role: member.role,
        roles: member.roles,
        permissions: saved,
        defaultPermissions: member.defaultPermissions,
      }
    : null
  const rows = subject ? permissionRows(editor, subject, selected) : []
  const lock = subject ? editLockReason(editor, subject) : null
  const summary = changeSummary(rows)
  const defaults = subject ? roleDefaults(subject) : []
  const dirty = !sameSet(selected, saved)
  const atDefaults = sameSet(selected, defaults)
  const resettable = rows.every(
    (row) => !row.lockedReason || row.enabled === row.roleDefault
  )

  function toggle(permission: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(permission)
      else next.delete(permission)
      return next
    })
  }

  async function submit() {
    if (!member) return
    try {
      setFormError(null)
      await save({
        variables: { staffId: member.id, permissions: [...selected] },
      })
      toast({
        title: `Saved ${member.name}'s permissions.`,
        description: "They apply on their next action; no need to sign out.",
        status: "success",
      })
      onUpdated()
      onOpenChange(false)
    } catch (error) {
      setFormError(readableStaffError(error))
    }
  }

  return (
    <StaffDialog
      open={open}
      onOpenChange={onOpenChange}
      title={member ? `${member.name}'s permissions` : "Permissions"}
      description={
        member
          ? `Starts from what their roles allow (${rolesLabel(member)}). Turn individual permissions on or off for this person only.`
          : "Choose what this person can do."
      }
      footer={
        <div className="staff-permissions-footer flex flex-wrap items-center justify-between gap-2">
          {!lock && (
            <Button
              type="button"
              variant="ghost"
              disabled={Boolean(lock) || atDefaults || !resettable || saving}
              onClick={() => setSelected(new Set(defaults))}
            >
              <ArrowCounterClockwiseIcon data-icon="inline-start" />
              Reset to role defaults
            </Button>
          )}
          <div className="flex gap-2">
            <Dialog.Close
              render={
                <Button type="button" variant="outline">
                  {lock ? "Close" : "Cancel"}
                </Button>
              }
            />
            {!lock && (
              <Button
                type="button"
                disabled={!dirty || saving}
                onClick={() => void submit()}
              >
                {saving && (
                  <SpinnerGapIcon
                    data-icon="inline-start"
                    className="animate-spin"
                  />
                )}
                {saving ? "Saving…" : "Save"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      {member && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="outline">{rolesLabel(member)}</Badge>
            <span className="text-muted-foreground">
              {summary.granted === 0 && summary.revoked === 0
                ? "Using role defaults"
                : [
                    summary.granted > 0 && `${summary.granted} added`,
                    summary.revoked > 0 && `${summary.revoked} removed`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
            </span>
          </div>

          {lock && (
            <p className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground">
              <LockSimpleIcon className="mt-0.5 size-4 shrink-0" />
              {lock}
            </p>
          )}

          <ul
            className="staff-permissions-list divide-y divide-border/60 rounded-lg border border-border/60"
            aria-label="Permissions"
          >
            {rows.map((row) => {
              const meta = PERMISSION_META[row.permission]
              const badge = changeBadge[row.change]
              const id = `perm-${row.permission}`
              return (
                <li
                  key={row.permission}
                  className="staff-permission-row flex items-start gap-3 px-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <label
                        id={`${id}-label`}
                        htmlFor={id}
                        className="text-sm font-medium text-foreground"
                      >
                        {meta.label}
                      </label>
                      {row.roleDefault && (
                        <span className="text-[11px] tracking-[0.04em] text-muted-foreground uppercase">
                          Role default
                        </span>
                      )}
                      {badge && (
                        <Badge variant="outline" className={badge.className}>
                          {badge.label}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {meta.description}
                    </p>
                    {row.lockedReason && !lock && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground/80">
                        <LockSimpleIcon className="size-3 shrink-0" />
                        {row.lockedReason}
                      </p>
                    )}
                  </div>
                  <Switch
                    id={id}
                    className="mt-0.5"
                    checked={row.enabled}
                    disabled={Boolean(row.lockedReason) || saving}
                    onCheckedChange={(checked) =>
                      toggle(row.permission, checked)
                    }
                    aria-describedby={`${id}-description`}
                  />
                  <span id={`${id}-description`} className="sr-only">
                    {meta.description}
                    {row.lockedReason ? ` ${row.lockedReason}` : ""}
                  </span>
                </li>
              )
            })}
          </ul>

          {formError && (
            <FieldError className="flex items-start gap-2">
              <WarningCircleIcon className="mt-0.5 size-4 shrink-0" />
              {formError}
            </FieldError>
          )}
        </div>
      )}
    </StaffDialog>
  )
}
