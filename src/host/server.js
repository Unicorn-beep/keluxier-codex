#!/usr/bin/env node
"use strict";

const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const PORT = 17361;
const HOME = os.homedir();
const CODEX_HOME = process.env.CODEX_HOME || path.join(HOME, ".codex");
const CONFIG_PATH = path.join(CODEX_HOME, "config.toml");
const SETTINGS_PATH = path.join(CODEX_HOME, ".closure-codex.json");
const SESSION_ROOT = path.join(CODEX_HOME, "sessions");
const parentPid = Number(process.argv[2]) || null;

const DEFAULT_SETTINGS = {
  visible: true,
  mirror: "auto",
  size: 184,
  snapStrength: 100,
  bubble: true,
  bubbleScale: 100,
  opacity: 1,
  sound: true,
  volume: 0.65,
  voice: true,
  voiceLang: "ja",
  voiceVolume: 0.7,
  lowThreshold: 10,
  idleChatterMinutes: 5,
  idleChatterChance: 0.35,
  plate: false,
  platePosition: "below",
  reasoning: true,
  reasoningFontSize: 12,
  theme: true,
};

const PRICES = {
  "deepseek-v4-pro": { hit: [0.15, 0.3], miss: [4.5, 9], out: [13.5, 27] },
  "deepseek-flash": { hit: [0.02, 0.04], miss: [1, 2], out: [4, 8] },
  "deepseek-v4-flash": { hit: [0.02, 0.04], miss: [1, 2], out: [4, 8] },
  "deepseek-v4-flash-vision-exp": { hit: [0.02, 0.04], miss: [1, 2], out: [4, 8] },
};
const DEFAULT_PRICE = PRICES["deepseek-flash"];
const HOLIDAYS = new Set();
for (const [from, to] of [
  ["2026-01-01", "2026-01-03"],
  ["2026-02-15", "2026-02-22"],
  ["2026-04-04", "2026-04-06"],
  ["2026-05-01", "2026-05-05"],
  ["2026-06-19", "2026-06-21"],
  ["2026-09-25", "2026-09-27"],
  ["2026-10-01", "2026-10-07"],
  ["2027-01-01", "2027-01-03"],
  ["2027-02-05", "2027-02-11"],
  ["2027-04-03", "2027-04-05"],
  ["2027-05-01", "2027-05-05"],
  ["2027-06-09", "2027-06-11"],
  ["2027-09-15", "2027-09-17"],
  ["2027-10-01", "2027-10-07"],
]) {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = start; t <= end; t += 86400000) {
    HOLIDAYS.add(new Date(t).toISOString().slice(0, 10));
  }
}

let settings = loadJson(SETTINGS_PATH, {});
settings = { ...DEFAULT_SETTINGS, ...(settings.settings || settings) };
let balance = null;
let lastBalancePoll = 0;
let lastSessionScan = 0;
let sessionState = {
  cost: 0,
  tokens: 0,
  inputTokens: 0,
  cachedInputTokens: 0,
  outputTokens: 0,
  reasoningTokens: 0,
  lastTurnCost: 0,
  model: readDefaultModel(),
  threadId: null,
  updatedAt: 0,
};

let previousCpu = cpuSnapshot();
let hardware = sampleHardware();

function loadJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function saveSettings() {
  fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
  fs.writeFileSync(
    SETTINGS_PATH,
    JSON.stringify({ version: 1, settings, updatedAt: Date.now() }, null, 2),
  );
}

function readConfig() {
  try {
    return fs.readFileSync(CONFIG_PATH, "utf8");
  } catch {
    return "";
  }
}

function readDefaultModel() {
  const text = readConfig();
  const match = text.match(/^model\s*=\s*"([^"]+)"/m);
  return match ? match[1] : "deepseek-flash";
}

function deepSeekKey() {
  const text = readConfig();
  const section = text.match(
    /\[model_providers\.deepseek\]([\s\S]*?)(?=\n\[[^\]]+\]|$)/,
  );
  const source = section ? section[1] : text;
  const match = source.match(
    /^(?:experimental_bearer_token|api_key)\s*=\s*"([^"]+)"/m,
  );
  return match ? match[1] : null;
}

function bjDate(ts = Date.now()) {
  return new Date(ts + 8 * 3600 * 1000);
}

function bjDay(ts = Date.now()) {
  return bjDate(ts).toISOString().slice(0, 10);
}

function periodAt(ts = Date.now()) {
  const date = bjDate(ts);
  const day = date.toISOString().slice(0, 10);
  const dow = date.getUTCDay();
  if (dow === 0 || dow === 6 || HOLIDAYS.has(day)) return "valley";
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60;
  return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18)
    ? "peak"
    : "valley";
}

