#!/usr/bin/env node
// ProofOfCite AI-Inflow CLI — 4-Layer AI Funnel Report Generator (zero dependencies, MIT).
// Usage:
//   ai-inflow-report events.ndjson
//   ai-inflow-report events.ndjson --json
//   cat events.ndjson | ai-inflow-report

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function parseNdjson(raw) {
  const events = [];
  for (const line of String(raw || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === "object") events.push(obj);
    } catch {
      // skip malformed log lines
    }
  }
  return events;
}

export function summarizeEvents(events) {
  const l1IndexByBot = Object.create(null);
  const l1TrainingByBot = Object.create(null);
  const l2LiveByBot = Object.create(null);
  const l3BySource = Object.create(null);
  const l4BySource = Object.create(null);
  const l2Paths = Object.create(null);
  const l3HumanPaths = Object.create(null);
  const wafAlertsMap = Object.create(null);

  let l1IndexTotal = 0;
  let l1TrainingTotal = 0;
  let l2LiveTotal = 0;
  let l3HumanTotal = 0;
  let l3BotFilteredTotal = 0;
  let l4ConversionTotal = 0;

  for (const ev of events || []) {
    const layer = String(ev.layer || "");
    const p = String(ev.path || "/");
    const bot = ev.bot ? String(ev.bot) : null;
    const src = ev.ai_source ? String(ev.ai_source) : null;
    const waf = ev.waf_blocked === true || ev.status === 403;

    if (waf && (layer === "L1_INDEX" || layer === "L1_TRAINING" || layer === "L2_LIVE_READ")) {
      const key = `${bot || "unknown"}|${p}|${ev.status ?? "waf"}`;
      if (!wafAlertsMap[key]) {
        wafAlertsMap[key] = {
          bot: bot || "unknown",
          layer,
          path: p,
          status: ev.status ?? 403,
          count: 0,
        };
      }
      wafAlertsMap[key].count += 1;
    }

    if (layer === "L1_INDEX") {
      l1IndexTotal += 1;
      if (bot) l1IndexByBot[bot] = (l1IndexByBot[bot] || 0) + 1;
    } else if (layer === "L1_TRAINING") {
      l1TrainingTotal += 1;
      if (bot) l1TrainingByBot[bot] = (l1TrainingByBot[bot] || 0) + 1;
    } else if (layer === "L2_LIVE_READ") {
      l2LiveTotal += 1;
      if (bot) l2LiveByBot[bot] = (l2LiveByBot[bot] || 0) + 1;
      l2Paths[p] = (l2Paths[p] || 0) + 1;
    } else if (layer === "L3_REFERRAL_EDGE") {
      const sk = src || "unknown";
      if (!l3BySource[sk]) l3BySource[sk] = { human: 0, bot_filtered: 0 };
      if (ev.suspected_bot) {
        l3BotFilteredTotal += 1;
        l3BySource[sk].bot_filtered += 1;
      } else {
        l3HumanTotal += 1;
        l3BySource[sk].human += 1;
        l3HumanPaths[p] = (l3HumanPaths[p] || 0) + 1;
      }
    } else if (layer === "L4_CONVERSION") {
      l4ConversionTotal += 1;
      const sk = src || "unknown";
      l4BySource[sk] = (l4BySource[sk] || 0) + 1;
    }
  }

  // 0-Click Candidate Paths: high L2 live reads with 0 human L3 clicks
  const zeroClickCandidates = Object.entries(l2Paths)
    .filter(([p]) => !l3HumanPaths[p])
    .map(([p, liveReads]) => ({ path: p, live_reads: liveReads, human_clicks: 0 }))
    .sort((a, b) => b.live_reads - a.live_reads || a.path.localeCompare(b.path));

  const wafAlerts = Object.values(wafAlertsMap).sort(
    (a, b) => b.count - a.count || a.bot.localeCompare(b.bot)
  );

  return {
    total_events: (events || []).length,
    funnel: {
      l1_index: l1IndexTotal,
      l1_training: l1TrainingTotal,
      l2_live_read: l2LiveTotal,
      l3_human_clicks: l3HumanTotal,
      l3_bot_filtered: l3BotFilteredTotal,
      l4_conversions: l4ConversionTotal,
      click_to_conversion_rate:
        l3HumanTotal > 0 ? Number((l4ConversionTotal / l3HumanTotal).toFixed(4)) : null,
    },
    l1_index_by_bot: l1IndexByBot,
    l1_training_by_bot: l1TrainingByBot,
    l2_live_by_bot: l2LiveByBot,
    l3_by_source: l3BySource,
    l4_by_source: l4BySource,
    zero_click_candidates: zeroClickCandidates,
    waf_alerts: wafAlerts,
  };
}

