import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  API,
  cardOf,
  createPixabayAdapter,
  LICENCE,
  MAX_IMAGE_BYTES,
  parseHit,
  parseSearch,
  PER_PAGE,
  rawOf,
  recordUrl,
  searchUrl,
  sizeRefusal,
  titleOf,
} from "./adapter.js";

/**
 * PH17 — Pixabay, read from the documented shape.
 *
 * The store refuses every request without a key, so `fixtures/search-concrete.json` is the store's **documented** answer and
 * says so in its own `_note`; the v1 spec of this adapter is therefore “what the document promises”. `live.test.ts` is what
 * will correct it on the first real key. Everything measured without a key — the 400 sentence, the missing CORS header —
 * is tested here as behaviour, because those are facts.
 */

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const SEARCH = fixture("search-concrete.json");

const FIRST = "1591168";
const FIRST_FILE = "https://pixabay.com/get/g9f4e0b1a2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f_1280.jpg";
const FIRST_CARD = "https://pixabay.com/get/g9f4e0b1a2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f_640.jpg";
const KEY = "12345678-abcdef";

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

describe("PH17 Pixabay adapter", () => {
  it("reads the documented answer, and says the licence is Pixabay's own", () => {
    const answer = parseSearch(SEARCH);
    expect(answer.total).toBe(500);
    expect(answer.photos).toHaveLength(2);
    expect(answer.photos[0]).toMatchObject({
      id: FIRST,
      title: "concrete, wall",
      creator: "Alexas_Fotos",
      width: 1280,
      height: 853,
      size: 214783,
      fileUrl: FIRST_FILE,
      cardUrl: FIRST_CARD,
    });
    expect(LICENCE).toBe("Pixabay Content License");
  });

  it("names a hit from its tags, because the store publishes no title", () => {
    expect(titleOf("concrete, wall, texture, grey")).toBe("concrete, wall");
    expect(titleOf("  concrete ")).toBe("concrete");
    expect(titleOf("")).toBe("");
    expect(parseSearch(SEARCH).photos[0]!.tags).toEqual(["concrete", "wall", "texture", "grey"]);
  });

  it("refuses an answer that is not a search, and a row that is not a photo", () => {
    expect(() => parseSearch({ error: "nope" })).toThrow("Pixabay's search answer no longer carries a list of hits.");
    expect(() => parseSearch("[ERROR 400] Invalid or missing API key")).toThrow("Pixabay's search answer is no longer an object.");
    expect(parseHit({ id: 1, tags: "x" })).toBeNull();
    expect(parseHit({ id: 1, webformatURL: "https://e/c.jpg" })).toBeNull();
    // A numeric id is the store's own shape, not a string.
    expect(parseHit({ id: 77, webformatURL: "https://e/c.jpg", largeImageURL: "https://e/f.jpg" })).toMatchObject({ id: "77" });
  });

  it("sends the key, the query and one page of 24", () => {
    const url = new URL(searchUrl("concrete wall", 2, KEY));
    expect(url.origin + url.pathname).toBe(API);
    expect(url.searchParams.get("key")).toBe(KEY);
    expect(url.searchParams.get("q")).toBe("concrete wall");
    expect(url.searchParams.get("image_type")).toBe("photo");
    expect(url.searchParams.get("per_page")).toBe(String(PER_PAGE));
    expect(url.searchParams.get("page")).toBe("2");
    expect(PER_PAGE).toBe(24);
  });

  it("asks the store nothing when the query is empty", async () => {
    const { calls, fetch } = answering([]);
    const adapter = createPixabayAdapter({ apiKey: KEY, fetch });
    const answer = await adapter.search({ kind: "material", query: "  ", facets: {}, page: 1 });
    expect(answer).toEqual({ assets: [], total: 0 });
    expect(calls).toEqual([]);
  });

  it("answers a panel page from one request", async () => {
    const { calls, fetch } = answering([[API, () => new Response(JSON.stringify(SEARCH))]]);
    const adapter = createPixabayAdapter({ apiKey: KEY, fetch });
    const answer = await adapter.search({ kind: "material", query: "concrete", facets: {}, page: 1 });
    expect(answer.assets).toHaveLength(2);
    expect(answer.total).toBe(500);
    expect(calls).toHaveLength(1);
  });

  it("draws a card that names the photographer and the licence", () => {
    const card = cardOf(rawOf(parseSearch(SEARCH).photos[0]!));
    expect(card.subtitle).toBe("by Alexas_Fotos · Pixabay Content License · 1280×853");
    expect(card.image).toBe(`/v1/assets/${FIRST}/preview.png`);
    expect(card.title).toBe("concrete, wall");
  });

  it("refuses a photo outside the editor's 64–4096 window before downloading it", () => {
    const photo = parseSearch(SEARCH).photos[0]!;
    expect(sizeRefusal(photo)).toBeNull();
    expect(sizeRefusal({ ...photo, width: 6000, height: 4000 })).toBe(
      "Pixabay's “concrete, wall” is 6000×4000 pixels; a material may be at most 4096 pixels a side, so it is not imported at full size.",
    );
    expect(sizeRefusal({ ...photo, width: 40, height: 30 })).toBe(
      "Pixabay's “concrete, wall” is 40×30 pixels; a material must be at least 64 pixels a side, so it is not imported.",
    );
  });

  it("imports the 1280 px file and draws the card from the 640 px one", async () => {
    const { calls, fetch } = answering([
      [API, () => new Response(JSON.stringify(SEARCH))],
      [FIRST_FILE, () => new Response(new Uint8Array(png(1280, 853)))],
      [FIRST_CARD, () => new Response(new Uint8Array(png(640, 427)))],
    ]);
    const adapter = createPixabayAdapter({ apiKey: KEY, fetch });
    expect(adapter.materialMaps).toBeUndefined();
    // The search fills the record cache, so the import and the card cost two more requests, not four.
    await adapter.search({ kind: "material", query: "concrete", facets: {}, page: 1 });
    const image = await adapter.material(FIRST);
    expect(image).toMatchObject({ format: "png", width: 1280, height: 853 });
    const preview = await adapter.preview!(FIRST);
    expect(preview).toMatchObject({ format: "png", width: 640, height: 427 });
    expect(calls.map((call) => call.url)).toEqual([searchUrl("concrete", 1, KEY), FIRST_FILE, FIRST_CARD]);
    // The key is in the search URL and nowhere else: a file or a card requests nothing but bytes.
    expect(calls[0]!.url).toContain(KEY);
    expect(calls.slice(1).every((call) => !call.url.includes(KEY))).toBe(true);
    expect(calls[0]!.headers["user-agent"]).toContain("PenteractPixabayMaterials");
  });

  it("refuses a file over the library's ceiling with its own byte count", async () => {
    const { fetch } = answering([
      [API, () => new Response(JSON.stringify(SEARCH))],
      [FIRST_FILE, () => new Response(new Uint8Array(MAX_IMAGE_BYTES + 1))],
    ]);
    const adapter = createPixabayAdapter({ apiKey: KEY, fetch });
    await expect(adapter.material(FIRST)).rejects.toThrow(
      `Pixabay's file for “concrete, wall” is ${MAX_IMAGE_BYTES + 1} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image (base64 adds a third).`,
    );
  });

  it("turns the store's plain-text 400 into a sentence naming the setting", async () => {
    const body = "[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).";
    const { calls, fetch } = answering([[API, () => new Response(body, { status: 400 })]]);
    const adapter = createPixabayAdapter({ apiKey: KEY, fetch });
    await expect(adapter.search({ kind: "material", query: "concrete", facets: {}, page: 1 })).rejects.toThrow(
      /Pixabay refused “concrete” page 1 because the relay's key is missing or not valid: \[ERROR 400\] Invalid or missing API key .* Set PIXABAY_API_KEY on the relay and search again\./,
    );
    // A refusal is not retried: asking again cannot fix a key and would spend the quota twice.
    expect(calls).toHaveLength(1);
  });

  it("turns a spent hourly quota into a sentence, and does not retry it", async () => {
    const { calls, fetch } = answering([[API, () => new Response("[ERROR 429] API rate limit exceeded", { status: 429 })]]);
    const adapter = createPixabayAdapter({ apiKey: KEY, fetch });
    await expect(adapter.search({ kind: "material", query: "concrete", facets: {}, page: 1 })).rejects.toThrow(
      /key's hourly limit is spent/,
    );
    expect(calls).toHaveLength(1);
  });

  it("reads one record by id, and answers “no such photo” for an empty page", async () => {
    const { calls, fetch } = answering([[API, () => new Response(JSON.stringify({ total: 1, totalHits: 1, hits: [SEARCH.hits[0]] }))]]);
    const adapter = createPixabayAdapter({ apiKey: KEY, fetch });
    const record = await adapter.detail(FIRST);
    expect(record).toMatchObject({ id: FIRST, kind: "material", licence: LICENCE });
    expect(new URL(calls[0]!.url).searchParams.get("id")).toBe(FIRST);
    expect(recordUrl(FIRST, KEY)).toContain("id=1591168");

    const empty = answering([[API, () => new Response(JSON.stringify({ total: 0, totalHits: 0, hits: [] }))]]);
    const none = createPixabayAdapter({ apiKey: KEY, fetch: empty.fetch });
    await expect(none.detail("nothing")).rejects.toThrow("Pixabay has no photo “nothing”.");
  });

  it("serves the key tag the relay draws, and has no skies", async () => {
    const adapter = createPixabayAdapter({ apiKey: KEY });
    expect(adapter.keyTag).toBe("operator's key");
    await expect(adapter.sky(FIRST)).rejects.toThrow(
      "Pixabay publishes photographs, not sky panoramas, so there is no sky to import.",
    );
  });
});
