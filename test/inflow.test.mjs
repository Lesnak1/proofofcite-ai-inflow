import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { EventEmitter } from "node:events";
import { fileURLToPath } from "node:url";

import {
  LAYERS,
  classifyBot,
  classifyAiReferral,
  classifyRequest,
  detectSuspectedBot,
  stripPathPii,
} from "../src/classifier.js";
import { createCloudflareHandler } from "../adapters/cloudflare-worker.js";
import { aiInflowMiddleware } from "../adapters/express-middleware.js";
import { createVercelMiddleware } from "../adapters/vercel-middleware.js";
import { parseNdjson, summarizeEvents, formatReport } from "../cli/report.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_SCRIPT_PATH = path.resolve(__dirname, "../client/ai-inflow.js");

test("classifies all 20 HTTP bots from chaincited/bots.py + Google-CloudVertexBot + Meta-ExternalFetcher", () => {
  const cases = [
    // L2 Live Fetchers
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot", "ChatGPT-User", LAYERS.L2_LIVE_READ],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)", "Perplexity-User", LAYERS.L2_LIVE_READ],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; Claude-User/1.0; +Claude-User@anthropic.com", "Claude-User", LAYERS.L2_LIVE_READ],
    ["Mozilla/5.0 (compatible; MistralAI-User/1.0; +https://mistral.ai/mistralai-user)", "MistralAI-User", LAYERS.L2_LIVE_READ],
    ["meta-externalfetcher/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)", "Meta-ExternalFetcher", LAYERS.L2_LIVE_READ],

    // L1 Index (including lowercase bingbot/2.0 and Google-CloudVertexBot priority over Googlebot)
    ["Mozilla/5.0 (compatible; Google-CloudVertexBot; +https://cloud.google.com/vertex-ai; Googlebot/2.1)", "Google-CloudVertexBot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot", "OAI-SearchBot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; Claude-SearchBot/1.0; +https://www.anthropic.com", "Claude-SearchBot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)", "PerplexityBot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "Googlebot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36", "Bingbot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1)", "Applebot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 (compatible; DeepSeekBot/1.0; +https://www.deepseek.com)", "DeepSeekBot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 (compatible; DuckAssistBot/1.0; +https://duckduckgo.com/duckassistbot)", "DuckAssistBot", LAYERS.L1_INDEX],
    ["Mozilla/5.0 (compatible; YouBot/1.0; +https://about.you.com/youbot/)", "YouBot", LAYERS.L1_INDEX],

    // L1 Training
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.3; +https://openai.com/gptbot", "GPTBot", LAYERS.L1_TRAINING],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ClaudeBot/1.0; +claudebot@anthropic.com", "ClaudeBot", LAYERS.L1_TRAINING],
    ["CCBot/2.0 (https://commoncrawl.org/faq/)", "CCBot", LAYERS.L1_TRAINING],
    ["meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)", "meta-externalagent", LAYERS.L1_TRAINING],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)", "Amazonbot", LAYERS.L1_TRAINING],
    ["Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider)", "Bytespider", LAYERS.L1_TRAINING],
    ["Mozilla/5.0 (compatible; Diffbot/0.1; +http://www.diffbot.com)", "Diffbot", LAYERS.L1_TRAINING],
  ];

  assert.equal(cases.length, 22);
  for (const [ua, expectedToken, expectedLayer] of cases) {
    const out = classifyBot(ua);
    assert.ok(out, `Expected match for ${expectedToken}`);
    assert.equal(out.token, expectedToken);
    assert.equal(out.layer, expectedLayer);
  }
});

