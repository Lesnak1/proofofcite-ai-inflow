# ProofOfCite AI-Inflow

> **Zero-dependency, MIT-licensed 4-layer AI search traffic, silent WAF 403, and cookie-free First-Touch ROI attribution toolkit.**

Most web analytics tools (GA4, Plausible, PostHog) execute browser JavaScript and therefore miss **Layer 1 search indexing crawlers** (`OAI-SearchBot`, `PerplexityBot`, `Bingbot`), miss **Layer 2 live on-demand answer fetchers** (`ChatGPT-User`, `Perplexity-User`, `Claude-User`), mix headless scrapers into "Direct" traffic, and lose attribution when a buyer discovers you in ChatGPT today and converts via direct visit two days later.

`proofofcite-ai-inflow` solves all four layers with **zero npm dependencies**, **zero PII stored**, and **strict-CSP compliance**.

---

## The 4-Layer AI Inflow Funnel

| Layer | Event Type | What It Proves |
| :--- | :--- | :--- |
| **L1 — Index** | `L1_INDEX` / `L1_TRAINING` | `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `Google-CloudVertexBot`, `Googlebot`, `Bingbot` (`bingbot/2.0`), `Applebot`, `DeepSeekBot`, `DuckAssistBot`, `YouBot` + training crawlers discovered your URLs. |
| **L2 — Live Read** | `L2_LIVE_READ` | `ChatGPT-User`, `Perplexity-User`, `Claude-User`, `MistralAI-User`, `Meta-ExternalFetcher` fetched your page in real time during a live user query. |
| **L3 — Human Click** | `L3_REFERRAL_EDGE` | Real human referral clicks from 20 AI engines (`chatgpt.com`, `perplexity.ai`, `claude.ai`, `gemini.google.com`, `copilot.microsoft.com`, `grok.com`, etc.) with multi-signal `suspected_bot` filtering that protects Safari `<16.4` and iOS/Slack/Telegram WebViews from false positives. |
| **L4 — First-Touch Lead** | `L4_CONVERSION` | Cookie-free, 30-day TTL write-once First-Touch (`poc_ai_inflow_ft`) + Last-Touch (`poc_ai_inflow_lt`) hidden form attribution via `<1.5 KB` `client/ai-inflow.js`. |

---

## Two-Tier Edge Honesty (Read Before Deploying)

Not every Edge runtime observes origin HTTP responses:

| Adapter | File | `status`, `ttfb_ms`, `waf_blocked` | Notes |
| :--- | :--- | :--- | :--- |
| **Cloudflare Worker** | `adapters/cloudflare-worker.js` | **Real origin values** (`200`, `403`, `waf_blocked: true`) | Wraps `fetch()` lifecycle and logs via `ctx.waitUntil()` (0ms latency). |
| **Express / Connect** | `adapters/express-middleware.js` | **Real origin values** via `res.on("finish")` | Measures exact `res.statusCode`, TTFB, and WAF status. |
| **Vercel Edge Middleware** | `adapters/vercel-middleware.js` | **`null` (honest pre-route)** | Runs *before* origin routing; never fabricates HTTP 200. Pair with Cloudflare Worker or Vercel Log Drains for origin 403 detection. |
| **Next.js Edge Middleware** | `adapters/nextjs-middleware.ts` | **`null` (honest pre-route)** | Zero-dependency TypeScript middleware; pair with Cloudflare Worker or Log Drains for status codes. |

---

## Quick Start

### 1. Cloudflare Worker (Full Lifecycle + Silent WAF 403 Alerts)

```js
import { createCloudflareHandler } from "proofofcite-ai-inflow/cloudflare";

export default createCloudflareHandler({
  onEvent(event) {
    console.log(JSON.stringify(event));
  },
});
```

### 2. Express Middleware

```js
import express from "express";
import { aiInflowMiddleware } from "proofofcite-ai-inflow/express";

const app = express();
app.use(aiInflowMiddleware({ onEvent: (ev) => console.log(JSON.stringify(ev)) }));
```

### 3. Strict-CSP Client First-Touch Attribution (`< 1.5 KB`, 0 Network Calls Default)

Host `client/ai-inflow.js` on your own origin (`script-src 'self'` compatible):

```html
<script src="/ai-inflow.js" defer></script>

<form data-ai-inflow-form>
  <!-- Automatically receives ai_inflow_first_source, ai_inflow_first_path, ai_inflow_last_source -->
</form>
```

* Respects `navigator.globalPrivacyControl`, `doNotTrack === "1"`, and skips `navigator.webdriver`.
* Strips all query parameters (`location.pathname` only — zero PII).
* Makes **zero network requests by default** (`connect-src 'self'` safe). Add `data-endpoint="/api/ai-inflow"` only if you explicitly want `navigator.sendBeacon()` L4 conversion pings.

### 4. Generate 4-Layer Funnel Reports from NDJSON Logs

```bash
node cli/report.mjs events.ndjson
node cli/report.mjs events.ndjson --json
```

Outputs:
* **L1 Index -> L2 Live Read -> L3 Human vs. Bot-Filtered Click -> L4 Conversions**
* **0-Click Candidate Paths** (URLs read live by `ChatGPT-User` / `Perplexity-User` with 0 human clicks)
* **Silent WAF 403 Alerts**

---

## Privacy & Zero-PII Guarantee

* Never logs IP addresses, cookies, email addresses, or raw URL query parameters.
* Only strips `utm_source` / `ref` and `Referer` hostname into canonical AI engine IDs (`chatgpt`, `perplexity`, `claude`, etc.).

## Related Free Diagnostics (ProofOfCite)

* [Free `llms.txt` Validator & Checker](https://proofofcite.com/tools/llms-txt-validator) — Live HTTP 200, `text/plain` MIME, soft-200 SPA trap, Markdown spec, raw draft paste, and URL/RPC DNS checks.
* [Free AI Crawler & Cloudflare WAF 403 Checker](https://proofofcite.com/tools/ai-crawler-checker) — Test `OAI-SearchBot`, `PerplexityBot`, `GPTBot`, `Claude-SearchBot`, `ClaudeBot`, and `Googlebot` against live edge blocks and `robots.txt`.
* [2026 AI Crawler User-Agent Reference (22 Bots)](https://proofofcite.com/research/ai-crawler-user-agents-2026) — Verified search vs. training crawler list with Cloudflare WAF Skip rule expressions.
* [Passing Google Lighthouse Agentic Browsing 4/4 & `/.well-known/ard.json`](https://proofofcite.com/guides/lighthouse-agentic-browsing-ard-json) — Production fix for `ArdManifest` `entries` root schema errors, CORS headers, and WebMCP.

## License

MIT &copy; 2026 [ProofOfCite](https://proofofcite.com)
