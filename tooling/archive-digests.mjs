/**
 * FX16: the archives the docs cite, checked rather than remembered.
 *
 * `docs/EVIDENCE.md` quotes each archive's size and sha256 in several places ("11,218 B `9864b057…`", "byte-identical to
 * FX13's"). Those are facts about a build output, and nothing was checking them: the Poly Haven archive quietly grew from
 * 12,939 B to 12,996 B when the packaged `services/materials.json` started carrying `?size={size}` and `sizes: ["1K","2K"]`,
 * and the document went on claiming the old digest.
 *
 *   node tooling/archive-digests.mjs            # check (exit 1 on drift, naming each archive)
 *   node tooling/archive-digests.mjs --update   # accept the current archives, for a deliberate change
 *
 * Packing is deterministic — two consecutive packs produce byte-identical files, and the zip entries carry a fixed
 * 1980-01-01 timestamp — so a digest is a stable fact about the sources, not a clock.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, ".cache", "chain");
const LOCK = path.join(ROOT, "tooling", "archives.lock.json");

const archives = () =>
  fs.existsSync(OUT)
    ? fs
        .readdirSync(OUT)
        .filter((name) => name.endsWith(".penteract-plugin.zip"))
        .sort()
        .map((name) => {
          const bytes = fs.readFileSync(path.join(OUT, name));
          return { name, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
        })
    : [];

const current = archives();
if (!current.length) {
  console.error("archive-digests: no archives in .cache/chain — run `node tooling/chain.mjs` first");
  process.exit(1);
}

if (process.argv.includes("--update")) {
  const files = Object.fromEntries(current.map((a) => [a.name, { size: a.size, sha256: a.sha256 }]));
  fs.writeFileSync(LOCK, `${JSON.stringify({ version: 1, files }, null, 2)}\n`);
  console.log(`archive-digests: recorded ${current.length} archive(s) in tooling/archives.lock.json`);
  for (const a of current) console.log(`  ${a.name} ${a.size} B ${a.sha256.slice(0, 12)}…`);
  process.exit(0);
}

if (!fs.existsSync(LOCK)) {
  console.error("archive-digests: no tooling/archives.lock.json; run with --update and commit it");
  process.exit(1);
}

const lock = JSON.parse(fs.readFileSync(LOCK, "utf8"));
const drift = [];
for (const archive of current) {
  const recorded = lock.files?.[archive.name];
  const detail = `${archive.name} ${archive.size} B ${archive.sha256.slice(0, 12)}…`;
  if (!recorded) drift.push(`${archive.name} is new (${detail})`);
  else if (recorded.sha256 !== archive.sha256)
    drift.push(`${archive.name}: ${recorded.size} B ${String(recorded.sha256).slice(0, 12)}… → ${archive.size} B ${archive.sha256.slice(0, 12)}…`);
  else console.log(`ok   ${detail}`);
}
for (const name of Object.keys(lock.files ?? {})) {
  if (!current.some((archive) => archive.name === name)) drift.push(`${name} is gone`);
}

if (drift.length) {
  console.error(`\narchive-digests: ${drift.length} archive(s) differ from tooling/archives.lock.json:`);
  for (const line of drift) console.error(`  · ${line}`);
  console.error("If the change is intended, run with --update, commit the lock, and update the digests quoted in docs/EVIDENCE.md.");
  process.exit(1);
}

console.log(`archive-digests: ${current.length} archive(s) match tooling/archives.lock.json`);