test("recognizes 16+ AI referrers & UTM parameters while stripping query PII from paths", () => {
  const refs = [
    ["https://proofofcite.com/compare?utm_source=chatgpt.com&email=alice@corp.io", "", "chatgpt"],
    ["https://proofofcite.com/docs", "https://chatgpt.com/c/123?secret=1", "chatgpt"],
    ["https://proofofcite.com/guides/waf", "https://www.perplexity.ai/search/abc", "perplexity"],
    ["https://proofofcite.com/guides/waf", "https://claude.ai/chat/123", "claude"],
    ["https://proofofcite.com/guides/waf", "https://gemini.google.com/app", "gemini"],
    ["https://proofofcite.com/guides/waf", "https://copilot.microsoft.com/", "copilot"],
    ["https://proofofcite.com/guides/waf", "https://grok.com/chat", "grok"],
    ["https://proofofcite.com/guides/waf", "https://chat.deepseek.com/", "deepseek"],
    ["https://proofofcite.com/guides/waf", "https://chat.mistral.ai/", "mistral"],
    ["https://proofofcite.com/guides/waf", "https://you.com/search?q=geo", "you"],
    ["https://proofofcite.com/guides/waf", "https://www.phind.com/search", "phind"],
    ["https://proofofcite.com/guides/waf", "https://kagi.com/assistant", "kagi"],
    ["https://proofofcite.com/guides/waf", "https://poe.com/", "poe"],
    ["https://proofofcite.com/guides/waf", "https://www.meta.ai/", "meta_ai"],
    ["https://proofofcite.com/guides/waf", "https://notebooklm.google.com/", "notebooklm"],
    ["https://proofofcite.com/guides/waf", "https://search.brave.com/search", "brave_ai"],
    ["https://proofofcite.com/guides/waf", "https://duck.ai/", "duck_ai"],
    ["https://proofofcite.com/guides/waf", "https://chat.qwen.ai/", "qwen"],
    ["https://proofofcite.com/guides/waf", "https://kimi.moonshot.cn/", "kimi"],
  ];

  assert.ok(refs.length >= 16);
  for (const [url, ref, expectedSource] of refs) {
    const out = classifyAiReferral(url, ref);
    assert.ok(out, `Expected AI referral for ${url} / ${ref}`);
    assert.equal(out.source, expectedSource);
  }

  assert.equal(stripPathPii("https://proofofcite.com/compare?email=alice@corp.io&token=xyz#top"), "/compare");
  const ev = classifyRequest({
    url: "https://proofofcite.com/compare?utm_source=chatgpt.com&token=secret123",
    headers: {
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      "accept-language": "en-US,en;q=0.9",
      "sec-fetch-mode": "navigate",
      accept: "text/html,application/xhtml+xml",
    },
  });
  assert.equal(ev.path, "/compare");
  assert.equal("ip" in ev, false);
  assert.equal("cookie" in ev, false);
  assert.equal(ev.suspected_bot, false);
});

