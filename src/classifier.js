// ProofOfCite AI-Inflow — Zero-dependency, zero-PII 4-layer AI traffic classifier.
// Synced with chaincited/bots.py (20 HTTP crawler UAs) + Google-CloudVertexBot + Meta-ExternalFetcher.

export const LAYERS = Object.freeze({
  L1_INDEX: "L1_INDEX",
  L1_TRAINING: "L1_TRAINING",
  L2_LIVE_READ: "L2_LIVE_READ",
  L3_REFERRAL_EDGE: "L3_REFERRAL_EDGE",
  L4_CONVERSION: "L4_CONVERSION",
});

// Ordered by specificity: L2 live fetchers & Google-CloudVertexBot take precedence over broader tokens.
export const BOT_RULES = Object.freeze([
  // --- L2: Live User-Triggered Fetchers
  { token: "ChatGPT-User", operator: "OpenAI", layer: LAYERS.L2_LIVE_READ, re: /\bchatgpt-user\b/i },
  { token: "Perplexity-User", operator: "Perplexity", layer: LAYERS.L2_LIVE_READ, re: /\bperplexity-user\b/i },
  { token: "Claude-User", operator: "Anthropic", layer: LAYERS.L2_LIVE_READ, re: /\bclaude-user\b/i },
  { token: "MistralAI-User", operator: "Mistral AI", layer: LAYERS.L2_LIVE_READ, re: /\bmistralai-user\b/i },
  { token: "Meta-ExternalFetcher", operator: "Meta", layer: LAYERS.L2_LIVE_READ, re: /\bmeta-externalfetcher\b/i },

  // --- L1: Live Search & Classic Web Indexing Bots (Google-CloudVertexBot before Googlebot)
  { token: "Google-CloudVertexBot", operator: "Google", layer: LAYERS.L1_INDEX, re: /\bgoogle-cloudvertexbot\b/i },
  { token: "OAI-SearchBot", operator: "OpenAI", layer: LAYERS.L1_INDEX, re: /\boai-searchbot\b/i },
  { token: "Claude-SearchBot", operator: "Anthropic", layer: LAYERS.L1_INDEX, re: /\bclaude-searchbot\b/i },
  { token: "PerplexityBot", operator: "Perplexity", layer: LAYERS.L1_INDEX, re: /\bperplexitybot\b/i },
  { token: "Googlebot", operator: "Google", layer: LAYERS.L1_INDEX, re: /\bgooglebot\b/i },
  { token: "Bingbot", operator: "Microsoft", layer: LAYERS.L1_INDEX, re: /\bbingbot\b/i },
  { token: "Applebot", operator: "Apple", layer: LAYERS.L1_INDEX, re: /\bapplebot\b/i },
  { token: "DeepSeekBot", operator: "DeepSeek", layer: LAYERS.L1_INDEX, re: /\bdeepseekbot\b/i },
  { token: "DuckAssistBot", operator: "DuckDuckGo", layer: LAYERS.L1_INDEX, re: /\bduckassistbot\b/i },
  { token: "YouBot", operator: "You.com", layer: LAYERS.L1_INDEX, re: /\byoubot\b/i },

  // --- L1: Foundation Model Training & Corpus Bots
  { token: "GPTBot", operator: "OpenAI", layer: LAYERS.L1_TRAINING, re: /\bgptbot\b/i },
  { token: "ClaudeBot", operator: "Anthropic", layer: LAYERS.L1_TRAINING, re: /\bclaudebot\b/i },
  { token: "CCBot", operator: "Common Crawl", layer: LAYERS.L1_TRAINING, re: /\bccbot\b/i },
  { token: "meta-externalagent", operator: "Meta", layer: LAYERS.L1_TRAINING, re: /\bmeta-externalagent\b/i },
  { token: "Amazonbot", operator: "Amazon", layer: LAYERS.L1_TRAINING, re: /\bamazonbot\b/i },
  { token: "Bytespider", operator: "ByteDance", layer: LAYERS.L1_TRAINING, re: /\bbytespider\b/i },
  { token: "Diffbot", operator: "Diffbot", layer: LAYERS.L1_TRAINING, re: /\bdiffbot\b/i },
]);

