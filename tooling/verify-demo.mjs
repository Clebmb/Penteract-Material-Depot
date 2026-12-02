/**
 * FX16 — the verifier against a live relay, with real bytes.
 *
 * `tools/verify.mjs` is unit-tested with an injected fetch, which proves its branches but not that it can read a store.
 * This script does the real half: it starts the ambientCG relay shim on a loopback port, asks it for one catalogue
 * asset's 1K colour map, and writes three records from that answer — the intact one, the same image with a corrupted
 * digest, and an asset the catalogue does not have. Then it runs the verifier over them, so the words in the report come
 * from a real 200, a real digest mismatch and a real 404 rather than from a stub.
 *
 *   node tooling/verify-demo.mjs            # start a relay, write records, verify, print, clean up
 *   node tooling/verify-demo.mjs --port 8821 --keep
 *
 * Exit status is the verifier's on the intact record (0), and the run also proves the drifted set exits 1.
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { verifyRecords } from "../tools/verify.mjs";

const PLUGIN = path.resolve(import.meta.dirname, "..");
const CACHE = path.join(PLUGIN, ".cache/verify");
const argument = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : fallback;
};
const port = argument("--port", "8821");
const materialHost = "ambientcg-materials.fixture-plugins.com";
const skyHost = "ambientcg-skyboxes.fixture-plugins.com";

const assets = JSON.parse(fs.readFileSync(path.join(PLUGIN, "catalogue/material.json"), "utf8")).assets;
const asset = assets.find((entry) => entry.id === "Bricks001") ?? assets[0];

// `relay/dev.mjs` reads `.cache/relay/worker.mjs` relative to the plugin root — not relative to this script's cache dir.
// Bundling it anywhere else works on a machine that has run the browser suite before, and fails on a clean checkout.
fs.mkdirSync(path.join(PLUGIN, ".cache/relay"), { recursive: true });
fs.mkdirSync(CACHE, { recursive: true });
await build({
  entryPoints: [path.join(PLUGIN, "relay/src/index.ts")],
  bundle: true,
  platform: "neutral",
  format: "esm",
  outfile: path.join(PLUGIN, ".cache/relay/worker.mjs"),
  logLevel: "silent",
});

const relay = spawn(process.execPath, [path.join(PLUGIN, "relay/dev.mjs")], {
  cwd: PLUGIN,
  env: { ...process.env, RELAY_PORT: port, PER_MINUTE: "120", MATERIAL_HOST: materialHost, SKY_HOST: skyHost, RELAY_CACHE: path.join(CACHE, "http") },
  stdio: ["ignore", "pipe", "pipe"],
});
const stop = () => {
  if (!process.argv.includes("--keep")) relay.kill();
};
process.on("exit", stop);

const base = `http://127.0.0.1:${port}`;
const ask = (request) => fetch(`${base}${request}`, { headers: { "x-relay-host": materialHost } });
for (let attempt = 0; attempt < 80; attempt += 1) {
  try {
    if ((await ask("/v1/health")).ok) break;
  } catch {
    /* not listening yet */
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (attempt === 79) {
    stop();
    throw new Error(`the relay on ${port} never answered /v1/health`);
  }
}

const download = `/v1/assets/${asset.id}/material.jpg`;
const response = await ask(download);
if (!response.ok) {
  stop();
  throw new Error(`${download} answered ${response.status}; nothing to verify`);
}
const bytes = Buffer.from(await response.arrayBuffer());
const digest = createHash("sha256").update(bytes).digest("hex");
const record = {
  key: `plugin-morematerials.ambientcg-materials-${asset.id}`,
  pluginId: "morematerials.ambientcg",
  serviceId: "materials",
  assetId: asset.id,
  host: materialHost,
  finalUrl: `https://${materialHost}${download}`,
  title: asset.title,
  format: "jpeg",
  width: 1024,
  height: 1024,
  bytes: bytes.length,
  digest,
};
const records = [
  record,
  { ...record, assetId: `${asset.id}-corrupt`, finalUrl: record.finalUrl, digest: "0".repeat(64) },
  { ...record, assetId: "NotInTheCatalogue", finalUrl: `https://${materialHost}/v1/assets/NotInTheCatalogue/material.jpg` },
];
const file = path.join(CACHE, "records.json");
fs.writeFileSync(file, JSON.stringify(records, null, 2));

const intact = await verifyRecords([record], { origin: base });
const drifted = await verifyRecords(records, { origin: base });

console.log(`verify-demo: ${asset.id} ${bytes.length} B sha256=${digest.slice(0, 16)}… → ${path.relative(PLUGIN, file)}`);
for (const entry of drifted.results) console.log(`  ${entry.status.padEnd(15)} ${entry.assetId.padEnd(26)} ${entry.detail}`);
// The CLI itself, not just the function: its argument parsing, its report and its exit status.
let cliExit = 0;
let cliOut = "";
try {
  cliOut = execFileSync(process.execPath, [path.join(PLUGIN, "tools/verify.mjs"), "--records", file, "--origin", base], {
    encoding: "utf8",
  });
} catch (error) {
  cliExit = error.status ?? 1;
  cliOut = String(error.stdout ?? "");
}
console.log(cliOut.trim().split("\n").slice(-2).join("\n"));
console.log(
  `verify-demo: intactExit=${intact.failed ? 1 : 0} driftedExit=${drifted.failed ? 1 : 0}` +
    ` cliExit=${cliExit} intact=${intact.ok} drifted=${drifted.drift}`,
);
stop();
process.exit(intact.failed ? 1 : 0);
