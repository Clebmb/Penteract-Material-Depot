import { readFileSync } from "node:fs";
import { deflateRawSync, crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  cardOf,
  createTextureCanAdapter,
  estimateTotal,
  lastPage,
  listingPath,
  parseDetail,
  parseListing,
  previewPath,
  zipFor,
} from "./adapter.js";
import { readZipEntry } from "./unzip.js";

/**
 * PH11 — TextureCan, read from pages recorded on 2026-12-03.
 *
 * The fixtures are the store's real answers: `/search/brick/` (20 rows, pages 1–3), a category page (also paginated) and
 * `/details/361/` with its 1K/2K/4K/SBSAR zip links. The archive in the adapter cases is synthetic — a real one is 634 KB
 * and is not committed — but it has the same shape: deflated entries named the way the store names them, including the
 * DirectX normal that must never be chosen.
 */

const fixture = (name: string): string =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

const SEARCH = fixture("search-brick.html");
const CATEGORY = fixture("category-bricks.html");
const DETAIL = fixture("detail-361.html");

/** A PNG header of the requested size: enough for the framework's own image checks. */
const png = (width: number, height: number): Buffer => {
  const out = Buffer.alloc(45);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  out.writeUInt32BE(13, 8);
  out.set([0x49, 0x48, 0x44, 0x52], 12);
  out.writeUInt32BE(width, 16);
  out.writeUInt32BE(height, 20);
  out.set([8, 6, 0, 0, 0], 24);
  out.writeUInt32BE(crc32(out.subarray(12, 29)) >>> 0, 29);
  out.set([0x49, 0x45, 0x4e, 0x44], 37);
  out.writeUInt32BE(0xae426082, 41);
  return out;
};

