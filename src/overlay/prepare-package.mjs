#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const requestedPackageRoot =
  process.env.CLOSURE_ASAR_ROOT || process.argv[2];

if (!requestedPackageRoot) {
  throw new Error("Pass the extracted ASAR directory as the first argument or set CLOSURE_ASAR_ROOT");
}

const packageRoot = path.resolve(requestedPackageRoot);
const appRoot = path.resolve(
  process.env.CLOSURE_APP ||
    path.join(os.homedir(), "Applications", "Codex Closure.app"),
);
const overlayPath = path.join(here, "closure-overlay.js");
const hostPath = path.join(repoRoot, "src", "host", "server.js");
const runtimeRoot = path.join(repoRoot, "assets", "runtime");
const generatedPet = path.join(repoRoot, "assets", "pet");
const preloadPath = path.join(packageRoot, ".vite", "build", "preload.js");
const earlyPath = path.join(packageRoot, ".vite", "build", "early-bootstrap.js");
const indexPath = path.join(packageRoot, "webview", "index.html");
const closureAssets = path.join(packageRoot, "webview", "closure");
const appResources = path.join(appRoot, "Contents", "Resources");
const hostDestination = path.join(appResources, "closure-host");

for (const required of [preloadPath, earlyPath, indexPath, overlayPath, hostPath]) {
  if (!fs.existsSync(required)) {
    throw new Error(`Required file not found: ${required}`);
  }
}

const marker = "/* CODEX_CLOSURE_V1 */";
const overlay = fs.readFileSync(overlayPath, "utf8");

let preload = fs.readFileSync(preloadPath, "utf8");
const existingOverlay = preload.indexOf(marker);
if (existingOverlay >= 0) preload = preload.slice(0, existingOverlay);
preload += `\n${marker}\n${overlay}\n`;
fs.writeFileSync(preloadPath, preload);

const helperBootstrap = `${marker}
try {
  require("electron").app.commandLine.appendSwitch("use-mock-keychain");
} catch (error) {
  console.error("Codex Closure keychain switch failed", error);
}
try {
  const closureFs = require("node:fs");
  const closurePath = require("node:path");
  const closureSpawn = require("node:child_process").spawn;
  const closureLogPath = closurePath.join(
    process.env.CODEX_HOME || closurePath.join(process.env.HOME || "", ".codex"),
    "closure-host.log"
  );
  closureFs.mkdirSync(closurePath.dirname(closureLogPath), { recursive: true });
  const closureLog = closureFs.openSync(closureLogPath, "a");
  const closureNode = closurePath.join(
    process.resourcesPath,
    "cua_node",
    "bin",
    "node"
  );
  const closureHelper = closurePath.join(
    process.resourcesPath,
    "closure-host",
    "server.js"
  );
  const closureChild = closureSpawn(
    closureNode,
    [closureHelper, String(process.pid)],
    {
      detached: true,
      stdio: ["ignore", closureLog, closureLog],
      env: { ...process.env }
    }
  );
  closureChild.unref();
} catch (error) {
  console.error("Codex Closure helper failed to start", error);
}
`;
let early = fs.readFileSync(earlyPath, "utf8");
const bootstrapEnd = early.startsWith(marker)
  ? early.indexOf("(()=>{", marker.length)
  : -1;
early =
  bootstrapEnd >= 0
    ? helperBootstrap + early.slice(bootstrapEnd)
    : helperBootstrap + early;
fs.writeFileSync(earlyPath, early);

let index = fs.readFileSync(indexPath, "utf8");
if (!index.includes("http://127.0.0.1:17361")) {
  index = index.replace(
    "connect-src 'self' blob:",
    "connect-src 'self' http://127.0.0.1:17361 blob:",
  );
  index = index.replace("<title>ChatGPT</title>", "<title>Codex Closure</title>");
  fs.writeFileSync(indexPath, index);
}

fs.mkdirSync(closureAssets, { recursive: true });
fs.copyFileSync(
  path.join(generatedPet, "spritesheet.webp"),
  path.join(closureAssets, "spritesheet.webp"),
);

for (const folder of ["audio", "fonts", "voice"]) {
  fs.cpSync(
    path.join(runtimeRoot, folder),
    path.join(closureAssets, folder),
    { recursive: true, force: true },
  );
}

fs.mkdirSync(hostDestination, { recursive: true });
fs.copyFileSync(hostPath, path.join(hostDestination, "server.js"));
fs.writeFileSync(
  path.join(hostDestination, "README.txt"),
  "Local helper for Codex Closure. It only listens on 127.0.0.1:17361.\n",
);

const packageJsonPath = path.join(packageRoot, "package.json");
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
packageJson.productName = "Codex";
packageJson.description = "Codex";
packageJson.codexSparkleFeedUrl = "";
fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + "\n");

console.log("Prepared Codex Closure injection");
console.log(`packageRoot=${packageRoot}`);
console.log(`appRoot=${appRoot}`);
