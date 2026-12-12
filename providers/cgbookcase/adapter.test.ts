import { readFileSync } from "node:fs";
import { crc32, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  archiveFor,
  archiveUrl,
  cardOf,
  createCgbookcaseAdapter,
  MAX_ARCHIVE_BYTES,
  parseCatalogue,
  parseDetail,
  previewUrl,
  rawOf,
  REFERER,
  searchCatalogue,
  slugOf,
  stemOf,
} from "./adapter.js";
import { readSetEntry } from "./entry.js";

/**
 * PH12 — cgbookcase, read from answers recorded on 2026-12-05.
 *
 * `fixtures/catalogue.json` is six real rows copied out of the store's own `/api/textures` answer;
 * `fixtures/detail-black-tiles-07.html` is the `<select>` and download anchor of the real page, so the `_MR_` name in it
 * is the store's, not a guess. The archive in the adapter cases is synthetic — the real one is 2.8 MB and is not
 * committed — but it has the store's shape: deflated entries named `{Stem}_{N}K_{Map}.png`.
 */

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const CATALOGUE_ROWS = JSON.parse(fixture("catalogue.json")) as unknown[];
const CATALOGUE = JSON.stringify(CATALOGUE_ROWS);
const DETAIL = fixture("detail-black-tiles-07.html");

const CATALOGUE_URL = "https://www.cgbookcase.com/api/textures";
const BIRCH_PAGE = "https://www.cgbookcase.com/textures/birch-bark-01";
const BIRCH_ARCHIVE = "https://cgbookcase-volume.b-cdn.net/t/BirchBark01_1K.zip";

/** A PNG header of the requested size: enough for the framework's own image checks. */
const png = (width: number, height: number, colorType = 6): Buffer => {
  const out = Buffer.alloc(45);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  out.writeUInt32BE(13, 8);
  out.set([0x49, 0x48, 0x44, 0x52], 12);
  out.writeUInt32BE(width, 16);
  out.writeUInt32BE(height, 20);
  out.set([8, colorType, 0, 0, 0], 24);
  out.writeUInt32BE(crc32(out.subarray(12, 29)) >>> 0, 29);
  out.set([0x49, 0x45, 0x4e, 0x44], 37);
  out.writeUInt32BE(0xae426082, 41);
  return out;
};

