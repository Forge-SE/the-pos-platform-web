// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { tagUrl } from "./nfc"
import type { OrderPoint } from "./operations"
import { TagDialog } from "./tag-dialog"

const url = "https://app.ovaal.xyz/r/mamas?t=abc"
const point = { id: "p1", label: "Table 4", url } as OrderPoint
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }))

/** A phone with NFC, whose tag answers as `write` and `makeReadOnly` say. */
function phone(write: () => Promise<void>, makeReadOnly = vi.fn(write)) {
  const writes = vi.fn((_message: unknown, _options: unknown) => write())
  class NDEFReader {
    write = writes
    makeReadOnly() {
      return makeReadOnly()
    }
  }
  vi.stubGlobal("NDEFReader", NDEFReader)
  return { writes, makeReadOnly }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("writes the table's link, marked as a tap", async () => {
  const { writes } = phone(() => Promise.resolve())
  render(<TagDialog point={point} onClose={vi.fn()} />)
  press("Write tag")
  expect(await screen.findByText(/Written\./)).toBeTruthy()
  expect(writes.mock.calls[0][0]).toEqual({
    records: [{ recordType: "url", data: `${url}&v=tap` }],
  })
})

it("locks only after a warning that it can't be undone", async () => {
  const { makeReadOnly } = phone(() => Promise.resolve())
  render(<TagDialog point={point} onClose={vi.fn()} />)
  press("Write tag")
  await screen.findByText(/Written\./)
  press("Lock tag")
  expect(screen.getByText(/can't be undone/)).toBeTruthy()
  expect(makeReadOnly).not.toHaveBeenCalled()
  press("Don't lock")
  expect(makeReadOnly).not.toHaveBeenCalled()
  press("Lock tag")
  press("Lock it for good")
  expect(await screen.findByText(/Nobody can change this tag/)).toBeTruthy()
  expect(makeReadOnly).toHaveBeenCalledOnce()
})

it("explains a failure and lets staff try again", async () => {
  phone(() =>
    Promise.reject(Object.assign(new Error("no"), { name: "NotReadableError" }))
  )
  render(<TagDialog point={point} onClose={vi.fn()} />)
  press("Write tag")
  expect((await screen.findByRole("alert")).textContent).toMatch(/NFC is off/)
  expect(screen.getByRole("button", { name: "Write tag" })).toBeTruthy()
})

it("stops waiting for a tag when it closes, so none is written by accident", () => {
  const { writes } = phone(() => new Promise(() => {}))
  const { unmount } = render(<TagDialog point={point} onClose={vi.fn()} />)
  press("Write tag")
  const { signal } = writes.mock.calls[0][1] as { signal: AbortSignal }
  expect(signal.aborted).toBe(false)
  unmount()
  expect(signal.aborted).toBe(true)
})

it("offers the link to copy where tags can't be written", () => {
  render(<TagDialog point={point} onClose={vi.fn()} />)
  expect(screen.queryByRole("button", { name: "Write tag" })).toBeNull()
  expect(screen.getByRole("button", { name: "Copy tag link" })).toBeTruthy()
  expect(screen.getByText(tagUrl(url))).toBeTruthy()
})
