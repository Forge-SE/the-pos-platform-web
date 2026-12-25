import { toast } from "@/components/ui/toaster"

/** Opens the browser's print window, for a printer set up on this device. */
export function printTicket(title: string, text: string) {
  const page = window.open("", "_blank", "width=420,height=720")
  if (!page) {
    toast({ title: "Allow popups to print the ticket", status: "error" })
    return
  }
  page.opener = null
  page.document.title = title
  const style = page.document.createElement("style")
  style.textContent =
    "body{margin:8px;background:white;color:black}pre{font:bold 14px/1.5 monospace;white-space:pre-wrap;margin:0}@page{margin:4mm}"
  page.document.head.append(style)
  const body = page.document.createElement("pre")
  body.textContent = text
  page.document.body.append(body)
  page.setTimeout(() => {
    if (page.closed) return
    page.focus()
    page.print()
  }, 150)
}
