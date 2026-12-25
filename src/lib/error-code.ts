/** True when the server refused a request with this code. */
export function hasErrorCode(error: unknown, code: string) {
  const errors = (
    error as { errors?: { extensions?: { code?: string } }[] } | null
  )?.errors
  return Boolean(errors?.some(({ extensions }) => extensions?.code === code))
}
