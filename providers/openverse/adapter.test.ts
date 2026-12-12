import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  cardOf,
  createOpenverseAdapter,
  IMAGES,
  MAX_IMAGE_BYTES,
  PAGE_SIZE,
  PANEL_SIZE,
  parsePhoto,
  parseSearch,
  rawOf,
  searchUrl,
  sizeRefusal,
  sliceFor,
} from "./adapter.js";

/**
 * PH16 — Openverse, read from answers recorded on 2026-12-08.
 *
 * `fixtures/search-brick-wall.json` is the store's own answer to `?q=brick+wall&license=cc0`, cut to two real results;
 * `fixtures/one-red-brick-wall.json` is the single-record answer those results point at. So the dimensions, the creator,
 * the attribution sentence and the file URL in the cases below are the store's, not invented.
 */

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const SEARCH = fixture("search-brick-wall.json");
const ONE = fixture("one-red-brick-wall.json");

const RED = "f1baf089-4ea2-46cb-9373-26e75e829fe2";
const RED_FILE = "https://live.staticflickr.com/6173/6186285060_048f4af0af_b.jpg";
const RED_THUMB = `${IMAGES}/${RED}/thumb/`;

/** A PNG header of the requested size: enough for the framework's own image checks. */
const png = (width: number, height: number): Buffer => {
  const out = Buffer.alloc(45);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  out.writeUInt32BE(13, 8);
  out.set([0x49, 0x48, 0x44, 0x52], 12);
  out.writeUInt32BE(width, 16);
  out.writeUInt32BE(height, 20);
  out.set([8, 2, 0, 0, 0], 24);
  out.writeUInt32BE(crc32(out.subarray(12, 29)) >>> 0, 29);
  out.set([0x49, 0x45, 0x4e, 0x44], 37);
  out.writeUInt32BE(0xae426082, 41);
  return out;
};

/** One API page of synthetic rows, so a 24-row panel page can be proved without 24 committed fixtures. */
const pageOf = (page: number, count: number, licence = "cc0"): string =>
  JSON.stringify({
    result_count: 240,
    page_count: 12,
    page_size: PAGE_SIZE,
    page,
    results: Array.from({ length: count }, (_, index) => ({
      id: `p${page}-${index}`,
      title: `photo ${page}-${index}`,
      url: `https://example.org/${page}-${index}.jpg`,
      thumbnail: `${IMAGES}/p${page}-${index}/thumb/`,
      creator: "a person",
      provider: "flickr",
      license: licence,
      license_url: "https://creativecommons.org/publicdomain/zero/1.0/",
      filesize: null,
      width: 1024,
      height: 768,
    })),
  });

const answering = (routes: readonly (readonly [string, () => Response])[]) => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const route = routes.find(([prefix]) => url.startsWith(prefix));
    if (!route) throw new Error(`no fixture for ${url}`);
    return route[1]();
  };
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
};