/** A store-shaped set: five deflated maps, a decoy for the normal, and a text file. */
const setArchive = (): Buffer => {
  const files = [
    { name: "BirchBark01_1K_AO.png", data: png(512, 1024, 0) },
    { name: "BirchBark01_1K_BaseColor.png", data: png(512, 1024, 2) },
    { name: "BirchBark01_1K_Height.png", data: png(512, 1024, 0) },
    { name: "BirchBark01_1K_Normal.png", data: png(512, 1024, 2) },
    { name: "BirchBark01_1K_Normal_back.png", data: png(512, 1024, 2) },
    { name: "BirchBark01_1K_Roughness.png", data: png(512, 1024, 0) },
    { name: "BirchBark01_set.txt", data: Buffer.from("cc0") },
  ];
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
    local.writeUInt32LE(crc32(file.data) >>> 0, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(crc32(file.data) >>> 0, 16);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt32LE(file.data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    chunks.push(local, name, body);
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

const answering = (table: Record<string, () => Response>) => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    const key = String(url);
    calls.push({ url: key, headers: (init?.headers ?? {}) as Record<string, string> });
    const answer = table[key];
    if (!answer) throw new Error(`no fixture for ${key}`);
    return answer();
  };
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
};

describe("PH12 cgbookcase adapter", () => {
  it("reads the catalogue the store really answered", () => {
    const records = parseCatalogue(CATALOGUE);
    expect(records).toHaveLength(6);
    expect(records[0]).toMatchObject({
      id: "585",
      title: "Birch Bark 01",
      categories: ["Bark"],
      released: "2026-10-23",
    });
    expect(records[0]!.files).toHaveLength(5);
    expect(records[0]!.files).toContain("Base_Color");
    // The store's own path and archive stem, both derived from the title.
    expect(slugOf("Birch Bark 01")).toBe("birch-bark-01");
    expect(stemOf("Black Tiles 07")).toBe("BlackTiles07");
    // The same rule gives a panel choice its value: `Natural Stone` → `natural-stone`.
    expect(slugOf("Natural Stone")).toBe("natural-stone");
  });

  it("refuses a catalogue that is not a list of textures any more", () => {
    expect(() => parseCatalogue('{"error":"nope"}')).toThrow(
      "cgbookcase's catalogue is no longer a list of textures.",
    );
    expect(() => parseCatalogue("[]")).toThrow("cgbookcase's catalogue answered, but held no usable texture.");
  });

  it("searches the catalogue newest first, with counts before the category filter", () => {
    const records = parseCatalogue(CATALOGUE);
    const answer = searchCatalogue(records, { kind: "material", query: "", facets: {}, page: 1 });
    expect(answer.total).toBe(6);
    expect(answer.assets).toHaveLength(6);
    // Counted by the slug the panel sends, and only for the categories this provider declares: `Bark` is not one.
    expect(answer.facets?.category).toEqual({ tiles: 1, fabric: 1, road: 1, wood: 1, metal: 1 });
    expect(answer.facets?.category?.["bark"]).toBeUndefined();
  });

  it("matches the store's own search words, and filters by the panel's slug", () => {
    const records = parseCatalogue(CATALOGUE);
    const bark = searchCatalogue(records, { kind: "material", query: "bark", facets: {}, page: 1 });
    expect(bark.assets.map((asset) => asset.id)).toEqual(["585"]);
    expect(bark.total).toBe(1);
    // “tiles” is the category of one row; the filter takes the slug and answers that row.
    const tiles = searchCatalogue(records, {
      kind: "material",
      query: "",
      facets: { category: "tiles" },
      page: 1,
    });
    expect(tiles.assets.map((asset) => asset.id)).toEqual(["486"]);
    expect(tiles.total).toBe(1);
    // An undeclared value is ignored rather than emptying the shelf.
    const unknown = searchCatalogue(records, {
      kind: "material",
      query: "",
      facets: { category: "not-a-category" },
      page: 1,
    });
    expect(unknown.total).toBe(6);
  });

  it("reads the detail page's sizes and its _MR_ archive name", () => {
    expect(parseDetail(DETAIL, "486")).toEqual({
      archive: "BlackTiles07_MR_4K.zip",
      sizes: ["1K", "2K", "3K", "4K"],
    });
    expect(archiveFor(parseDetail(DETAIL, "486"), "1K")).toEqual({ size: "1K", name: "BlackTiles07_MR_1K.zip" });
    // The largest size is the name the page itself gave, unchanged.
    expect(archiveFor(parseDetail(DETAIL, "486"), "4K")).toEqual({ size: "4K", name: "BlackTiles07_MR_4K.zip" });
    expect(() => archiveFor(parseDetail(DETAIL, "486"), "8K")).toThrow(
      "cgbookcase has no “8K” set for this texture; it publishes 1K, 2K, 3K, 4K.",
    );
    expect(archiveUrl("BlackTiles07_MR_1K.zip")).toBe(
      "https://cgbookcase-volume.b-cdn.net/t/BlackTiles07_MR_1K.zip",
    );
    expect(previewUrl("BlackTiles07")).toBe(
      "https://cgbookcase.b-cdn.net/textures/thumbnails/BlackTiles07_1K/BlackTiles07_1K_BaseColor.png?width=256&quality=40",
    );
  });

  it("draws cards on the relay's host, from what the store said", () => {
    const record = parseCatalogue(CATALOGUE)[0]!;
    const card = cardOf(rawOf(record));
    expect(card.image).toBe("/v1/assets/585/preview.png");
    expect(card.subtitle).toBe("Bark · CC0 · 5 maps");
    expect(card.tags?.length).toBeLessThanOrEqual(6);
    const long = cardOf({ id: "1", title: "x".repeat(80), kind: "material", files: [], tags: [] });
    expect(long.title).toHaveLength(58);
  });

  it("serves a set from one archive, with the referer the host demands", async () => {
    const archive = setArchive();
    const { calls, fetch } = answering({
      [CATALOGUE_URL]: () => new Response(CATALOGUE),
      [BIRCH_PAGE]: () =>
        new Response(
          '<select><option value="1">1K</option><option value="2">2K</option>' +
            '<option value="4">4K</option><option value="6">6K (max.)</option></select>' +
            '<a href="/textures/thanks?t=BirchBark01_6K.zip&amp;r=6&amp;u=BirchBark01">Download</a>',
        ),
      [BIRCH_ARCHIVE]: () => new Response(new Uint8Array(archive), { headers: { "content-type": "application/zip" } }),
    });
    const adapter = createCgbookcaseAdapter({ fetch });
    expect(adapter.materialArchive).toEqual({
      color: "_BaseColor",
      maps: { normalMap: "_Normal", roughnessMap: "_Roughness", aoMap: "_AO" },
    });
    const zip = await adapter.materialZip!("585", "1K");
    expect(zip.contentType).toBe("application/zip");
    expect(zip.bytes.byteLength).toBe(archive.byteLength);
    const colour = await adapter.material("585", "1K");
    expect(colour).toMatchObject({ format: "png", width: 512, height: 1024 });
    expect(calls.map((call) => call.url)).toEqual([CATALOGUE_URL, BIRCH_PAGE, BIRCH_ARCHIVE]);
    // The one header that makes the volume host answer at all.
    expect(calls[2]!.headers["referer"]).toBe(REFERER);
    // …and the catalogue and page requests do not carry it.
    expect(calls[0]!.headers["referer"]).toBeUndefined();
    expect(calls[1]!.headers["referer"]).toBeUndefined();
  });

  it("refuses an archive over the cap with its own byte count", async () => {
    const oversized = new Uint8Array(MAX_ARCHIVE_BYTES + 1);
    const { fetch } = answering({
      [CATALOGUE_URL]: () => new Response(CATALOGUE),
      [BIRCH_PAGE]: () =>
        new Response(
          '<select><option value="1">1K</option></select>' +
            '<a href="/textures/thanks?t=BirchBark01_1K.zip&amp;r=1&amp;u=BirchBark01">Download</a>',
        ),
      [BIRCH_ARCHIVE]: () => new Response(oversized),
    });
    const adapter = createCgbookcaseAdapter({ fetch });
    await expect(adapter.materialZip!("585", "1K")).rejects.toThrow(
      `cgbookcase's 1K archive for “585” is ${MAX_ARCHIVE_BYTES + 1} bytes, over the ${MAX_ARCHIVE_BYTES}-byte cap a set may weigh.`,
    );
  });

  it("refuses a fragment that matches nothing or two files", async () => {
    const archive = new Uint8Array(setArchive());
    await expect(readSetEntry(archive, "_Metallic")).rejects.toThrow(
      "The archive holds no file whose name contains “_Metallic”, so that part of the set is missing.",
    );
    await expect(readSetEntry(archive, "_Normal")).rejects.toThrow(
      "The archive holds 2 files whose names contain “_Normal” (BirchBark01_1K_Normal.png, BirchBark01_1K_Normal_back.png), so this store's entry names are not specific enough.",
    );
    const picked = await readSetEntry(archive, "_BaseColor");
    expect(picked.path).toBe("BirchBark01_1K_BaseColor.png");
    expect(picked.bytes.byteLength).toBe(45);
  });

  it("answers 404 for an id it does not hold, and has no skies", async () => {
    const { fetch } = answering({ [CATALOGUE_URL]: () => new Response(CATALOGUE) });
    const adapter = createCgbookcaseAdapter({ fetch });
    await expect(adapter.detail("999")).rejects.toThrow("cgbookcase has no texture “999”.");
    await expect(adapter.sky("585")).rejects.toThrow(
      "cgbookcase is a texture store: it publishes no sky panoramas, so there is no sky to import.",
    );
  });
});
