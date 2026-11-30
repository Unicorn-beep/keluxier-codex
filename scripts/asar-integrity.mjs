#!/usr/bin/env node
import crypto from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const asarFile = process.argv[2];
const toolRoot = process.env.CLOSURE_TOOL_ROOT;

if (!asarFile || !toolRoot) {
  throw new Error("Usage: CLOSURE_TOOL_ROOT=<dir> node asar-integrity.mjs <app.asar>");
}

const require = createRequire(path.join(toolRoot, "package.json"));
const asarModulePath = require.resolve("@electron/asar");
const { getRawHeader } = await import(pathToFileURL(asarModulePath).href);
const header = getRawHeader(path.resolve(asarFile));
process.stdout.write(
  crypto.createHash("sha256").update(header.headerString).digest("hex"),
);