test("multi-signal suspected_bot avoids false positives on Safari <16.4 and iOS/Slack/Telegram WebViews while catching headless bots", () => {
  // Safari 16.0 omits Sec-Fetch-Mode -> must NOT be flagged as suspected_bot
  assert.equal(
    detectSuspectedBot(
      { accept: "text/html" },
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15"
    ),
    false
  );
  // iOS Safari / Slack / Telegram WebViews omit Sec-Fetch-* -> must NOT be flagged
  assert.equal(
    detectSuspectedBot(
      {},
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Slack_SSB/24.0"
    ),
    false
  );
  assert.equal(
    detectSuspectedBot(
      {},
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Telegram/10.2"
    ),
    false
  );
  // Real headless/scripted clients -> MUST be flagged
  assert.equal(
    detectSuspectedBot(
      { "accept-language": "en-US" },
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0.0.0 Safari/537.36"
    ),
    true
  );
  assert.equal(detectSuspectedBot({}, "curl/8.4.0"), true);
  // Spoofed modern desktop Chrome missing both Accept-Language and Sec-Fetch-Mode -> suspected_bot
  assert.equal(
    detectSuspectedBot(
      { accept: "*/*" },
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    true
  );
});

test("Cloudflare Worker & Express capture real status/ttfb/waf_blocked while Vercel & Next.js honestly emit null", async () => {
  // 1) Cloudflare Worker -> real status 403 + waf_blocked: true + waitUntil
  const cfEvents = [];
  const waited = [];
  const cfHandler = createCloudflareHandler({
    upstream: async () =>
      new Response("Blocked", { status: 403, headers: { "cf-mitigated": "challenge" } }),
    onEvent: (ev) => {
      cfEvents.push(ev);
    },
  });
  const cfReq = new Request("https://proofofcite.com/guides/cloudflare-ai-crawlers?secret=1", {
    headers: { "user-agent": "PerplexityBot/1.0 (+https://perplexity.ai/perplexitybot)" },
  });
  const cfRes = await cfHandler.fetch(cfReq, {}, { waitUntil: (p) => waited.push(p) });
  await Promise.all(waited);
  assert.equal(cfRes.status, 403);
  assert.equal(cfEvents.length, 1);
  assert.equal(cfEvents[0].bot, "PerplexityBot");
  assert.equal(cfEvents[0].status, 403);
  assert.equal(cfEvents[0].waf_blocked, true);
  assert.equal(typeof cfEvents[0].ttfb_ms, "number");
  assert.equal(cfEvents[0].path, "/guides/cloudflare-ai-crawlers");

  // 2) Express middleware -> real status 403 + waf_blocked: true on res finish
  const exEvents = [];
  const mw = aiInflowMiddleware({ onEvent: (ev) => exEvents.push(ev) });
  const fakeReq = {
    originalUrl: "/compare?utm_source=chatgpt.com",
    method: "GET",
    headers: { "user-agent": "ChatGPT-User/1.0 (+https://openai.com/bot)" },
  };
  const fakeRes = Object.assign(new EventEmitter(), {
    statusCode: 403,
    getHeaders: () => ({}),
  });
  let nextCalled = false;
  mw(fakeReq, fakeRes, () => {
    nextCalled = true;
    fakeRes.emit("finish");
  });
  assert.equal(nextCalled, true);
  assert.equal(exEvents.length, 1);
  assert.equal(exEvents[0].layer, LAYERS.L2_LIVE_READ);
  assert.equal(exEvents[0].status, 403);
  assert.equal(exEvents[0].waf_blocked, true);
  assert.equal(typeof exEvents[0].ttfb_ms, "number");

  // 3) Vercel pre-route middleware -> honest status: null, ttfb_ms: null, waf_blocked: null
  const vcEvents = [];
  const vcWaited = [];
  const vcMw = createVercelMiddleware({ onEvent: (ev) => vcEvents.push(ev) });
  const vcRes = vcMw(
    new Request("https://proofofcite.com/docs", {
      headers: { "user-agent": "OAI-SearchBot/1.3 (+https://openai.com/searchbot)" },
    }),
    { waitUntil: (p) => vcWaited.push(p) }
  );
  await Promise.all(vcWaited);
  assert.equal(vcRes, undefined);
  assert.equal(vcEvents.length, 1);
  assert.equal(vcEvents[0].status, null);
  assert.equal(vcEvents[0].ttfb_ms, null);
  assert.equal(vcEvents[0].waf_blocked, null);

  // 4) Next.js TypeScript adapter executes natively on Node >= 22.6 and emits honest null fields
  const nextSrc = fs.readFileSync(path.resolve(__dirname, "../adapters/nextjs-middleware.ts"), "utf8");
  assert.match(nextSrc, /status:\s*null/);
  assert.match(nextSrc, /ttfbMs:\s*null/);
  assert.match(nextSrc, /adapter:\s*"nextjs-middleware"/);
  const [nodeMajor, nodeMinor] = process.versions.node.split(".").map(Number);
  if (nodeMajor > 22 || (nodeMajor === 22 && nodeMinor >= 6)) {
    const { createNextMiddleware } = await import("../adapters/nextjs-middleware.ts");
    const nxEvents = [];
    const nxWaited = [];
    const nxMw = createNextMiddleware({ onEvent: (ev) => nxEvents.push(ev) });
    const nxRes = nxMw(
      {
        url: "https://proofofcite.com/compare?email=secret@corp.io",
        method: "GET",
        headers: new Headers({ "user-agent": "PerplexityBot/1.0 (+https://perplexity.ai/perplexitybot)" }),
      },
      { waitUntil: (p) => nxWaited.push(p) }
    );
    await Promise.all(nxWaited);
    assert.equal(nxRes, undefined);
    assert.equal(nxEvents.length, 1);
    assert.equal(nxEvents[0].bot, "PerplexityBot");
    assert.equal(nxEvents[0].path, "/compare");
    assert.equal(nxEvents[0].status, null);
    assert.equal(nxEvents[0].ttfb_ms, null);
    assert.equal(nxEvents[0].waf_blocked, null);
    assert.equal(nxEvents[0].adapter, "nextjs-middleware");
  }
});

test("client/ai-inflow.js is < 1.5 KB, uses standard Storage API, rejects non-AI lookalikes, respects GPC/DNT/webdriver, preserves write-once First-Touch, makes 0 network calls by default", () => {
  const code = fs.readFileSync(CLIENT_SCRIPT_PATH, "utf8");
  const byteSize = Buffer.byteLength(code, "utf8");
  assert.ok(byteSize < 1536, `client/ai-inflow.js must be < 1.5 KiB (1536B), got ${byteSize}B`);

  function runInSandbox({ search = "", pathname = "/", referrer = "", gpc = false, dnt = null, webdriver = false, endpoint = null, backing = {} }) {
    const beacons = [];
    const createdInputs = {};
    const submitListeners = [];
    const storageApi = {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(backing, k) ? backing[k] : null),
      setItem: (k, v) => {
        backing[k] = String(v);
      },
      removeItem: (k) => {
        delete backing[k];
      },
    };
    const fakeForm = {
      querySelector: (sel) => {
        const m = sel.match(/\[name=([^\]]+)\]/);
        return m ? createdInputs[m[1]] || null : null;
      },
      appendChild: (el) => {
        createdInputs[el.name] = el;
        return el;
      },
      addEventListener: (ev, fn) => {
        if (ev === "submit") submitListeners.push(fn);
      },
    };
    const ctx = {
      location: { search, pathname },
      localStorage: storageApi,
      navigator: {
        webdriver,
        globalPrivacyControl: gpc,
        doNotTrack: dnt,
        sendBeacon: (ep, body) => {
          beacons.push({ ep, body });
          return true;
        },
      },
      document: {
        referrer,
        readyState: "complete",
        currentScript: endpoint ? { dataset: { endpoint } } : { dataset: {} },
        querySelectorAll: (sel) => (sel === "[data-ai-inflow-form]" ? [fakeForm] : []),
        createElement: () => ({}),
        addEventListener: () => {},
      },
      Date,
      JSON,
      Object,
    };
    ctx.window = ctx;
    vm.runInNewContext(code, ctx);
    return { ctx, backing, createdInputs, submitListeners, beacons };
  }

  // 1) First touch from ChatGPT -> writes FT & LT via standard setItem/getItem, hydrates form hidden inputs, 0 network calls
  const backing = {};
  const run1 = runInSandbox({
    search: "?utm_source=chatgpt.com&secret=pii",
    pathname: "/guides/cloudflare-ai-crawlers",
    backing,
  });
  assert.ok(backing.poc_ai_inflow_ft, "Must persist via localStorage.setItem()");
  const st1 = run1.ctx.ProofOfCiteInflow.get();
  assert.equal(st1.first.s, "chatgpt");
  assert.equal(st1.first.p, "/guides/cloudflare-ai-crawlers");
  assert.equal(run1.createdInputs.ai_inflow_first_source.value, "chatgpt");
  assert.equal(run1.createdInputs.ai_inflow_first_path.value, "/guides/cloudflare-ai-crawlers");
  assert.equal(run1.beacons.length, 0);

  // 2) Later return from Perplexity -> preserves write-once FT (chatgpt) while updating LT (perplexity)
  const run2 = runInSandbox({
    pathname: "/compare",
    referrer: "https://www.perplexity.ai/search/123",
    backing,
    endpoint: "/api/inflow",
  });
  const st2 = run2.ctx.ProofOfCiteInflow.get();
  assert.equal(st2.first.s, "chatgpt");
  assert.equal(st2.last.s, "perplexity");
  assert.equal(run2.createdInputs.ai_inflow_first_source.value, "chatgpt");
  assert.equal(run2.createdInputs.ai_inflow_last_source.value, "perplexity");
  assert.equal(run2.submitListeners.length, 1);
  run2.submitListeners[0]();
  assert.equal(run2.beacons.length, 1);
  const beaconBody = JSON.parse(run2.beacons[0].body);
  assert.equal(beaconBody.layer, "L4_CONVERSION");
  assert.equal(beaconBody.ai_source, "chatgpt");
  assert.equal(beaconBody.first_path, "/guides/cloudflare-ai-crawlers");

  // 3) Lookalike non-AI hosts & generic UTMs must NOT false-trigger attribution (e.g. gemini.com crypto exchange, claude-monet.org, x.com)
  for (const [q, ref] of [
    ["", "https://gemini.com/prices/btc"],
    ["", "https://claude-monet.org/gallery"],
    ["", "https://my-openai-blog.example.com/"],
    ["", "https://meta.com/"],
    ["", "https://x.com/proofofcite"],
    ["?utm_source=x", ""],
    ["?utm_source=meta", ""],
  ]) {
    const negBacking = {};
    const rNeg = runInSandbox({ search: q, referrer: ref, backing: negBacking });
    assert.equal(Object.keys(negBacking).length, 0, `False attribution for ${q} / ${ref}`);
    assert.equal(rNeg.ctx.ProofOfCiteInflow.get().first, null);
  }

  // 4) GPC=true -> skips completely
  const gpcBacking = {};
  const runGpc = runInSandbox({ search: "?utm_source=chatgpt.com", gpc: true, backing: gpcBacking });
  assert.equal(Object.keys(gpcBacking).length, 0);
  assert.equal(runGpc.ctx.ProofOfCiteInflow, undefined);

  // 5) webdriver=true -> skips completely
  const wdBacking = {};
  runInSandbox({ search: "?utm_source=perplexity.ai", webdriver: true, backing: wdBacking });
  assert.equal(Object.keys(wdBacking).length, 0);
});

