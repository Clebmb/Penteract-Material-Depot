/**
 * FX16: the scheduled catalogue refresh, as a script CI can call.
 *
 * It does one thing — rebuild ambientCG's snapshot with the adapter's own builder — and it is **polite by construction**:
 * `providers/ambientcg/build.ts` uses `createLimiter(1)` (one request a second), honours `Retry-After`, sends
 * `PenteractMaterialDepot/0.1 (+https://penteract.example/plugins/ambientcg)` and caches every answer under
 * `.cache/http/`, so a re-run in the same day asks for almost nothing. None of that is re-implemented here; this file
 * only bundles the builder and runs it, so the refresh cannot drift from the adapter it feeds.
 *
 *   node tooling/catalogue-refresh.mjs            # rebuild, in place
 *   node tooling/catalogue-refresh.mjs --sample 3 # also resolve three ids per kind through the CDN
 *
 * It deliberately does **not** update `tooling/fixtures.lock.json`: a changed catalogue is a decision (cards, categories,
 * counts, the snapshot date every card carries), so CI runs `fixture-digests.mjs` after this and goes red, and a person
 * accepts the change with `--update` once they have read it.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const PLUGIN = path.resolve(import.meta.dirname, "..");
const BUNDLE = path.join(PLUGIN, ".cache/build/refresh.mjs");
const sampleAt = process.argv.indexOf("--sample");
const sample = sampleAt >= 0 ? process.argv[sampleAt + 1] : null;

fs.mkdirSync(path.dirname(BUNDLE), { recursive: true });
await build({
  entryPoints: [path.join(PLUGIN, "providers/ambientcg/build.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: BUNDLE,
  logLevel: "silent",
});

const args = [BUNDLE];
if (sample) args.push("--sample", sample);
const done = spawnSync(process.execPath, args, { cwd: PLUGIN, stdio: "inherit" });
if (done.status !== 0) {
  console.error("catalogue-refresh: the builder failed; the committed snapshot is unchanged.");
  process.exit(done.status ?? 1);
}

console.log(
  "catalogue-refresh: done. Poly Haven needs no snapshot (its adapter reads the live API and caches it for ten minutes).",
);
