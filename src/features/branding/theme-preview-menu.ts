import type { GuestMenu, GuestMenuItem } from "@/features/guest/operations"

const photo = (name: string) => `/theme-preview/${name}.webp`

/** Stands in for the restaurant's cover photo in the preview. */
export const SAMPLE_COVER = photo("restaurant")

const item = (
  id: string,
  categoryId: string,
  name: string,
  description: string,
  price: number,
  preparationTimeMinutes: number
): GuestMenuItem => ({
  id,
  categoryId,
  name,
  description,
  price,
  preparationTimeMinutes,
  available: true,
  imageUrl: photo(id),
  modifierGroups: [],
})

/** Photos are free to use under the Unsplash licence. Guests never see these. */
export const SAMPLE_MENU: GuestMenu = {
  categories: ["Mains", "Drinks", "Brunch", "Desserts"].map(
    (name, sortOrder) => ({ id: name, name, sortOrder, color: null })
  ),
  items: [
    item(
      "burger",
      "Mains",
      "House burger",
      "Slow-cooked beef, pickles",
      6500,
      15
    ),
    item(
      "jollof",
      "Mains",
      "Jollof and skewers",
      "Smoky rice, grilled chicken",
      7000,
      20
    ),
    item(
      "pizza",
      "Mains",
      "Garden pizza",
      "Tomato, mozzarella, basil",
      8000,
      18
    ),
    item(
      "drinks",
      "Drinks",
      "Mint cooler",
      "Citrus, mint, crushed ice",
      3000,
      5
    ),
    item(
      "avocado-toast",
      "Brunch",
      "Avocado toast",
      "Beetroot hummus, tomatoes",
      4500,
      10
    ),
    item(
      "salad",
      "Brunch",
      "Rainbow bowl",
      "Chickpeas, sweet potato",
      5000,
      10
    ),
    item(
      "dessert",
      "Desserts",
      "Chocolate fondant",
      "Fresh berries, cream",
      4000,
      12
    ),
  ],
}

const MIN_PHOTOS = 4

/**
 * The restaurant's own menu once enough of its dishes have photos to show the
 * theme properly, and a sample one until then.
 */
export function previewMenu(own: GuestMenu | undefined) {
  const withPhotos = (own?.items ?? []).filter(
    (entry) => entry.available && entry.imageUrl
  )
  const sample = !own || withPhotos.length < MIN_PHOTOS
  const menu = sample ? SAMPLE_MENU : { ...own, items: withPhotos }
  const categories = [...menu.categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((category) => ({
      category,
      items: menu.items.filter((entry) => entry.categoryId === category.id),
    }))
    .filter(({ items }) => items.length > 0)
  return { sample, categories }
}
