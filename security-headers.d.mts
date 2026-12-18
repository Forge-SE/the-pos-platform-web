export declare const SECURITY_HEADERS: Readonly<Record<string, string>>
export declare function securityHeadersMiddleware(): (
  request: Request,
  next: () => Response | Promise<Response>
) => Promise<Response>