export const AI_REFERRER_RULES = Object.freeze([
  { source: "chatgpt", hosts: ["chatgpt.com", "chat.openai.com"], utms: ["chatgpt.com", "chatgpt", "openai"] },
  { source: "perplexity", hosts: ["perplexity.ai", "labs.perplexity.ai"], utms: ["perplexity.ai", "perplexity"] },
  { source: "claude", hosts: ["claude.ai"], utms: ["claude.ai", "claude"] },
  { source: "gemini", hosts: ["gemini.google.com", "bard.google.com"], utms: ["gemini.google.com", "gemini"] },
  { source: "copilot", hosts: ["copilot.microsoft.com", "copilot.cloud.microsoft", "edgeservices.bing.com"], utms: ["copilot.microsoft.com", "copilot"] },
  { source: "grok", hosts: ["grok.com", "x.ai"], utms: ["grok.com", "grok", "x.ai"] },
  { source: "deepseek", hosts: ["chat.deepseek.com", "deepseek.com"], utms: ["deepseek.com", "deepseek"] },
  { source: "mistral", hosts: ["chat.mistral.ai", "mistral.ai"], utms: ["mistral.ai", "mistral", "lechat"] },
  { source: "you", hosts: ["you.com"], utms: ["you.com", "you"] },
  { source: "phind", hosts: ["phind.com"], utms: ["phind.com", "phind"] },
  { source: "kagi", hosts: ["kagi.com"], utms: ["kagi.com", "kagi"] },
  { source: "poe", hosts: ["poe.com"], utms: ["poe.com", "poe"] },
  { source: "meta_ai", hosts: ["meta.ai"], utms: ["meta.ai", "meta_ai"] },
  { source: "notebooklm", hosts: ["notebooklm.google.com"], utms: ["notebooklm.google.com", "notebooklm"] },
  { source: "andi", hosts: ["andisearch.com", "andi.search"], utms: ["andisearch.com", "andi"] },
  { source: "brave_ai", hosts: ["search.brave.com"], utms: ["search.brave.com", "brave_ai"] },
  { source: "duck_ai", hosts: ["duck.ai"], utms: ["duck.ai", "duck_ai"] },
  { source: "qwen", hosts: ["chat.qwen.ai", "qwen.ai"], utms: ["qwen.ai", "qwen"] },
  { source: "kimi", hosts: ["kimi.moonshot.cn", "kimi.ai"], utms: ["kimi.ai", "kimi"] },
  { source: "doubao", hosts: ["doubao.com"], utms: ["doubao.com", "doubao"] },
]);

const HARD_AUTOMATION_UA_RE =
  /(headlesschrome|playwright|puppeteer|selenium|phantomjs|webdriver|^curl\/|^wget\/|python-requests|python-httpx|aiohttp|go-http-client|axios\/|node-fetch|undici|scrapy|libwww-perl|okhttp|apache-httpclient|java\/|postmanruntime)/i;

// Safari <16.4 and iOS / Slack / Telegram / social in-app WebViews omit Sec-Fetch-* headers legitimately.
const LEGACY_OR_WEBVIEW_RE =
  /(iphone|ipad|ipod|slack|telegram|fban|fbav|instagram|line\/|micromessenger|whatsapp|linkedinapp|twitter|wv\))/i;

function getHeader(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") {
    return String(headers.get(name) || "");
  }
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? String(v[0] || "") : String(v || "");
    }
  }
  return "";
}

