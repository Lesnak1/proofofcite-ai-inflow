// ProofOfCite AI-Inflow — Express / Connect Full-Lifecycle Middleware (MIT)
// Hooks res.on("finish") to capture REAL status, REAL ttfb_ms, and REAL waf_blocked: true.

import { classifyRequest } from "../src/classifier.js";

/**
 * Express / Connect middleware observing L1/L2 AI crawlers and L3 AI referrals.
 *
 * @param {object} [options]
 * @param {(event: object) => void|Promise<void>} [options.onEvent] Sink callback (defaults to JSON stdout line).
 */
export function aiInflowMiddleware(options = {}) {
  const sink =
    typeof options.onEvent === "function"
      ? options.onEvent
      : (ev) => console.log(JSON.stringify(ev));

  return function proofOfCiteAiInflow(req, res, next) {
    const startNs = process.hrtime.bigint();
    let recorded = false;

    const finalize = () => {
      if (recorded) return;
      recorded = true;
      const ttfbMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      const responseHeaders =
        typeof res.getHeaders === "function"
          ? res.getHeaders()
          : res._headers || {};

      const event = classifyRequest({
        url: req.originalUrl || req.url || "/",
        method: req.method || "GET",
        headers: req.headers || {},
        status: typeof res.statusCode === "number" ? res.statusCode : null,
        ttfbMs,
        responseHeaders,
        adapter: "express-middleware",
      });

      if (event) {
        try {
          const maybePromise = sink(event);
          if (maybePromise && typeof maybePromise.catch === "function") {
            maybePromise.catch(() => {});
          }
        } catch {
          // Never throw from telemetry sink inside response finish listener.
        }
      }
    };

    if (typeof res.on === "function") {
      res.on("finish", finalize);
    }

    if (typeof next === "function") {
      next();
    }
  };
}

export default aiInflowMiddleware;
