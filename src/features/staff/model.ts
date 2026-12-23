import { gql } from "@apollo/client"
import { ROLE_LABELS } from "@/lib/roles"
import type { StaffRole } from "@/lib/permissions"

export type { StaffRole }

export const STAFF_QUERY = gql`
  query StaffManagement {
    staff {
      id
      name
      role
      roles
      active
      permissions
      defaultPermissions
      avatarUrl
      pinSet
    }
  }
`

export const CREATE_STAFF = gql`
  mutation CreateStaff($input: CreateStaffInput!) {
    createStaff(input: $input) {
      id
      name
      role
      roles
      active
      permissions
      avatarUrl
      pinSet
    }
  }
`

export const REQUEST_STAFF_AVATAR = gql`
  mutation RequestStaffAvatarUpload($staffId: ID!, $contentType: String!) {
    requestStaffAvatarUpload(staffId: $staffId, contentType: $contentType) {
      objectKey
      url
      method
      headers {
        name
        value
      }
    }
  }
`

export const COMPLETE_STAFF_AVATAR = gql`
  mutation CompleteStaffAvatarUpload($staffId: ID!, $objectKey: String!) {
    completeStaffAvatarUpload(staffId: $staffId, objectKey: $objectKey) {
      id
      avatarUrl
    }
  }
`

export const UPDATE_STAFF_PERMISSIONS = gql`
  mutation UpdateStaffPermissions($staffId: ID!, $permissions: [String!]!) {
    updateStaffPermissions(staffId: $staffId, permissions: $permissions) {
      id
      name
      role
      roles
      active
      permissions
      defaultPermissions
    }
  }
`

export const UPDATE_STAFF_ROLES = gql`
  mutation UpdateStaffRoles($staffId: ID!, $roles: [Role!]!) {
    updateStaffRoles(staffId: $staffId, roles: $roles) {
      id
      role
      roles
      permissions
      defaultPermissions
    }
  }
`

export interface StaffMember {
  id: string
  name: string
  /** The most senior role held. */
  role: StaffRole
  /** Every role held. */
  roles?: StaffRole[]
  active: boolean
  permissions?: string[]
  /** What the roles grant before any individual changes. */
  defaultPermissions?: string[]
  avatarUrl?: string | null
  pinSet?: boolean
}

export interface StaffData {
  staff: StaffMember[]
}

export const roleLabels = ROLE_LABELS

export function readableStaffError(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return message || "Could not save this staff profile. Please try again."
}