export function stripPathPii(rawUrlOrPath) {
  const s = String(rawUrlOrPath || "/").trim();
  if (!s) return "/";
  try {
    const u = /^https?:\/\//i.test(s) ? new URL(s) : new URL(s, "https://local.invalid");
    return (u.pathname || "/").slice(0, 240);
  } catch {
    return s.split(/[?#]/, 1)[0].slice(0, 240) || "/";
  }
}

export function classifyBot(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return null;
  for (const rule of BOT_RULES) {
    if (rule.re.test(ua)) {
      return { token: rule.token, operator: rule.operator, layer: rule.layer };
    }
  }
  return null;
}

export function classifyAiReferral(rawUrl, referer) {
  // 1) Check explicit utm_source / ref query parameters first (e.g. utm_source=chatgpt.com)
  if (rawUrl) {
    try {
      const u = /^https?:\/\//i.test(rawUrl) ? new URL(rawUrl) : new URL(rawUrl, "https://local.invalid");
      const utm = (u.searchParams.get("utm_source") || u.searchParams.get("ref") || "").trim().toLowerCase();
      if (utm) {
        for (const rule of AI_REFERRER_RULES) {
          if (rule.utms.some((t) => utm === t || utm.endsWith("." + t))) {
            return { source: rule.source, via: "utm", referrer_host: null };
          }
        }
      }
    } catch {
      // ignore malformed URL
    }
  }

  // 2) Check Referer hostname (strictly host-only, query string never retained)
  if (referer) {
    try {
      const r = new URL(String(referer));
      const host = r.hostname.toLowerCase().replace(/^www\./, "");
      for (const rule of AI_REFERRER_RULES) {
        if (rule.hosts.some((h) => host === h || host.endsWith("." + h))) {
          return { source: rule.source, via: "referer", referrer_host: host };
        }
      }
    } catch {
      // ignore malformed Referer
    }
  }
  return null;
}

export function detectSuspectedBot(headers, userAgent) {
  const ua = String(userAgent || getHeader(headers, "user-agent") || "").trim();
  if (!ua || ua.length < 10) return true;
  if (HARD_AUTOMATION_UA_RE.test(ua)) return true;

  // Never penalize Safari (<16.4 or modern) or iOS/Slack/Telegram WebViews for missing Sec-Fetch-* headers
  const isSafari = /safari\//i.test(ua) && !/(chrome|chromium|crios|edg|opr)\//i.test(ua);
  if (isSafari || LEGACY_OR_WEBVIEW_RE.test(ua)) {
    return false;
  }

  // Multi-signal check only for modern desktop Chromium claiming Chrome >= 110
  const chromeMatch = ua.match(/(?:chrome|edg)\/(\d+)/i);
  if (chromeMatch && Number(chromeMatch[1]) >= 110) {
    const acceptLang = getHeader(headers, "accept-language").trim();
    const secFetchMode = getHeader(headers, "sec-fetch-mode").trim();
    const accept = getHeader(headers, "accept").trim().toLowerCase();
    const missingSignals =
      (acceptLang ? 0 : 1) +
      (secFetchMode ? 0 : 1) +
      (accept.includes("text/html") ? 0 : 1);
    if (missingSignals >= 2) {
      return true;
    }
  }
  return false;
}

export function isWafBlocked(status, responseHeaders = null) {
  if (status === null || status === undefined) return null;
  const cfMit = getHeader(responseHeaders, "cf-mitigated").toLowerCase();
  if (cfMit === "challenge") return true;
  return status === 403 || status === 429 || status === 503;
}

export function classifyRequest({
  url = "/",
  method = "GET",
  headers = {},
  status = null,
  ttfbMs = null,
  responseHeaders = null,
  adapter = "generic",
  timestamp = new Date().toISOString(),
} = {}) {
  const ua = getHeader(headers, "user-agent");
  const referer = getHeader(headers, "referer") || getHeader(headers, "referrer");
  const path = stripPathPii(url);
  const bot = classifyBot(ua);
  const normStatus = typeof status === "number" ? status : null;
  const normTtfb = typeof ttfbMs === "number" && Number.isFinite(ttfbMs) ? Math.max(0, Math.round(ttfbMs)) : null;

  if (bot) {
    return {
      ts: timestamp,
      layer: bot.layer,
      bot: bot.token,
      operator: bot.operator,
      ai_source: null,
      suspected_bot: false,
      path,
      method: String(method || "GET").toUpperCase(),
      status: normStatus,
      ttfb_ms: normTtfb,
      waf_blocked: isWafBlocked(normStatus, responseHeaders),
      adapter,
    };
  }

  const ref = classifyAiReferral(url, referer);
  if (ref) {
    return {
      ts: timestamp,
      layer: LAYERS.L3_REFERRAL_EDGE,
      bot: null,
      operator: null,
      ai_source: ref.source,
      via: ref.via,
      suspected_bot: detectSuspectedBot(headers, ua),
      path,
      method: String(method || "GET").toUpperCase(),
      status: normStatus,
      ttfb_ms: normTtfb,
      waf_blocked: isWafBlocked(normStatus, responseHeaders),
      adapter,
    };
  }

  return null;
}
