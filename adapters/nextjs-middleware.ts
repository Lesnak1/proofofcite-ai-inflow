// ProofOfCite AI-Inflow — Next.js Edge Middleware (Pre-Route TypeScript Adapter, MIT)
// Zero external dependencies: structurally typed for NextRequest / NextFetchEvent.
// HONESTY NOTE: Next.js middleware runs pre-route before origin rendering, so status,
// ttfb_ms, and waf_blocked are explicitly emitted as null (never fabricated as 200).
// Pair with Cloudflare Worker or Vercel Log Drains if you need origin HTTP 403 detection.

import { classifyRequest } from "../src/classifier.js";

export interface MinimalNextRequest {
  url: string;
  method?: string;
  headers: Headers | Record<string, string | string[] | undefined>;
}

export interface MinimalNextFetchEvent {
  waitUntil?(promise: Promise<unknown>): void;
}

export interface NextMiddlewareOptions {
  onEvent?: (event: Record<string, unknown>) => void | Promise<void>;
  endpoint?: string;
}

export function createNextMiddleware(options: NextMiddlewareOptions = {}) {
  return function middleware(
    request: MinimalNextRequest,
    fetchEvent?: MinimalNextFetchEvent
  ): Response | undefined {
    const event = classifyRequest({
      url: request.url,
      method: request.method || "GET",
      headers: request.headers,
      status: null,
      ttfbMs: null,
      responseHeaders: null,
      adapter: "nextjs-middleware",
    });

    if (event) {
      const dispatch = async (): Promise<void> => {
        try {
          if (typeof options.onEvent === "function") {
            await options.onEvent(event);
          } else if (options.endpoint) {
            await fetch(options.endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(event),
            });
          } else {
            console.log(JSON.stringify(event));
          }
        } catch {
          // Non-blocking telemetry: never disrupt Next.js routing.
        }
      };

      if (fetchEvent && typeof fetchEvent.waitUntil === "function") {
        fetchEvent.waitUntil(dispatch());
      } else {
        void dispatch();
      }
    }

    // In Next.js App/Pages router, call NextResponse.next() in your wrapper or return undefined.
    return undefined;
  };
}

export default createNextMiddleware();