/** A store-shaped 1K archive: deflated entries, a DirectX normal beside the OpenGL one, and the two text files. */
const setArchive = (): Buffer => {
  const files = [
    { name: "others_0027_ao_1k.jpg", data: png(512, 512) },
    { name: "others_0027_color_1k.jpg", data: png(512, 512) },
    { name: "others_0027_normal_directx_1k.png", data: png(512, 512) },
    { name: "others_0027_normal_opengl_1k.png", data: png(512, 512) },
    { name: "others_0027_roughness_1k.jpg", data: png(512, 512) },
    { name: "others_0027_description.txt", data: Buffer.from("a retro office facade") },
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
  const calls: string[] = [];
  const fetch = async (url: string | URL | Request) => {
    const key = String(url);
    calls.push(key);
    const answer = table[key];
    if (!answer) throw new Error(`no fixture for ${key}`);
    return answer();
  };
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
};

describe("PH11 TextureCan adapter", () => {
  it("reads a search page the store really answered", () => {
    const rows = parseListing(SEARCH);
    expect(rows).toHaveLength(20);
    // The store writes the texture's own id in brackets under the title; that is part of its text, so it is kept.
    expect(rows[0]).toEqual({
      id: "640",
      title: "Floor Pavement Tiles of Squares and Diamond Shapes (Tiles 0128)",
      slug: "tiles_0128",
    });
    // The page links 1, 2 and 3, so the store says there are three pages of this query.
    expect(lastPage(SEARCH)).toBe(3);
    expect(estimateTotal(3, 1, rows.length)).toBe(60);
    expect(estimateTotal(3, 3, 10)).toBe(50);
  });

  it("reads a category page, which paginates the same way", () => {
    const rows = parseListing(CATEGORY);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]!.id).toMatch(/^\d+$/);
    expect(lastPage(CATEGORY)).toBe(3);
  });

  it("builds the store's own path for a query, a category, and a browse", () => {
    expect(listingPath({ query: "brick wall", facets: {}, page: 1 })).toBe("/search/brick-wall/");
    expect(listingPath({ query: "brick", facets: {}, page: 2 })).toBe("/search/brick/2/");
    expect(listingPath({ query: "", facets: { category: "Bricks" }, page: 1 })).toBe("/category/Bricks/");
    expect(listingPath({ query: "", facets: {}, page: 4 })).toBe("/category/New/4/");
  });

  it("reads a texture's page: title, render, and one zip per size", () => {
    const detail = parseDetail(DETAIL, "361");
    expect(detail.title).toBe("Retro Office Building Facade Night Mode");
    expect(detail.slug).toBe("others_0027");
    expect(detail.zips).toEqual({
      "1k": "/downloads/others_0027/others_0027_1k_48eRVz.zip",
      "2k": "/downloads/others_0027/others_0027_2k_Nwn389.zip",
      "4k": "/downloads/others_0027/others_0027_4k_2WHtAs.zip",
      sbsar: "/downloads/others_0027/others_0027_sbsar_W7QNcE.zip",
    });
    // The 1K link is read from the page, token and all, never composed.
    expect(zipFor(detail, "1K")).toEqual({ size: "1k", path: "/downloads/others_0027/others_0027_1k_48eRVz.zip" });
    expect(() => zipFor(detail, "8K")).toThrow(
      "TextureCan has no “8K” archive for “361”; this texture is served at 1k, 2k, 4k.",
    );
    expect(previewPath(detail.image)).toBe("https://www.texturecan.com/img/textures/others_0027/others_0027_sphere_300.png");
  });

  it("answers a search from the store's page and draws cards on the relay's host", async () => {
    const { fetch, calls } = answering({
      "https://www.texturecan.com/search/brick/": () => new Response(SEARCH),
    });
    const adapter = createTextureCanAdapter({ fetch });
    const answer = await adapter.search({ kind: "material", query: "brick", facets: { category: "Bricks" }, page: 1 });
    expect(calls).toEqual(["https://www.texturecan.com/search/brick/"]);
    expect(answer.assets).toHaveLength(20);
    expect(answer.total).toBe(60);
    const card = adapter.mapAsset(answer.assets[0]!);
    expect(card.image).toBe("/v1/assets/640/preview.png");
    expect(card.subtitle).toBe("Bricks · CC0 · tiles_0128");
    // The store's titles are longer than the editor's 60-character card title; the card is shortened, not refused.
    const long = cardOf({ id: "1", title: "x".repeat(80), kind: "material" });
    expect(long.title).toHaveLength(58);
  });

  it("serves a set from one archive, colour map included, and never the DirectX normal", async () => {
    const archive = setArchive();
    const { fetch, calls } = answering({
      "https://www.texturecan.com/details/361/": () => new Response(DETAIL),
      "https://www.texturecan.com/downloads/others_0027/others_0027_1k_48eRVz.zip": () =>
        new Response(new Uint8Array(archive), { headers: { "content-type": "application/zip" } }),
    });
    const adapter = createTextureCanAdapter({ fetch });
    expect(adapter.materialArchive).toEqual({
      color: "_color_",
      maps: { normalMap: "_normal_opengl_", roughnessMap: "_roughness_", aoMap: "_ao_" },
    });
    const zip = await adapter.materialZip!("361", "1K");
    expect(zip.contentType).toBe("application/zip");
    expect(zip.bytes.byteLength).toBe(archive.byteLength);
    const colour = await adapter.material("361", "1K");
    expect(colour).toMatchObject({ format: "png", width: 512, height: 512 });
    expect(calls).toEqual([
      "https://www.texturecan.com/details/361/",
      "https://www.texturecan.com/downloads/others_0027/others_0027_1k_48eRVz.zip",
    ]);
  });

  it("refuses a fragment that matches nothing or two files", async () => {
    const archive = new Uint8Array(setArchive());
    await expect(readZipEntry(archive, "_metallic_")).rejects.toThrow(
      "The archive holds no file whose name contains “_metallic_”, so that part of the set is missing.",
    );
    await expect(readZipEntry(archive, "_normal_")).rejects.toThrow(
      "The archive holds 2 files whose names contain “_normal_” (others_0027_normal_directx_1k.png, others_0027_normal_opengl_1k.png), so this store's entry names are not specific enough.",
    );
    const picked = await readZipEntry(archive, "_normal_opengl_");
    expect(picked.path).toBe("others_0027_normal_opengl_1k.png");
    expect(picked.bytes.byteLength).toBe(45);
  });

  it("has no skies, and says so rather than answering with a texture", async () => {
    const adapter = createTextureCanAdapter({ fetch: answering({}).fetch });
    await expect(adapter.sky("361")).rejects.toThrow(
      "TextureCan is a texture store: it publishes no sky panoramas, so there is no sky to import.",
    );
  });
});