test("CLI report aggregates 4-layer funnel, 0-click candidate paths, silent WAF 403 alerts, and handles prototype-named keys safely", () => {
  const sampleNdjson = [
    JSON.stringify({ ts: "2026-11-27T10:00:00Z", layer: "L1_INDEX", bot: "OAI-SearchBot", path: "/compare", status: 200, waf_blocked: false }),
    JSON.stringify({ ts: "2026-11-27T10:01:00Z", layer: "L1_INDEX", bot: "PerplexityBot", path: "/guides/cloudflare-ai-crawlers", status: 403, waf_blocked: true }),
    JSON.stringify({ ts: "2026-11-27T10:02:00Z", layer: "L2_LIVE_READ", bot: "ChatGPT-User", path: "/guides/llms-txt-and-spa-ssr", status: 200, waf_blocked: false }),
    JSON.stringify({ ts: "2026-11-27T10:03:00Z", layer: "L2_LIVE_READ", bot: "ChatGPT-User", path: "/compare", status: 200, waf_blocked: false }),
    JSON.stringify({ ts: "2026-11-27T10:04:00Z", layer: "L3_REFERRAL_EDGE", ai_source: "chatgpt", suspected_bot: false, path: "/compare", status: 200 }),
    JSON.stringify({ ts: "2026-11-27T10:05:00Z", layer: "L3_REFERRAL_EDGE", ai_source: "chatgpt", suspected_bot: true, path: "/compare", status: 200 }),
    JSON.stringify({ ts: "2026-11-27T10:06:00Z", layer: "L4_CONVERSION", ai_source: "chatgpt", first_path: "/compare", path: "/" }),
    JSON.stringify({ ts: "2026-11-27T10:07:00Z", layer: "L3_REFERRAL_EDGE", ai_source: "constructor", suspected_bot: false, path: "/__proto__" }),
  ].join("\n");

  const events = parseNdjson(sampleNdjson);
  const summary = summarizeEvents(events);
  assert.equal(summary.funnel.l1_index, 2);
  assert.equal(summary.funnel.l2_live_read, 2);
  assert.equal(summary.funnel.l3_human_clicks, 2);
  assert.equal(summary.funnel.l3_bot_filtered, 1);
  assert.equal(summary.funnel.l4_conversions, 1);
  assert.equal(summary.l3_by_source.constructor.human, 1);
  assert.equal(summary.zero_click_candidates.length, 1);
  assert.equal(summary.zero_click_candidates[0].path, "/guides/llms-txt-and-spa-ssr");
  assert.equal(summary.waf_alerts.length, 1);
  assert.equal(summary.waf_alerts[0].bot, "PerplexityBot");

  const rendered = formatReport(summary);
  assert.match(rendered, /0-CLICK CANDIDATE PATHS/);
  assert.match(rendered, /SILENT WAF 403/);
});
