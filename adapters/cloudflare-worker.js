// ProofOfCite AI-Inflow — Cloudflare Worker Full-Lifecycle Adapter (MIT)
// Wraps origin fetch() to capture REAL status, REAL ttfb_ms, and REAL waf_blocked: true
// with zero added latency via ctx.waitUntil().

import { classifyRequest } from "../src/classifier.js";

/**
 * Create a Cloudflare Worker fetch handler that observes AI bots & AI referrals.
 *
 * @param {object} [options]
 * @param {(event: object, env: any) => Promise<void>|void} [options.onEvent] Custom sink (KV, R2, Analytics Engine, webhook, console).
 * @param {(req: Request, env: any, ctx: any) => Promise<Response>} [options.upstream] Optional custom upstream fetch (defaults to global fetch(req)).
 */
export function createCloudflareHandler(options = {}) {
  const upstream = options.upstream || ((req) => fetch(req));

  return {
    async fetch(request, env = {}, ctx = null) {
      const t0 = Date.now();
      const response = await upstream(request, env, ctx);
      const ttfbMs = Date.now() - t0;

      const event = classifyRequest({
        url: request.url,
        method: request.method,
        headers: request.headers,
        status: response.status,
        ttfbMs,
        responseHeaders: response.headers,
        adapter: "cloudflare-worker",
      });

      if (event) {
        const dispatch = async () => {
          try {
            if (typeof options.onEvent === "function") {
              await options.onEvent(event, env);
            } else if (env && env.AI_INFLOW_ENDPOINT) {
              await fetch(env.AI_INFLOW_ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(event),
              });
            } else {
              console.log(JSON.stringify(event));
            }
          } catch {
            // Never disrupt user or crawler responses if telemetry sink fails.
          }
        };

        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(dispatch());
        } else {
          dispatch();
        }
      }

      return response;
    },
  };
}

export default createCloudflareHandler();
