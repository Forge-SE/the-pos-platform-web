import { useState } from "react"
import { useMutation } from "@apollo/client/react"

import { useLanguage } from "@/components/language-provider"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/components/ui/toaster"
import { MenuDialog } from "@/features/menu/modals/menu-dialog"
import { mutationMessage } from "@/features/menu/model"
import { sortTables } from "./floor-model"
import { SWAP_ORDER_POINT_CODES } from "./operations"
import type { OrderPoint } from "./operations"

/** Points a printed code at another table, which gets this table's code back. */
export function MoveCodeDialog({
  point,
  tables,
  onClose,
}: {
  point: OrderPoint
  tables: OrderPoint[]
  onClose: () => void
}) {
  const { t } = useLanguage()
  const [targetId, setTargetId] = useState<string | null>(null)
  const [swap, { loading }] = useMutation(SWAP_ORDER_POINT_CODES)
  const others = sortTables(tables.filter((table) => table.id !== point.id))
  const target = others.find((table) => table.id === targetId)

  async function move() {
    if (!target) return
    try {
      await swap({ variables: { id: point.id, withId: target.id } })
      toast({
        title: `${point.label} ↔ ${target.label}`,
        description: t("The two printed codes have swapped tables."),
        status: "success",
      })
      onClose()
    } catch (error) {
      toast({
        title: mutationMessage(error, "Could not move the code."),
        status: "error",
      })
    }
  }

  return (
    <MenuDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${t("Move the printed code from")} ${point.label}`}
      description={t(
        "Use this when a printed code now sits on a different table. Nothing to reprint."
      )}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button disabled={!target || loading} onClick={() => void move()}>
            {t("Swap codes")}
          </Button>
        </div>
      }
    >
      <p className="mb-2 text-sm font-medium">{t("The code is now on")}</p>
      <Select value={targetId} onValueChange={(value) => setTargetId(value)}>
        <SelectTrigger className="w-full" aria-label={t("The code is now on")}>
          <SelectValue placeholder={t("Choose a table")}>
            {(value) =>
              others.find((table) => table.id === value)?.label ??
              t("Choose a table")
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {others.map((table) => (
            <SelectItem key={table.id} value={table.id}>
              {[table.label, table.area].filter(Boolean).join(" · ")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {target && (
        <ul className="mt-4 grid gap-1.5 rounded-md bg-muted/60 p-3 text-sm">
          <li>
            {t("Code printed for")} <strong>{point.label}</strong> →{" "}
            <strong>{target.label}</strong>
          </li>
          <li>
            {t("Code printed for")} <strong>{target.label}</strong> →{" "}
            <strong>{point.label}</strong>
          </li>
        </ul>
      )}
      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        {t("An NFC tag on a stand moves with its code, so leave it as it is.")}
      </p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {t(
          "Both tables must be free of open tabs. If the printed codes show a table name, swap those labels too."
        )}
      </p>
    </MenuDialog>
  )
}
