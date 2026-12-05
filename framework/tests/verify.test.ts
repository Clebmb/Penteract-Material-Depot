import { createHash } from "node:crypto";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { normalise, verifyRecords, zipEntry } from "../../tools/verify.mjs";

/**
 * FX16 — the verifier's own drift cases, with the store injected.
 *
 * Each case here is a sentence `tools/verify.mjs` promises: gone, different bytes, a different image, a refusal, a record
 * with no digest, and a limit that keeps a run small. The real re-fetch is one CLI run against a relay (see
 * `docs/EVIDENCE.md`); what a fake fetch buys is that every branch is reachable without a store, and that a change in the
 * reported word is a failing test rather than a quiet rewording.
 */

const IMAGE = Buffer.from("an image, in the sense that it is bytes");
const DIGEST = createHash("sha256").update(IMAGE).digest("hex");

const record = (overrides: Record<string, unknown> = {}) => ({
  key: "plugin-morematerials.ambientcg-materials-Bricks001",
  pluginId: "morematerials.ambientcg",
  serviceId: "materials",
  assetId: "Bricks001",
  host: "ambientcg-materials.fixture-plugins.com",
  finalUrl: "https://ambientcg-materials.fixture-plugins.com/v1/assets/Bricks001/material.jpg?size=1K",
  title: "Bricks 001",
  format: "jpeg",
  width: 1024,
  height: 1024,
  bytes: IMAGE.length,
  digest: DIGEST,
  ...overrides,
});

/** A fetch that answers by URL, so a case is one line: what the store says today. */
const answering = (table: Record<string, () => Response>) => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, headers: init?.headers ?? {} });
    const entry = table[url];
    if (!entry) throw new Error(`no answer for ${url}`);
    return entry();
  };
  return { calls, fetch };
};

/** A zip with **deflated** entries, the way a store ships one (CRC left at 0: this verifier checks the map, not the box). */
const zipOf = (files: readonly { name: string; data: Buffer }[]): Buffer => {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const body = deflateRawSync(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, body);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(file.data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += local.length + name.length + body.length;
  }
  const centralSize = central.reduce((total, part) => total + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, ...central, end]);
};