function nextPeriodChangeAt(ts = Date.now()) {
  const current = periodAt(ts);
  const dayStart =
    Math.floor((ts + 8 * 3600 * 1000) / 86400000) * 86400000 -
    8 * 3600 * 1000;
  for (let offset = 0; offset <= 12; offset += 1) {
    for (const hour of [0, 9, 12, 14, 18]) {
      const candidate = dayStart + offset * 86400000 + hour * 3600000;
      if (candidate > ts + 1000 && periodAt(candidate) !== current) {
        return candidate;
      }
    }
  }
  return null;
}

function priceFor(model) {
  const name = String(model || "").toLowerCase();
  for (const key of Object.keys(PRICES).sort((a, b) => b.length - a.length)) {
    if (name.includes(key)) return PRICES[key];
  }
  return DEFAULT_PRICE;
}

function usageCost(usage, model, ts) {
  const price = priceFor(model);
  const cached = Number(usage.cached_input_tokens) || 0;
  const input = Math.max(0, (Number(usage.input_tokens) || 0) - cached);
  const output = Number(usage.output_tokens) || 0;
  const tier = periodAt(ts) === "peak" ? 1 : 0;
  return (
    (cached / 1e6) * price.hit[tier] +
    (input / 1e6) * price.miss[tier] +
    (output / 1e6) * price.out[tier]
  );
}

function scanSessions() {
  if (Date.now() - lastSessionScan < 1500) return;
  lastSessionScan = Date.now();
  const day = bjDay();
  const [year, month, date] = day.split("-");
  const directory = path.join(SESSION_ROOT, year, month, date);
  let files = [];
  try {
    files = fs
      .readdirSync(directory)
      .filter((name) => name.endsWith(".jsonl"))
      .map((name) => path.join(directory, name))
      .sort();
  } catch {
    return;
  }

  let cost = 0;
  let tokens = 0;
  let inputTokens = 0;
  let cachedInputTokens = 0;
  let outputTokens = 0;
  let reasoningTokens = 0;
  let lastTurnCost = 0;
  const turnTotals = new Map();
  let threadId = null;
  let updatedAt = 0;
  let model = readDefaultModel();

  for (const file of files) {
    let text = "";
    try {
      text = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    if (/^model\s*=/.test(text)) model = readDefaultModel();
    for (const line of text.split("\n")) {
      if (!line.includes('"token_usage_record"')) continue;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        continue;
      }
      const payload = row.payload || {};
      const usage = payload.usage || {};
      if (!usage || (!usage.input_tokens && !usage.output_tokens)) continue;
      const ts = Date.parse(row.timestamp) || Date.now();
      const c = usageCost(usage, model, ts);
      cost += c;
      const turnId = payload.turn_id || "unknown";
      const previous = turnTotals.get(turnId) || { cost: 0, updatedAt: 0 };
      turnTotals.set(turnId, {
        cost: previous.cost + c,
        updatedAt: Math.max(previous.updatedAt, ts),
      });
      updatedAt = Math.max(updatedAt, ts);
      threadId = payload.thread_id || payload.session_id || threadId;
      inputTokens += Number(usage.input_tokens) || 0;
      cachedInputTokens += Number(usage.cached_input_tokens) || 0;
      outputTokens += Number(usage.output_tokens) || 0;
      reasoningTokens += Number(usage.reasoning_output_tokens) || 0;
      tokens += Number(usage.total_tokens) || 0;
    }
  }

  let latestTurn = null;
  for (const [turnId, turn] of turnTotals) {
    if (!latestTurn || turn.updatedAt > latestTurn.updatedAt) {
      latestTurn = { turnId, ...turn };
    }
  }
  lastTurnCost = latestTurn?.cost || 0;

  sessionState = {
    cost,
    tokens,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningTokens,
    lastTurnCost,
    model,
    threadId,
    updatedAt,
  };
}

