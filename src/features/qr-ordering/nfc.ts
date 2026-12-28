/** Marks a link that was opened from a tag, so taps and scans can be compared. */
export const tagUrl = (url: string) =>
  `${url}${url.includes("?") ? "&" : "?"}v=tap`

/** The part of Web NFC used here. Only Chrome on Android has it. */
interface TagWriter {
  write: (
    message: { records: Array<{ recordType: "url"; data: string }> },
    options?: { signal?: AbortSignal }
  ) => Promise<void>
  makeReadOnly?: (options?: { signal?: AbortSignal }) => Promise<void>
}

const writerClass = () =>
  typeof window === "undefined"
    ? undefined
    : (window as { NDEFReader?: new () => TagWriter }).NDEFReader

export const canWriteTags = () => writerClass() !== undefined

export const canLockTags = () =>
  typeof writerClass()?.prototype.makeReadOnly === "function"

/** Waits for a tag to touch the phone, then writes the link on it. */
export async function writeTag(url: string, signal: AbortSignal) {
  const Writer = writerClass()
  if (!Writer) throw new Error("This device can't write tags.")
  await new Writer().write(
    { records: [{ recordType: "url", data: tagUrl(url) }] },
    { signal }
  )
}

/** Waits for a tag to touch the phone, then locks it. This can't be undone. */
export async function lockTag(signal: AbortSignal) {
  const Writer = writerClass()
  const writer = Writer && new Writer()
  if (!writer?.makeReadOnly) throw new Error("This device can't lock tags.")
  await writer.makeReadOnly({ signal })
}

/** Plain words for the errors Web NFC gives. */
export function tagProblem(error: unknown): string {
  const name = error instanceof Error ? error.name : ""
  if (name === "NotAllowedError")
    return "The tag didn't allow it, or this site has no NFC permission. Allow NFC for this site, and check that the tag isn't already locked."
  if (name === "NotSupportedError")
    return "This phone or tag can't do that. Turn NFC on and use an NTAG213 or NTAG215 tag."
  if (name === "NotReadableError")
    return "NFC is off or busy. Turn it on in the phone's settings, then try again."
  return "The tag didn't answer. Hold it still against the back of the phone and try again."
}
