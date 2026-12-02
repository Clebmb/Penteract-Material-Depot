/**
 * FX16: fixture drift, as a digest rather than a promise.
 *
 * The contract suite reads two kinds of committed fixture: the catalogue snapshots the ambientCG adapter is tested
 * against, and Poly Haven's captured API answers. If either changes silently, a green suite stops meaning what it meant
 * yesterday — so this records each file's sha256 in `tooling/fixtures.lock.json` and fails when a file no longer matches.
 *
 *   node tooling/fixture-digests.mjs           # check (exit 1 on drift, naming every changed file)
 *   node tooling/fixture-digests.mjs --update  # accept the current files, for a deliberate refresh
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const LOCK = path.join(ROOT, "tooling/fixtures.lock.json");
const FIXTURES = [
  "catalogue/material.json",
  "catalogue/sky.json",
  "providers/polyhaven/fixtures/TRANSPORT.md",
  "providers/polyhaven/LICENCE.md",
  "providers/ambientcg/provider.json",
  "providers/polyhaven/provider.json",
];

const digest = (file) =>
  createHash("sha256")
    // Every fixture is text, and git hands it out with the checkout's line endings (CRLF here, LF in CI). Hashing the raw
    // bytes made the lock green on one machine and red in every clone, so the digest is over the file's logical content.
    .update(fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n"))
    .digest("hex");

const current = Object.fromEntries(FIXTURES.map((file) => [file, digest(file)]));
const update = process.argv.includes("--update");

if (update) {
  fs.writeFileSync(LOCK, `${JSON.stringify({ version: 1, files: current }, null, 2)}\n`);
  console.log(`fixture-digests: recorded ${FIXTURES.length} files in tooling/fixtures.lock.json`);
  process.exit(0);
}

if (!fs.existsSync(LOCK)) {
  console.error("fixture-digests: no tooling/fixtures.lock.json; run with --update and commit it");
  process.exit(1);
}

const locked = JSON.parse(fs.readFileSync(LOCK, "utf8")).files ?? {};
const changed = [];
for (const file of new Set([...Object.keys(locked), ...Object.keys(current)])) {
  if (locked[file] === current[file]) continue;
  changed.push(
    locked[file] === undefined
      ? `${file} is new`
      : current[file] === undefined
        ? `${file} is missing`
        : `${file} changed (${locked[file].slice(0, 12)} → ${current[file]?.slice(0, 12)})`,
  );
}

if (changed.length) {
  console.error(`fixture-digests: ${changed.length} fixture(s) drifted from tooling/fixtures.lock.json:`);
  for (const line of changed) console.error(`  · ${line}`);
  console.error("If the change is intended, run with --update and review the diff of the lock file.");
  process.exit(1);
}
console.log(`fixture-digests: ${FIXTURES.length} fixtures match tooling/fixtures.lock.json`);