function pollBalance() {
  if (Date.now() - lastBalancePoll < 60000) return;
  lastBalancePoll = Date.now();
  const key = deepSeekKey();
  if (!key) {
    balance = {
      ok: false,
      stale: true,
      reason: "DeepSeek API key not found",
      fetchedAt: Date.now(),
    };
    return;
  }
  const request = https.request(
    {
      hostname: "api.deepseek.com",
      path: "/user/balance",
      method: "GET",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      timeout: 8000,
    },
    (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        try {
          const value = JSON.parse(body);
          const wallets = Array.isArray(value.balance_infos)
            ? value.balance_infos
            : [];
          const wallet =
            wallets.find((item) => item.currency === "CNY") || wallets[0];
          if (!wallet) throw new Error("No balance wallet returned");
          const total = Number(wallet.total_balance ?? wallet.balance);
          balance = {
            ok: Number.isFinite(total),
            stale: false,
            total,
            currency: wallet.currency || "CNY",
            low: Number.isFinite(total) ? total < settings.lowThreshold : false,
            available: value.is_available !== false,
            fetchedAt: Date.now(),
          };
        } catch (error) {
          balance = {
            ...(balance || {}),
            ok: false,
            stale: true,
            reason: String(error.message || error),
            fetchedAt: Date.now(),
          };
        }
      });
    },
  );
  request.on("timeout", () => request.destroy(new Error("Balance request timed out")));
  request.on("error", (error) => {
    balance = {
      ...(balance || {}),
      ok: false,
      stale: true,
      reason: String(error.message || error),
      fetchedAt: Date.now(),
    };
  });
  request.end();
}

function cpuSnapshot() {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    const times = cpu.times;
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { idle, total };
}

function sampleHardware() {
  const now = cpuSnapshot();
  const idleDelta = now.idle - previousCpu.idle;
  const totalDelta = now.total - previousCpu.total;
  previousCpu = now;
  const cpu = totalDelta > 0 ? Math.max(0, 100 - (idleDelta / totalDelta) * 100) : 0;
  const totalMem = os.totalmem();
  const usedMem = totalMem - os.freemem();
  return {
    cpu: Math.round(cpu * 10) / 10,
    memory: Math.round((usedMem / totalMem) * 1000) / 10,
    memoryUsedGiB: Math.round((usedMem / 1024 ** 3) * 100) / 100,
    memoryTotalGiB: Math.round((totalMem / 1024 ** 3) * 100) / 100,
    updatedAt: Date.now(),
  };
}

function statePayload() {
  scanSessions();
  pollBalance();
  return {
    period: periodAt(),
    periodNextChangeAt: nextPeriodChangeAt(),
    holidaysOutdated: ![...HOLIDAYS].some((day) =>
      day.startsWith(String(bjDate().getUTCFullYear())),
    ),
    balance,
    spend: {
      today: sessionState.cost,
      tokensToday: sessionState.tokens,
      lastTurn: sessionState.lastTurnCost,
      inputTokens: sessionState.inputTokens,
      cachedInputTokens: sessionState.cachedInputTokens,
      outputTokens: sessionState.outputTokens,
      reasoningTokens: sessionState.reasoningTokens,
      model: sessionState.model,
      updatedAt: sessionState.updatedAt,
    },
    hardware,
    settings,
    version: 1,
  };
}

function respond(res, status, value, type = "application/json; charset=utf-8") {
  const body =
    typeof value === "string" || Buffer.isBuffer(value)
      ? value
      : JSON.stringify(value);
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") return respond(res, 204, "");
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  if (req.method === "GET" && url.pathname === "/health") {
    return respond(res, 200, { ok: true, pid: process.pid, parentPid });
  }
  if (req.method === "GET" && url.pathname === "/state") {
    return respond(res, 200, statePayload());
  }
  if (req.method === "GET" && url.pathname === "/settings") {
    return respond(res, 200, settings);
  }
  if (req.method === "PUT" && url.pathname === "/settings") {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 32768) req.destroy();
    });
    req.on("end", () => {
      try {
        const incoming = JSON.parse(body);
        settings = { ...settings, ...(incoming && incoming.settings || incoming) };
        saveSettings();
        return respond(res, 200, settings);
      } catch {
        return respond(res, 400, { error: "invalid settings" });
      }
    });
    return;
  }
  respond(res, 404, { error: "not found" });
});

let listenAttempts = 0;
let intervalsStarted = false;
function startListening() {
  listenAttempts += 1;
  server.listen(PORT, "127.0.0.1");
}
server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && listenAttempts < 20) {
    setTimeout(startListening, 1000);
    return;
  }
  console.error("closure host server error", error);
  process.exit(1);
});
server.on("listening", () => {
  if (intervalsStarted) return;
  intervalsStarted = true;
  scanSessions();
  pollBalance();
  setInterval(() => {
    hardware = sampleHardware();
  }, 1000).unref();
  setInterval(pollBalance, 60000).unref();
  if (parentPid) {
    setInterval(() => {
      try {
        process.kill(parentPid, 0);
      } catch {
        process.exit(0);
      }
    }, 5000).unref();
  }
});
startListening();