describe("PH16 Openverse adapter", () => {
  it("reads the answer the store really gave to “brick wall”", () => {
    const answer = parseSearch(SEARCH);
    expect(answer.total).toBe(240);
    expect(answer.photos).toHaveLength(2);
    expect(answer.photos[0]).toMatchObject({
      id: RED,
      title: "Red brick wall",
      creator: "Picdrome Public Domain Pictures",
      provider: "flickr",
      licence: "cc0",
      width: 1024,
      height: 683,
      filesize: 0,
    });
    // The store writes the credit itself, and the row carries it verbatim.
    expect(answer.photos[0]!.attribution).toContain("Picdrome Public Domain Pictures");
    expect(answer.photos[0]!.attribution).toContain("CC0 1.0");
    expect(answer.photos[0]!.fileUrl).toBe(RED_FILE);
  });

  it("refuses an answer that is not a search, and a row without an id, a title or a URL", () => {
    expect(() => parseSearch({ detail: "nope" })).toThrow("Openverse's search answer no longer carries a list of results.");
    expect(() => parseSearch("x")).toThrow("Openverse's search answer is no longer an object.");
    expect(parsePhoto({ id: "x", title: "no url" })).toBeNull();
    expect(parsePhoto({ id: "", title: "t", url: "https://e/x.jpg" })).toBeNull();
  });

  it("maps one 24-row panel page onto two 20-row API pages", () => {
    expect(PAGE_SIZE).toBe(20);
    expect(PANEL_SIZE).toBe(24);
    expect(sliceFor(1)).toEqual({ first: 1, last: 2, skip: 0 });
    expect(sliceFor(2)).toEqual({ first: 2, last: 3, skip: 4 });
    expect(sliceFor(3)).toEqual({ first: 3, last: 4, skip: 8 });
    expect(sliceFor(5)).toEqual({ first: 5, last: 6, skip: 16 });
  });

  it("asks the store nothing when the query is empty", async () => {
    const { calls, fetch } = answering([]);
    const adapter = createOpenverseAdapter({ fetch });
    const answer = await adapter.search({ kind: "material", query: "   ", facets: {}, page: 1 });
    expect(answer).toEqual({ assets: [], total: 0 });
    expect(calls).toEqual([]);
  });

  it("always asks for CC0, 20 at a time", () => {
    const url = searchUrl("brick wall", 2);
    expect(url).toContain("license=cc0");
    expect(url).toContain("page_size=20");
    expect(url).toContain("page=2");
    expect(url).toContain("q=brick+wall");
  });

  it("answers a panel page of 24 from two pages, with the store's total", async () => {
    // Route by the page number the query carries, which is what the adapter's two requests differ in.
    const routed = async (input: string | URL | Request) => {
      const url = String(input);
      const page = Number(new URL(url).searchParams.get("page"));
      if (page === 1) return new Response(pageOf(1, 20));
      if (page === 2) return new Response(pageOf(2, 20));
      throw new Error(`unexpected page in ${url}`);
    };
    const adapter = createOpenverseAdapter({ fetch: routed as unknown as typeof globalThis.fetch });
    const answer = await adapter.search({ kind: "material", query: "brick wall", facets: {}, page: 1 });
    expect(answer.assets).toHaveLength(24);
    expect(answer.total).toBe(240);
    expect(answer.assets[0]!.id).toBe("p1-0");
    expect(answer.assets[23]!.id).toBe("p2-3");

    // Page 2 starts at row 24: four rows of API page 2 are dropped, and the page runs into API page 3.
    const second = async (input: string | URL | Request) => {
      const page = Number(new URL(String(input)).searchParams.get("page"));
      if (page === 2) return new Response(pageOf(2, 20));
      if (page === 3) return new Response(pageOf(3, 20));
      throw new Error(`unexpected page in ${String(input)}`);
    };
    const next = createOpenverseAdapter({ fetch: second as unknown as typeof globalThis.fetch });
    const page2 = await next.search({ kind: "material", query: "brick wall", facets: {}, page: 2 });
    expect(page2.assets[0]!.id).toBe("p2-4");
    expect(page2.assets).toHaveLength(24);
  });

  it("draws a card whose credit is the store's own creator and licence", () => {
    const photo = parseSearch(SEARCH).photos[0]!;
    const card = cardOf(rawOf(photo));
    expect(card.subtitle).toBe("Picdrome Public Domain Pictures · CC0 1.0 · 1024×683");
    expect(card.image).toBe(`/v1/assets/${RED}/preview.png`);
    expect(card.tags).toEqual(["flickr"]);
    const long = cardOf({ id: "1", title: "x".repeat(80), kind: "material" });
    expect(long.title).toHaveLength(58);
    expect(long.subtitle).toBe("Openverse · CC0 1.0");
  });

  it("refuses a photo outside the editor's 64–4096 window before downloading it", () => {
    const photo = parseSearch(SEARCH).photos[0]!;
    expect(sizeRefusal(photo)).toBeNull();
    expect(sizeRefusal({ ...photo, width: 5120, height: 2880 })).toBe(
      "Openverse's “Red brick wall” is 5120×2880 pixels; a material may be at most 4096 pixels a side, so it is not imported at full size.",
    );
    expect(sizeRefusal({ ...photo, width: 48, height: 40 })).toBe(
      "Openverse's “Red brick wall” is 48×40 pixels; a material must be at least 64 pixels a side, so it is not imported.",
    );
  });

  it("imports the photo from the contributing site's own URL, through the relay", async () => {
    const { calls, fetch } = answering([
      [`${IMAGES}/${RED}`, () => new Response(JSON.stringify(ONE))],
      [RED_FILE, () => new Response(new Uint8Array(png(1024, 683)))],
    ]);
    const adapter = createOpenverseAdapter({ fetch });
    // No extra maps: a photo is one flat image.
    expect(adapter.materialMaps).toBeUndefined();
    const image = await adapter.material(RED);
    expect(image).toMatchObject({ format: "png", width: 1024, height: 683 });
    expect(calls.map((call) => call.url)).toEqual([`${IMAGES}/${RED}/`, RED_FILE]);
  });

  it("refuses a record under another licence, and a file over the library's ceiling", async () => {
    const otherLicence = { ...(ONE as Record<string, unknown>), license: "by-nc-sa" };
    const byLicence = answering([[`${IMAGES}/${RED}`, () => new Response(JSON.stringify(otherLicence))]]);
    const adapter = createOpenverseAdapter({ fetch: byLicence.fetch });
    await expect(adapter.material(RED)).rejects.toThrow(
      "Openverse lists “Red brick wall” under by-nc-sa, not CC0, so this store will not import it.",
    );

    const oversized = answering([
      [`${IMAGES}/${RED}`, () => new Response(JSON.stringify(ONE))],
      [RED_FILE, () => new Response(new Uint8Array(MAX_IMAGE_BYTES + 1))],
    ]);
    const big = createOpenverseAdapter({ fetch: oversized.fetch });
    await expect(big.material(RED)).rejects.toThrow(
      `Openverse's file for “Red brick wall” is ${MAX_IMAGE_BYTES + 1} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image (base64 adds a third).`,
    );
  });

  it("serves the store's own thumbnail as the card image", async () => {
    const { calls, fetch } = answering([
      [RED_THUMB, () => new Response(new Uint8Array(png(200, 200)))],
    ]);
    const adapter = createOpenverseAdapter({ fetch });
    const preview = await adapter.preview!(RED);
    expect(preview).toMatchObject({ format: "png", width: 200, height: 200 });
    expect(calls[0]!.url).toBe(RED_THUMB);
  });

  it("turns the store's failed thumbnail into “no such image”, not a relay fault", async () => {
    // Measured 2026-12-08: `GET /v1/images/{id}/thumb/` answers 424 for a photo its proxy cannot read back.
    const { fetch } = answering([[RED_THUMB, () => new Response('{"detail":"Failed"}', { status: 424 })]]);
    const adapter = createOpenverseAdapter({ fetch });
    await expect(adapter.preview!(RED)).rejects.toThrow("Openverse's own proxy could not produce a thumbnail for this image.");
  });

  it("answers 404 for an id it does not hold, and has no skies", async () => {
    const { fetch } = answering([[`${IMAGES}/`, () => new Response(JSON.stringify({ detail: "Not found." }), { status: 404 })]]);
    const adapter = createOpenverseAdapter({ fetch });
    await expect(adapter.detail("nothing")).rejects.toThrow("Openverse has no image “nothing”.");
    await expect(adapter.sky(RED)).rejects.toThrow(
      "Openverse is a photo library: it publishes no sky panoramas, so there is no sky to import.",
    );
  });

  it("turns the store's own 401 into a sentence, not a raw status", async () => {
    const { fetch } = answering([
      [
        `${IMAGES}/?`,
        () =>
          new Response(JSON.stringify({ detail: "page_size may not exceed 20 for anonymous requests" }), { status: 401 }),
      ],
    ]);
    const adapter = createOpenverseAdapter({ fetch });
    await expect(adapter.search({ kind: "material", query: "x", facets: {}, page: 1 })).rejects.toThrow(
      /Openverse refused “x” page 1 with 401: page_size may not exceed 20 for anonymous requests/,
    );
  });
});
