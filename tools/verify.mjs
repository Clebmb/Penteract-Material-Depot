/**
 * FX16 — provenance verification: re-fetch the records a document carries and report what changed.
 *
 * An imported material keeps where it came from (`host`, `sourceUrl`, `finalUrl`), what it was (`format`, `width`,
 * `height`, `bytes`, `digest`) and when (`importedAt`). This script takes those records — as exported from the editor's
 * material library, or from the flat shape the panel shows — asks the store again, and says one of:
 *
 *   ok            the store answered the same bytes, or the same record
 *   gone          404/410: the asset is not there any more
 *   changed:bytes the answer is a different length
 *   changed:image a different digest: the store re-encoded or replaced the asset
 *   changed:entry an archive no longer holds the entry the import came from (PH10)
 *   http <status> the store refused this request
 *   unverifiable  the record has no digest (stored before FX16), so only its size can be compared
 *
 * It fails (exit 1) on any `gone`, `http` or `changed:*`, and says how many it could not check. It never rewrites a
 * record: a verifier that edits what it verifies is not a verifier.
 *
 *   node tools/verify.mjs --records records.json
 *   node tools/verify.mjs --records records.json --limit 3 --json
 *   node tools/verify.mjs --records records.json --origin http://127.0.0.1:8821   # a relay, for fixture runs
 *
 * With `--origin`, each record's URL keeps its path and query but is sent to that origin with `x-relay-host` set to the
 * record's own host — which is how the fixture relays know which store they are standing in for. Without it, the store
 * itself is asked, at exactly the URL that answered the import.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { inflateRawSync } from "node:zlib";

const REQUIRED = ["assetId", "finalUrl"];

/** The flat provenance, whether the file stores it under `provenance` (the library) or at the top level. */
export function normalise(value) {
  if (!value || typeof value !== "object") return null;
  const source = value.provenance && typeof value.provenance === "object" ? value.provenance : value;
  const record = {
    key: typeof value.key === "string" ? value.key : "",
    pluginId: typeof value.pluginId === "string" ? value.pluginId : "",
    serviceId: typeof value.serviceId === "string" ? value.serviceId : "",
    assetId: typeof source.assetId === "string" ? source.assetId : typeof value.assetId === "string" ? value.assetId : "",
    host: typeof source.host === "string" ? source.host : "",
    finalUrl: typeof source.finalUrl === "string" ? source.finalUrl : "",
    title: typeof source.title === "string" ? source.title : "",
    format: typeof source.format === "string" ? source.format : "",
    width: Number.isFinite(source.width) ? source.width : 0,
    height: Number.isFinite(source.height) ? source.height : 0,
    bytes: Number.isFinite(source.bytes) ? source.bytes : 0,
    digest: typeof source.digest === "string" ? source.digest : "",
    // PH10: a store that ships a zip records which entry the bytes came out of.
    entry: typeof source.entry === "string" ? source.entry : "",
  };
  return REQUIRED.every((field) => record[field]) ? record : null;
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * PH10: one entry out of a store's zip, by its exact path.
 *
 * The verifier checks the **map**, not the container: a store that repacks its archive or changes an unrelated entry
 * should not read as drift, and a map that changed must not hide behind bytes that still have the same length. Only the
 * central directory is walked, so the rest of the archive is never decompressed.
 */
export function zipEntry(bytes, name) {
  const buffer = Buffer.from(bytes);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const u16 = (at) => view.getUint16(at, true);
  const u32 = (at) => view.getUint32(at, true);
  let end = -1;
  for (let at = buffer.length - 22; at >= Math.max(0, buffer.length - 22 - 0xffff); at--) {
    if (u32(at) === 0x06054b50 && at + 22 + u16(at + 20) === buffer.length) {
      end = at;
      break;
    }
  }
  if (end < 0) throw new Error("the answer is not a zip archive");
  const count = u16(end + 8);
  let at = u32(end + 16);
  for (let index = 0; index < count; index++) {
    if (u32(at) !== 0x02014b50) throw new Error("the archive's file list is damaged");
    const method = u16(at + 10);
    const compressed = u32(at + 20);
    const nameLength = u16(at + 28);
    const extraLength = u16(at + 30);
    const commentLength = u16(at + 32);
    const local = u32(at + 42);
    const path = buffer.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    if (path === name) {
      const start = local + 30 + u16(local + 26) + u16(local + 28);
      const body = buffer.subarray(start, start + compressed);
      if (method === 0) return Buffer.from(body);
      if (method === 8) return inflateRawSync(body);
      throw new Error(`“${name}” uses compression method ${method}`);
    }
    at += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`the archive holds no entry “${name}”`);
}

/**
 * Check records against a fetch. Injecting it is what makes the drift cases testable without a store, and what lets a
 * caller point every request at one relay.
 */
export async function verifyRecords(values, options = {}) {
  const request = options.fetch ?? globalThis.fetch;
  const origin = options.origin ? options.origin.replace(/\/+$/, "") : "";
  // PH08: a set is checked map by map. Each stored map's own provenance becomes a row of its own, so a normal map that
  // rotted at the store is reported instead of being hidden behind a colour map that still matches.
  const rows = values.flatMap((value) => {
    const maps = Array.isArray(value?.mapsProvenance)
      ? value.mapsProvenance
      : Array.isArray(value?.provenance?.mapsProvenance)
        ? value.provenance.mapsProvenance
        : [];
    const host = value?.provenance?.host ?? value?.host ?? "";
    return [
      value,
      ...maps
        .filter((map) => map && typeof map.channel === "string" && typeof map.finalUrl === "string" && map.finalUrl)
        .map((map) => ({
          key: `${value?.key ?? ""}/${map.channel}`,
          assetId: `${value?.assetId ?? ""}/${map.channel}`,
          host,
          finalUrl: map.finalUrl,
          bytes: typeof map.bytes === "number" ? map.bytes : 0,
          digest: typeof map.digest === "string" ? map.digest : "",
          ...(typeof map.entry === "string" && map.entry ? { entry: map.entry } : {}),
        })),
    ];
  });
  const limit = Number.isFinite(options.limit) && options.limit > 0 ? options.limit : rows.length;
  const results = [];
  for (const value of rows.slice(0, limit)) {
    const record = normalise(value);
    if (!record) {
      results.push({ key: value?.key ?? "", assetId: "", status: "unreadable", detail: "no assetId or finalUrl" });
      continue;
    }
    let url = record.finalUrl;
    const headers = {};
    if (origin) {
      const parsed = new URL(record.finalUrl);
      url = `${origin}${parsed.pathname}${parsed.search}`;
      if (record.host) headers["x-relay-host"] = record.host;
    }
    let answer;
    try {
      answer = await request(url, { headers });
    } catch (error) {
      results.push({
        key: record.key,
        assetId: record.assetId,
        status: "http",
        detail: `could not be reached: ${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    if (answer.status === 404 || answer.status === 410) {
      results.push({ key: record.key, assetId: record.assetId, status: "gone", detail: `${answer.status} from ${record.host || new URL(url).host}` });
      continue;
    }
    if (!answer.ok) {
      results.push({ key: record.key, assetId: record.assetId, status: "http", detail: `${answer.status}` });
      continue;
    }
    const bytes = Buffer.from(await answer.arrayBuffer());
    // PH10: an archive import records the entry its bytes came from, so the check opens that entry rather than hashing
    // the whole zip.
    let payload = bytes;
    if (record.entry) {
      try {
        payload = zipEntry(bytes, record.entry);
      } catch (error) {
        results.push({
          key: record.key,
          assetId: record.assetId,
          status: "changed:entry",
          detail: `“${record.entry}”: ${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
    }
    if (record.bytes && payload.length !== record.bytes) {
      results.push({
        key: record.key,
        assetId: record.assetId,
        status: "changed:bytes",
        detail: `${record.bytes} B then, ${payload.length} B now`,
      });
      continue;
    }
    if (!record.digest) {
      results.push({ key: record.key, assetId: record.assetId, status: "unverifiable", detail: "no digest was recorded" });
      continue;
    }
    const digest = sha256(payload);
    results.push(
      digest === record.digest
        ? {
            key: record.key,
            assetId: record.assetId,
            status: "ok",
            detail: `${payload.length} B${record.entry ? ` in ${record.entry}` : ""}, ${record.digest.slice(0, 12)}…`,
          }
        : {
            key: record.key,
            assetId: record.assetId,
            status: "changed:image",
            detail: `${record.digest.slice(0, 12)}… then, ${digest.slice(0, 12)}… now`,
          },
    );
  }
  const count = (status) => results.filter((entry) => entry.status === status).length;
  const drift = results.filter((entry) => entry.status !== "ok" && entry.status !== "unverifiable").length;
  return {
    results,
    checked: results.length,
    ok: count("ok"),
    unverifiable: count("unverifiable"),
    drift,
    failed: drift > 0 || results.some((entry) => entry.status === "unreadable"),
  };
}

const argument = (name) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, "/")}`).href) {
  const file = argument("--records");
  if (!file) {
    console.error("usage: node tools/verify.mjs --records <records.json> [--limit N] [--origin URL] [--json]");
    process.exit(2);
  }
  let values;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    values = Array.isArray(parsed) ? parsed : Array.isArray(parsed.imports) ? parsed.imports : null;
  } catch (error) {
    console.error(`verify: ${file} is not readable JSON: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  }
  if (!values) {
    console.error("verify: expected an array of records, or an object with an `imports` array (the library's own shape).");
    process.exit(2);
  }
  const report = await verifyRecords(values, {
    limit: Number(argument("--limit") ?? 0) || undefined,
    origin: argument("--origin"),
  });
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const entry of report.results) {
      const label = entry.assetId || entry.key || "(unnamed)";
      console.log(`${entry.status.padEnd(15)} ${label.padEnd(28)} ${entry.detail}`);
    }
    console.log(
      `\nverify: ${report.checked} checked, ${report.ok} ok, ${report.unverifiable} unverifiable, ${report.drift} drifted.`,
    );
  }
  process.exit(report.failed ? 1 : 0);
}