export function formatReport(summary) {
  const f = summary.funnel;
  const lines = [
    "================================================================",
    " ProofOfCite AI-Inflow · 4-Layer AI Traffic & ROI Funnel Report",
    "================================================================",
    `Total events parsed : ${summary.total_events}`,
    "",
    "--- 4-LAYER FUNNEL ---",
    `  L1 Index Crawls         : ${f.l1_index}  (Training: ${f.l1_training})`,
    `  L2 Live User Reads      : ${f.l2_live_read}`,
    `  L3 Human AI Clicks      : ${f.l3_human_clicks}  (Bot-filtered: ${f.l3_bot_filtered})`,
    `  L4 First-Touch Leads    : ${f.l4_conversions}` +
      (f.click_to_conversion_rate !== null
        ? `  (${(f.click_to_conversion_rate * 100).toFixed(1)}% of human AI clicks)`
        : ""),
  ];

  const renderMap = (title, obj) => {
    const entries = Object.entries(obj).sort((a, b) => b[1] - a[1]);
    if (!entries.length) return;
    lines.push("", `--- ${title} ---`);
    for (const [k, v] of entries) lines.push(`  ${k.padEnd(24)} ${v}`);
  };

  renderMap("L1 INDEX BOTS", summary.l1_index_by_bot);
  renderMap("L2 LIVE FETCHERS", summary.l2_live_by_bot);

  const l3Entries = Object.entries(summary.l3_by_source).sort(
    (a, b) => b[1].human - a[1].human
  );
  if (l3Entries.length) {
    lines.push("", "--- L3 REFERRAL SOURCES (HUMAN vs BOT-FILTERED) ---");
    for (const [k, v] of l3Entries) {
      lines.push(`  ${k.padEnd(18)} human=${v.human}  bot_filtered=${v.bot_filtered}`);
    }
  }

  renderMap("L4 FIRST-TOUCH CONVERSIONS", summary.l4_by_source);

  if (summary.zero_click_candidates.length) {
    lines.push("", "--- 0-CLICK CANDIDATE PATHS (L2 LIVE READS > 0, L3 HUMAN CLICKS = 0) ---");
    for (const row of summary.zero_click_candidates.slice(0, 15)) {
      lines.push(`  ${row.path.padEnd(36)} live_reads=${row.live_reads}  human_clicks=0`);
    }
  }

  if (summary.waf_alerts.length) {
    lines.push("", "--- SILENT WAF 403 / CHALLENGE ALERTS ---");
    for (const a of summary.waf_alerts.slice(0, 15)) {
      lines.push(`  [ALERT] ${a.bot} (${a.layer}) -> HTTP ${a.status} on ${a.path} (${a.count}x)`);
    }
  }

  return lines.join("\n") + "\n";
}

async function runCli() {
  const args = process.argv.slice(2);
  const asJson = args.includes("--json");
  const fileArg = args.find((a) => !a.startsWith("-"));

  let raw = "";
  if (fileArg) {
    raw = fs.readFileSync(path.resolve(fileArg), "utf8");
  } else if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    raw = Buffer.concat(chunks).toString("utf8");
  } else {
    console.error("Usage: ai-inflow-report <events.ndjson> [--json]");
    process.exit(1);
  }

  const summary = summarizeEvents(parseNdjson(raw));
  if (asJson) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    process.stdout.write(formatReport(summary));
  }
}

function isExecutedDirectly() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (isExecutedDirectly()) {
  runCli();
}
