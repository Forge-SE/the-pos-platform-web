declare const entry: {
  middleware: unknown[]
  fetch(request: Request): Promise<Response>
}
export default entry
