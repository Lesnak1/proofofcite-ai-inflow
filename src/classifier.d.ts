export declare const LAYERS: Readonly<{
  L1_INDEX: "L1_INDEX";
  L1_TRAINING: "L1_TRAINING";
  L2_LIVE_READ: "L2_LIVE_READ";
  L3_REFERRAL_EDGE: "L3_REFERRAL_EDGE";
  L4_CONVERSION: "L4_CONVERSION";
}>;

export type HeaderMap = Headers | Record<string, string | string[] | undefined> | null | undefined;

export interface BotMatch {
  token: string;
  operator: string;
  layer: "L1_INDEX" | "L1_TRAINING" | "L2_LIVE_READ";
}

export interface AiReferralMatch {
  source: string;
  via: "utm" | "referer";
  referrer_host: string | null;
}

export interface InflowEvent {
  ts: string;
  layer: string;
  bot: string | null;
  operator: string | null;
  ai_source: string | null;
  via?: "utm" | "referer";
  suspected_bot: boolean;
  path: string;
  method: string;
  status: number | null;
  ttfb_ms: number | null;
  waf_blocked: boolean | null;
  adapter: string;
  [key: string]: unknown;
}

export interface ClassifyRequestInput {
  url?: string;
  method?: string;
  headers?: HeaderMap;
  status?: number | null;
  ttfbMs?: number | null;
  responseHeaders?: HeaderMap;
  adapter?: string;
  timestamp?: string;
}

export declare function stripPathPii(rawUrlOrPath: string): string;
export declare function classifyBot(userAgent: string): BotMatch | null;
export declare function classifyAiReferral(rawUrl: string, referer?: string): AiReferralMatch | null;
export declare function detectSuspectedBot(headers: HeaderMap, userAgent?: string): boolean;
export declare function isWafBlocked(status: number | null | undefined, responseHeaders?: HeaderMap): boolean | null;
export declare function classifyRequest(input?: ClassifyRequestInput): InflowEvent | null;
