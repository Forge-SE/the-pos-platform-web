import { gql } from "@apollo/client"
import type { TypedDocumentNode } from "@apollo/client"

import type { MenuCategory } from "@/features/menu/model"

export interface SharedItemBranch {
  branchId: string
  branchName: string
  /** False when the branch sells its own item of this name instead. */
  linked: boolean
  price: number | null
  ownPrice: boolean
  hidden: boolean
  available: boolean
}

export interface SharedItem {
  id: string
  categoryId: string
  categoryName: string
  name: string
  description: string | null
  price: number
  preparationTimeMinutes: number | null
  imageUrl: string | null
  /** Null means nobody has checked. Empty means checked, with none. */
  allergens?: string[] | null
  dietaryTags?: string[]
  active: boolean
  /** Goes up with every save, by anyone. */
  version: number
  groupIds: string[]
  branches: SharedItemBranch[]
}

export interface SharedGroup {
  id: string
  version: number
  name: string
  minSelections: number
  maxSelections: number
  options: { id: string; name: string; priceDelta: number }[]
}

export interface BranchMenuItem {
  id: string
  name: string
  price: number
  active: boolean
  shared: boolean
}

export interface SharedMenuData {
  brandMenu: { items: SharedItem[]; groups: SharedGroup[] }
  menuCategories: MenuCategory[]
}

export const SHARED_MENU: TypedDocumentNode<SharedMenuData> = gql`
  query SharedMenu {
    brandMenu {
      items {
        id
        categoryId
        categoryName
        name
        description
        price
        preparationTimeMinutes
        imageUrl
        allergens
        dietaryTags
        active
        version
        groupIds
        branches {
          branchId
          branchName
          linked
          price
          ownPrice
          hidden
          available
        }
      }
      groups {
        id
        version
        name
        minSelections
        maxSelections
        options {
          id
          name
          priceDelta
        }
      }
    }
    menuCategories {
      id
      name
      sortOrder
      color
    }
  }
`

/** The items of the branch the person is signed in to. */
export const BRANCH_ITEMS: TypedDocumentNode<{ menuItems: BranchMenuItem[] }> =
  gql`
    query BranchItemsToShare {
      menuItems {
        id
        name
        price
        active
        shared
      }
    }
  `

/** Every change to the shared menu shows the whole menu again afterwards. */
export const AFTER_CHANGE = {
  refetchQueries: [SHARED_MENU],
  awaitRefetchQueries: true,
}

export const SHARE_ITEMS: TypedDocumentNode<unknown, { itemIds: string[] }> =
  gql`
    mutation ShareMenuItems($itemIds: [ID!]!) {
      shareMenuItems(itemIds: $itemIds) {
        items {
          id
        }
      }
    }
  `

export interface SharedItemInput {
  id: string | null
  version: number | null
  categoryId: string
  name: string
  description: string | null
  price: number
  preparationTimeMinutes: number | null
  groupIds: string[]
}

export const SAVE_SHARED_ITEM: TypedDocumentNode<
  unknown,
  { input: SharedItemInput }
> = gql`
  mutation SaveBrandMenuItem($input: SaveBrandMenuItemInput!) {
    saveBrandMenuItem(input: $input) {
      items {
        id
      }
    }
  }
`

export const SET_SHARED_ITEM_ACTIVE: TypedDocumentNode<
  unknown,
  { id: string; active: boolean }
> = gql`
  mutation SetBrandMenuItemActive($id: ID!, $active: Boolean!) {
    setBrandMenuItemActive(id: $id, active: $active) {
      items {
        id
      }
    }
  }
`

export const SET_SHARED_ITEM_TAGS: TypedDocumentNode<
  unknown,
  { id: string; allergens: string[] | null; dietaryTags: string[] }
> = gql`
  mutation SetBrandMenuItemTags(
    $id: ID!
    $allergens: [String!]
    $dietaryTags: [String!]!
  ) {
    setBrandMenuItemTags(
      id: $id
      allergens: $allergens
      dietaryTags: $dietaryTags
    ) {
      items {
        id
      }
    }
  }
`

export const SET_SHARED_ITEM_IMAGE: TypedDocumentNode<
  unknown,
  { id: string; imageUrl: string }
> = gql`
  mutation SetBrandMenuItemImage($id: ID!, $imageUrl: String!) {
    setBrandMenuItemImage(id: $id, imageUrl: $imageUrl) {
      items {
        id
      }
    }
  }
`

export interface SharedGroupInput {
  id: string | null
  version: number | null
  name: string
  minSelections: number
  maxSelections: number
  options: { id: string | null; name: string; priceDelta: number }[]
}

export const SAVE_SHARED_GROUP: TypedDocumentNode<
  unknown,
  { input: SharedGroupInput }
> = gql`
  mutation SaveBrandModifierGroup($input: SaveBrandModifierGroupInput!) {
    saveBrandModifierGroup(input: $input) {
      items {
        id
      }
    }
  }
`

export const SET_BRANCH_ITEM: TypedDocumentNode<
  unknown,
  {
    input: {
      itemId: string
      branchId: string
      /** Null follows the shared price. Left out, it stays as it is. */
      price?: number | null
      hidden?: boolean
    }
  }
> = gql`
  mutation SetBranchMenuItem($input: BranchMenuItemInput!) {
    setBranchMenuItem(input: $input) {
      items {
        id
      }
    }
  }
`

export const LINK_BRANCH_ITEM: TypedDocumentNode<
  unknown,
  { itemId: string; branchId: string }
> = gql`
  mutation LinkBranchMenuItem($itemId: ID!, $branchId: ID!) {
    linkBranchMenuItem(itemId: $itemId, branchId: $branchId) {
      items {
        id
      }
    }
  }
`

export interface BranchItemSales {
  branches: { id: string; name: string }[]
  items: {
    key: string
    name: string
    shared: boolean
    quantity: number
    revenue: number
    branches: { branchId: string; quantity: number; revenue: number }[]
  }[]
}

export const BRANCH_ITEM_SALES: TypedDocumentNode<
  { brandItemSales: BranchItemSales },
  { from: string; to: string }
> = gql`
  query BrandItemSales($from: String!, $to: String!) {
    brandItemSales(from: $from, to: $to) {
      branches {
        id
        name
      }
      items {
        key
        name
        shared
        quantity
        revenue
        branches {
          branchId
          quantity
          revenue
        }
      }
    }
  }
`

/** Pesewas as the amount someone types, e.g. 4550 as "45.50". */
export function amountText(pesewas: number) {
  return (pesewas / 100).toFixed(2)
}
