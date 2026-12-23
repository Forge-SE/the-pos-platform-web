import { useState } from "react"
import { useMutation } from "@apollo/client/react"
import { Dialog } from "@base-ui/react/dialog"
import {
  ImageIcon,
  InfoIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toaster"
import { uploadStaffAvatar } from "@/features/staff/avatar-upload"
import {
  COMPLETE_STAFF_AVATAR,
  UPDATE_STAFF_ROLES,
  readableStaffError,
} from "@/features/staff/model"
import type { StaffMember, StaffRole } from "@/features/staff/model"
import { editLockReason, sameSet } from "@/features/staff/permission-rules"
import type { PermissionEditor } from "@/features/staff/permission-rules"
import { RolePicker } from "@/features/staff/role-picker"
import { StaffAvatar } from "@/features/staff/staff-avatar"
import { TEAM_ROLES, rolesOf } from "@/lib/roles"

import { StaffDialog } from "./staff-dialog"

export function EditStaffDialog({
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
  const [completeUpload] = useMutation(COMPLETE_STAFF_AVATAR)
  const [updateRoles, { loading: saving }] = useMutation(UPDATE_STAFF_ROLES)
  // The page remounts this dialog for each person, so this starts from them.
  const saved = member ? [...rolesOf(member)] : []
  const [roles, setRoles] = useState<StaffRole[]>(saved)
  const lock = member ? editLockReason(editor, member, "roles") : null
  const dirty = !sameSet(roles, saved)
  const [uploading, setUploading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  async function saveRoles() {
    if (!member) return
    try {
      setFormError(null)
      await updateRoles({ variables: { staffId: member.id, roles } })
      toast({
        title: `Saved ${member.name}'s roles.`,
        description: "They apply on their next action; no need to sign out.",
        status: "success",
      })
      onUpdated()
      onOpenChange(false)
    } catch (error) {
      setFormError(readableStaffError(error))
    }
  }

  async function changePhoto(file: File) {
    if (!member) return
    try {
      setUploading(true)
      setFormError(null)
      await uploadStaffAvatar(
        (variables) => completeUpload({ variables }),
        member.id,
        file
      )
      onUpdated()
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Could not update the photo."
      )
    } finally {
      setUploading(false)
    }
  }

  return (
    <StaffDialog
      open={open}
      onOpenChange={onOpenChange}
      title={member ? `Edit ${member.name}` : "Edit staff"}
      description="Change their photo, or switch their roles on and off."
      footer={
        <div className="flex justify-end gap-2">
          <Dialog.Close
            render={
              <Button type="button" variant="outline">
                {dirty ? "Cancel" : "Close"}
              </Button>
            }
          />
          {!lock && (
            <Button
              type="button"
              disabled={!dirty || saving}
              onClick={() => void saveRoles()}
            >
              {saving && (
                <SpinnerGapIcon
                  data-icon="inline-start"
                  className="animate-spin motion-reduce:animate-none"
                />
              )}
              {saving ? "Saving…" : "Save roles"}
            </Button>
          )}
        </div>
      }
    >
      {member && (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <StaffAvatar
              name={member.name}
              url={member.avatarUrl}
              className="size-16 text-base"
            />
            <div>
              <input
                id="edit-staff-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void changePhoto(file)
                  event.currentTarget.value = ""
                }}
              />
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() =>
                  document.getElementById("edit-staff-photo")?.click()
                }
              >
                {uploading ? (
                  <SpinnerGapIcon
                    data-icon="inline-start"
                    className="animate-spin"
                  />
                ) : (
                  <ImageIcon data-icon="inline-start" />
                )}
                {uploading ? "Uploading…" : "Change photo"}
              </Button>
            </div>
          </div>
          <Field>
            <FieldLabel htmlFor="edit-staff-name">Name</FieldLabel>
            <Input id="edit-staff-name" value={member.name} disabled readOnly />
          </Field>
          <Field>
            <FieldTitle>Roles</FieldTitle>
            {member.role === "OWNER" && (
              <p className="text-xs text-muted-foreground">
                Owner, plus any roles you switch on here.
              </p>
            )}
            <RolePicker
              idPrefix="edit-staff-role"
              options={TEAM_ROLES}
              selected={roles}
              editor={editor}
              disabled={Boolean(lock) || saving}
              onChange={setRoles}
            />
          </Field>
          <p className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs text-muted-foreground">
            <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {lock ??
              "They keep one PIN for all their roles. Changes apply on their next action; no need to sign out."}
          </p>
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
