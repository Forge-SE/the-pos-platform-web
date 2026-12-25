import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import type { AuthSessionTokens, RestaurantRole } from "@/lib/auth-token"

export interface MyBranch {
  id: string
  name: string
  code: string
  address: string | null
  city: string | null
  suspended: boolean
  current: boolean
  role: RestaurantRole
  roles: RestaurantRole[]
}

export interface MyBrand {
  id: string
  name: string
  isAdmin: boolean
  payingBranchName: string
  paysHere: boolean
}

export interface BrandPerson {
  id: string
  name: string
  isAdmin: boolean
  branches: {
    staffId: string
    branchId: string
    branchName: string
    roles: RestaurantRole[]
    removable: boolean
  }[]
}

/** Empty for restaurants that aren't part of a brand. */
export const MY_BRANCHES: TypedDocumentNode<{
  myBranches: MyBranch[]
  myBrand: MyBrand | null
}> = gql`
  query MyBranches {
    myBranches {
      id
      name
      code
      address
      city
      suspended
      current
      role
      roles
    }
    myBrand {
      id
      name
      isAdmin
      payingBranchName
      paysHere
    }
  }
`

export const SWITCH_BRANCH: TypedDocumentNode<
  { switchBranch: AuthSessionTokens },
  { branchId: string; pin: string | null }
> = gql`
  mutation SwitchBranch($branchId: ID!, $pin: String) {
    switchBranch(branchId: $branchId, pin: $pin) {
      accessToken
      refreshToken
    }
  }
`

const PERSON_FIELDS = `
  id name isAdmin
  branches { staffId branchId branchName roles removable }
`

export const BRAND_TEAM: TypedDocumentNode<{ brandTeam: BrandPerson[] }> = gql`
  query BrandTeam {
    brandTeam { ${PERSON_FIELDS} }
  }
`

export const ASSIGN_STAFF: TypedDocumentNode<
  { assignStaffToBranch: BrandPerson[] },
  { staffId: string; branchId: string; role: RestaurantRole }
> = gql`
  mutation AssignStaffToBranch($staffId: ID!, $branchId: ID!, $role: Role!) {
    assignStaffToBranch(staffId: $staffId, branchId: $branchId, role: $role) {
      ${PERSON_FIELDS}
    }
  }
`

export const REMOVE_STAFF: TypedDocumentNode<
  { removeStaffFromBranch: BrandPerson[] },
  { staffId: string }
> = gql`
  mutation RemoveStaffFromBranch($staffId: ID!) {
    removeStaffFromBranch(staffId: $staffId) { ${PERSON_FIELDS} }
  }
`

/** True when the server wants the PIN used at the other branch. */
export function needsPin(error: unknown) {
  const errors = (
    error as { errors?: { extensions?: { code?: string } }[] } | null
  )?.errors
  return Boolean(
    errors?.some(({ extensions }) => extensions?.code === "PIN_REQUIRED")
  )
}

export function branchPlace(branch: Pick<MyBranch, "address" | "city">) {
  return [branch.address, branch.city].filter(Boolean).join(", ")
}
