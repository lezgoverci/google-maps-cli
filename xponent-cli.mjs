#!/usr/bin/env node
// Command line used by Xponent (factory.app.json): one action, one JSON answer. Needs `npm run build`.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { operations } from "./dist/operations/index.js";

const names = ["query", "location", "near", "limit", "hl", "gl", "place"];
let runDir;
try {
  const { values, positionals } = parseArgs({
    options: Object.fromEntries(names.map((n) => [n, { type: "string" }])),
    allowPositionals: true,
  });
  const action = positionals[0];
  if (!Object.hasOwn(operations, action)) throw new Error(`unknown action: ${action}`);
  const input = { ...values };
  if (input.near) input.near = JSON.parse(input.near);
  if (input.limit) input.limit = Number(input.limit);
  // Xponent keeps its own copy of the answer, so this folder is only temporary.
  runDir = await mkdtemp(join(tmpdir(), "google-maps-"));
  console.log(JSON.stringify(await operations[action](input, { runId: "cli", runDir })));
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
} finally {
  if (runDir) await rm(runDir, { recursive: true, force: true });
}
