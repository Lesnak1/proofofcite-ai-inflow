// ProofOfCite AI-Inflow — Vercel Edge Middleware (Pre-Route Adapter, MIT)
// IMPORTANT HONESTY NOTE:
// Vercel Edge Middleware executes BEFORE origin routing/rendering, so it cannot observe
// the final origin HTTP status code, TTFB, or downstream WAF blocks. Rather than
// fabricating HTTP 200, this adapter honestly emits status: null, ttfb_ms: null,
// waf_blocked: null. Pair with Cloudflare Worker or Vercel Log Drains for full status telemetry.

import { classifyRequest } from "../src/classifier.js";

/**
 * Create a non-blocking Vercel Edge Middleware function.
 *
 * @param {object} [options]
 * @param {(event: object) => Promise<void>|void} [options.onEvent] Sink callback (defaults to JSON stdout).
 * @param {string} [options.endpoint] Optional HTTPS collector endpoint for POST JSON delivery.
 */
export function createVercelMiddleware(options = {}) {
  return function middleware(request, context = null) {
    const event = classifyRequest({
      url: request.url,
      method: request.method,
      headers: request.headers,
      status: null,
      ttfbMs: null,
      responseHeaders: null,
      adapter: "vercel-middleware",
    });

    if (event) {
      const dispatch = async () => {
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
          // Non-blocking: never fail incoming requests.
        }
      };

      if (context && typeof context.waitUntil === "function") {
        context.waitUntil(dispatch());
      } else {
        dispatch();
      }
    }

    // Returning undefined tells Vercel Routing Middleware to continue to the origin route untouched.
    return undefined;
  };
}

export default createVercelMiddleware();