describe("FX16 provenance verifier", () => {
  it("checks one channel inside a store's archive, not the archive's own bytes (PH10)", async () => {
    const colour = Buffer.from("paper_0037 colour");
    const normal = Buffer.from("paper_0037 normal");
    const archive = zipOf([
      { name: "set/paper_0037_color_1k.jpg", data: colour },
      { name: "set/paper_0037_normal_opengl_1k.png", data: normal },
    ]);
    const url = "https://sets.example.com/v1/assets/paper_0037/set.zip";
    const digestOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
    const archiveRecord = (entry: string, bytes: Buffer) => ({
      key: `plugin-morematerials.texturecan-materials-paper_0037${entry.includes("normal") ? "/normalMap" : ""}`,
      assetId: "paper_0037",
      host: "sets.example.com",
      provenance: {
        assetId: "paper_0037",
        host: "sets.example.com",
        finalUrl: url,
        bytes: bytes.length,
        digest: digestOf(bytes),
        entry,
      },
    });
    const { fetch } = answering({ [url]: () => new Response(new Uint8Array(archive)) });

    // A zip whose bytes would not match either map on its own, and two records that each name their entry.
    const report = await verifyRecords(
      [archiveRecord("set/paper_0037_color_1k.jpg", colour), archiveRecord("set/paper_0037_normal_opengl_1k.png", normal)],
      { fetch },
    );
    expect(report.results.map((entry) => entry.status)).toEqual(["ok", "ok"]);
    expect(report.results[0]!.detail).toContain("in set/paper_0037_color_1k.jpg");

    // A map the store replaced reads as drift even though the archive still downloads.
    // Same length as the entry the archive really holds, different bytes: a replaced map, not a resized one.
    const changed = await verifyRecords([archiveRecord("set/paper_0037_color_1k.jpg", Buffer.from("paper_0037 flames"))], { fetch });
    expect(changed.results[0]!.status).toBe("changed:image");

    // An entry that is gone from the archive is named, not reported as a generic image change.
    const missing = await verifyRecords([archiveRecord("set/paper_0037_roughness_1k.jpg", colour)], { fetch });
    expect(missing.results[0]!.status).toBe("changed:entry");
    expect(missing.results[0]!.detail).toContain("no entry “set/paper_0037_roughness_1k.jpg”");

    // The reader itself, so a stored entry and a deflated one both come back whole.
    expect(zipEntry(archive, "set/paper_0037_normal_opengl_1k.png").toString()).toBe("paper_0037 normal");
  });
  it("reads a record whether it is flat or nested under `provenance`, and refuses one with no target", () => {
    const flat = normalise(record());
    const nested = normalise({ key: "plugin-x-y-z", provenance: record() });
    expect(flat).toMatchObject({ assetId: "Bricks001", digest: DIGEST });
    expect(nested).toMatchObject({ assetId: "Bricks001", digest: DIGEST });
    expect(normalise({ key: "plugin-x-y-z" })).toBeNull();
  });

  it("says ok when the store answers the same bytes", async () => {
    const { fetch } = answering({});
    const results = await verifyRecords([record()], {
      fetch: async () => new Response(IMAGE, { status: 200 }),
    });
    expect(results).toMatchObject({ checked: 1, ok: 1, drift: 0, failed: false });
    expect(results.results[0]?.status).toBe("ok");
    void fetch;
  });

  it("reports every drift the roadmap names, and fails the run", async () => {
    const gone = record({ assetId: "Gone001", finalUrl: "https://store.example/gone" });
    const shorter = record({ assetId: "Shorter001", finalUrl: "https://store.example/shorter", bytes: IMAGE.length - 1 });
    const reencoded = record({ assetId: "Reencoded001", finalUrl: "https://store.example/reencoded" });
    const refused = record({ assetId: "Refused001", finalUrl: "https://store.example/refused" });

    const report = await verifyRecords([gone, shorter, reencoded, refused], {
      fetch: async (url: string) => {
        if (url.endsWith("/gone")) return new Response("missing", { status: 404 });
        if (url.endsWith("/refused")) return new Response("slow down", { status: 429 });
        // Same length, one byte different: the store re-encoded the image, so only the digest can say so.
        if (url.endsWith("/reencoded")) return new Response(Buffer.from(IMAGE.toString().replace(/^a/, "A")), { status: 200 });
        // The store now answers more bytes than the record says it stored, so the size is what changed.
        return new Response(IMAGE, { status: 200 });
      },
    });

    expect(report.results.map((entry: { status: string }) => entry.status)).toEqual([
      "gone",
      "changed:bytes",
      "changed:image",
      "http",
    ]);
    expect(report).toMatchObject({ checked: 4, ok: 0, drift: 4, failed: true });
    expect(report.results[1]?.detail).toContain("then");
  });

  it("calls a record without a digest unverifiable rather than ok or drifted", async () => {
    const report = await verifyRecords([record({ digest: "" })], {
      fetch: async () => new Response(IMAGE, { status: 200 }),
    });
    expect(report).toMatchObject({ checked: 1, ok: 0, unverifiable: 1, drift: 0, failed: false });
  });

  it("points every request at a relay with the record's own host, and honours the limit", async () => {
    const { calls, fetch } = answering({
      "http://127.0.0.1:8821/v1/assets/Bricks001/material.jpg?size=1K": () => new Response(IMAGE, { status: 200 }),
    });
    const second = record({ assetId: "Never001", finalUrl: "https://store.example/never" });
    const report = await verifyRecords([record(), second], { fetch, origin: "http://127.0.0.1:8821/", limit: 1 });
    expect(report).toMatchObject({ checked: 1, ok: 1, failed: false });
    expect(calls).toEqual([
      {
        url: "http://127.0.0.1:8821/v1/assets/Bricks001/material.jpg?size=1K",
        headers: { "x-relay-host": "ambientcg-materials.fixture-plugins.com" },
      },
    ]);
  });
});
