/**
 * FX16: when the drift gate fires, say what actually changed.
 *
 * `fixture-digests.mjs` answers “did the snapshot change”, which is not the question a reviewer has — they need to know
 * whether the store added assets, retitled one, reshuffled sizes, or only moved numbers that change by themselves. It
 * compares the working-tree catalogue (as `catalogue-refresh.mjs` just rewrote it) with `HEAD`'s copy, field by field.
 *
 *   node tooling/catalogue-diff.mjs
 *
 * Diagnostic only: it always exits 0, so it never hides or replaces the digest gate.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const FILES = ["catalogue/material.json", "catalogue/sky.json"];

const head = (file) => {
  try {
    return execFileSync("git", ["show", `HEAD:${file}`], {
      cwd: ROOT,
      encoding: "utf8",
      // The materials catalogue is over a megabyte; the default 1 MiB buffer throws ENOBUFS on it.
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return null;
  }
};

const describe = (before, after) => {
  const a = JSON.parse(before);
  const b = JSON.parse(after);
  const lines = [];

  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === "assets") continue;
    if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) {
      lines.push(`  ${key}: ${JSON.stringify(a[key])} → ${JSON.stringify(b[key])}`);
    }
  }

  const before_ = new Map((a.assets ?? []).map((asset) => [asset.id, asset]));
  const afterIds = new Set((b.assets ?? []).map((asset) => asset.id));
  const added = (b.assets ?? []).filter((asset) => !before_.has(asset.id)).map((asset) => asset.id);
  const removed = (a.assets ?? []).filter((asset) => !afterIds.has(asset.id)).map((asset) => asset.id);
  if (added.length) lines.push(`  added: ${added.slice(0, 8).join(", ")}${added.length > 8 ? ` (+${added.length - 8})` : ""}`);
  if (removed.length) lines.push(`  removed: ${removed.slice(0, 8).join(", ")}${removed.length > 8 ? ` (+${removed.length - 8})` : ""}`);

  const fields = new Map();
  for (const asset of b.assets ?? []) {
    const old = before_.get(asset.id);
    if (!old) continue;
    const changed = Object.keys(asset).filter((key) => JSON.stringify(old[key]) !== JSON.stringify(asset[key]));
    if (!changed.length) continue;
    const key = changed.sort().join("+");
    fields.set(key, (fields.get(key) ?? 0) + 1);
  }
  for (const [key, count] of fields) lines.push(`  ${count} asset(s) differ in: ${key}`);

  return lines.length ? lines : ["  no field differences (bytes differ only in formatting)"];
};

for (const file of FILES) {
  const previous = head(file)?.replace(/\r\n/g, "\n") ?? null;
  const current = fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
  if (previous === null) {
    console.log(`catalogue-diff: ${file} is not in HEAD; nothing to compare`);
    continue;
  }
  if (previous === current) {
    console.log(`catalogue-diff: ${file} is unchanged`);
    continue;
  }
  console.log(`catalogue-diff: ${file}`);
  for (const line of describe(previous, current)) console.log(line);
}
