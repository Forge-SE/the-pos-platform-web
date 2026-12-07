import { useRef, useState } from "react"
import { gql } from "@apollo/client"
import { useMutation } from "@apollo/client/react"
import {
  ImageIcon,
  SpinnerGapIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { SettingRow } from "@/components/settings/settings-layout"
import { useLanguage } from "@/components/language-provider"
import { validateImageFile } from "@/features/menu/model"
import { uploadImageToCloudinary } from "@/lib/cloudinary"

const SET_GUEST_COVER = gql`
  mutation SetRestaurantGuestCover($imageUrl: String) {
    setRestaurantGuestCover(imageUrl: $imageUrl) {
      id
      guestCoverUrl
    }
  }
`

/**
 * The photo behind the restaurant's name on the QR ordering menu. A wide,
 * bright shot of the room or a signature dish works best.
 */
export function GuestCoverSetting({
  coverUrl,
  canManage,
}: {
  coverUrl: string | null
  canManage: boolean
}) {
  const { t } = useLanguage()
  const [setCover] = useMutation(SET_GUEST_COVER)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const save = async (file: File | null) => {
    setError(null)
    try {
      if (file) validateImageFile(file)
      setBusy(true)
      const imageUrl = file ? await uploadImageToCloudinary(file) : null
      await setCover({ variables: { imageUrl } })
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : t("Could not update the cover photo.")
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SettingRow
        title="QR menu cover photo"
        description="Shown behind your name when guests scan a table or counter QR code. Use a wide photo of your space or a signature dish."
      >
        <div className="flex w-full flex-col gap-3">
          <div className="relative aspect-[16/7] w-full max-w-sm overflow-hidden rounded-lg bg-muted text-muted-foreground">
            {coverUrl ? (
              <img src={coverUrl} alt="" className="size-full object-cover" />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-1 text-xs">
                <ImageIcon className="size-6" />
                {t("No cover photo yet")}
              </div>
            )}
            {busy ? (
              <div className="absolute inset-0 grid place-items-center bg-background/60">
                <SpinnerGapIcon className="size-6 animate-spin" />
              </div>
            ) : null}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={!canManage || busy}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void save(file)
              event.currentTarget.value = ""
            }}
          />
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                {t(coverUrl ? "Replace" : "Upload photo")}
              </Button>
              {coverUrl ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => void save(null)}
                >
                  <TrashIcon data-icon="inline-start" />
                  {t("Remove")}
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("Only managers and owners can change branding.")}
            </p>
          )}
        </div>
      </SettingRow>
      {error ? (
        <p className="flex items-center gap-1.5 pb-2 text-xs text-destructive">
          <WarningCircleIcon className="size-3.5" weight="fill" />
          {error}
        </p>
      ) : null}
    </>
  )
}
