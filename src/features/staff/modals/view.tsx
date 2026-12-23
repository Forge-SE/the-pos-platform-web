import { Dialog } from "@base-ui/react/dialog"
import { ShieldCheckIcon } from "@phosphor-icons/react"

import { Badge } from "@/components/ui/badge"
import { StatusBadge } from "@/components/ui/status-badge"
import { Button } from "@/components/ui/button"
import type { StaffMember } from "@/features/staff/model"
import { roleDefaults } from "@/features/staff/permission-rules"
import { StaffAvatar } from "@/features/staff/staff-avatar"
import { PERMISSIONS, PERMISSION_META } from "@/lib/permissions"
import { rolesLabel } from "@/lib/roles"

import { StaffDialog } from "./staff-dialog"

export function ViewStaffDialog({
  member,
  open,
  onOpenChange,
  onEditPermissions,
}: {
  member: StaffMember | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEditPermissions?: (member: StaffMember) => void
}) {
  const effective = new Set(member?.permissions ?? [])
  const defaults = new Set<string>(
    member
      ? roleDefaults({
          id: member.id,
          role: member.role,
          roles: member.roles,
          permissions: member.permissions ?? [],
          defaultPermissions: member.defaultPermissions,
        })
      : []
  )
  return (
    <StaffDialog
      open={open}
      onOpenChange={onOpenChange}
      title={member?.name ?? "Staff member"}
      description="Staff account details."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {member && onEditPermissions && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => onEditPermissions(member)}
            >
              <ShieldCheckIcon data-icon="inline-start" />
              Edit permissions
            </Button>
          )}
          <Dialog.Close
            render={
              <Button type="button" variant="outline">
                Close
              </Button>
            }
          />
        </div>
      }
    >
      {member && (
        <dl className="space-y-4 text-sm">
          <div className="flex items-center gap-3">
            <StaffAvatar
              name={member.name}
              url={member.avatarUrl}
              className="size-14 text-sm"
            />
            <div>
              <p className="font-semibold">{member.name}</p>
              <p className="text-xs text-muted-foreground">
                {member.pinSet ? "PIN is set" : "PIN not chosen yet"}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Roles</dt>
            <dd>
              <Badge variant="outline">{rolesLabel(member)}</Badge>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Status</dt>
            <dd>
              <StatusBadge tone={member.active ? "success" : "destructive"}>
                {member.active ? "Active" : "Inactive"}
              </StatusBadge>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Can do</dt>
            <dd className="mt-2 flex flex-wrap gap-1.5">
              {PERMISSIONS.filter((p) => effective.has(p)).map((p) => (
                <Badge
                  key={p}
                  variant="outline"
                  title={PERMISSION_META[p].description}
                >
                  {PERMISSION_META[p].label}
                  {!defaults.has(p) && " (added)"}
                </Badge>
              ))}
              {effective.size === 0 && (
                <span className="text-muted-foreground">Nothing yet</span>
              )}
            </dd>
            {PERMISSIONS.some((p) => defaults.has(p) && !effective.has(p)) && (
              <p className="mt-2 text-xs text-muted-foreground">
                Removed from role defaults:{" "}
                {PERMISSIONS.filter((p) => defaults.has(p) && !effective.has(p))
                  .map((p) => PERMISSION_META[p].label)
                  .join(", ")}
              </p>
            )}
          </div>
        </dl>
      )}
    </StaffDialog>
  )
}
