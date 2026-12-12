import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  API,
  cardOf,
  createPexelsAdapter,
  LICENCE,
  MAX_IMAGE_BYTES,
  parsePhoto,
  parseSearch,
  PER_PAGE,
  photoUrl,
  rawOf,
  refusalOf,
  searchUrl,
  sizeRefusal,
} from "./adapter.js";

/**
 * PH18 — Pexels, read from the documented shape.
 *
 * No key can be issued (`pexels.com/api`: "New API key issuance is currently paused and cannot be requested"), so
 * `fixtures/search-concrete.json` is the store's **documented** answer and says so in its own `_note`. `live.test.ts` is what
 * will correct it on the first real key. Everything asserted here is either the document's promise or this adapter's own
 * rule; the key-in-a-header fact is checked on the stub's recorded headers.
 */

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const SEARCH = fixture("search-concrete.json");

const FIRST = "2880507";
const FIRST_FILE = "https://images.pexels.com/photos/2880507/pexels-photo-2880507.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=1880";
const FIRST_CARD = "https://images.pexels.com/photos/2880507/pexels-photo-2880507.jpeg?auto=compress&cs=tinysrgb&h=350";
const KEY = "pexels-test-key";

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

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const answering = (routes: readonly (readonly [string, (init?: RequestInit) => Response])[]) => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const route = routes.find(([prefix]) => url.startsWith(prefix));
    if (!route) throw new Error(`no fixture for ${url}`);
    return route[1](init);
  };
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
};

describe("PH18 Pexels adapter", () => {
  it("reads the documented answer, and says the licence is Pexels' own", () => {
    const answer = parseSearch(SEARCH);
    expect(answer.total).toBe(8000);
    expect(answer.photos).toHaveLength(2);
    expect(answer.photos[0]).toMatchObject({
      id: FIRST,
      title: "Brown wooden surface",
      creator: "Lisa from Pexels",
      width: 4000,
      height: 6000,
      fileUrl: FIRST_FILE,
      cardUrl: FIRST_CARD,
    });
    expect(LICENCE).toBe("Pexels License");
  });

  it("puts the key in no URL, and asks the documented page size", () => {
    const search = new URL(searchUrl("concrete wall", 2));
    expect(search.origin + search.pathname).toBe(`${API}/v1/search`);
    expect(search.searchParams.get("query")).toBe("concrete wall");
    expect(search.searchParams.get("per_page")).toBe(String(PER_PAGE));
    expect(search.searchParams.get("page")).toBe("2");
    // The key is a header, so not even the function that builds the URL takes it.
    expect(new URL(searchUrl("concrete", 1)).searchParams.has("key")).toBe(false);
    expect(photoUrl("12 3")).toBe(`${API}/v1/photos/12%203`);
  });

  it("credits the photographer on the card, as the guidelines ask", () => {
    const card = cardOf(rawOf(parsePhoto(SEARCH.photos[0])!));
    expect(card.id).toBe(FIRST);
    expect(card.title).toBe("Brown wooden surface");
    expect(card.subtitle).toContain("Photo by Lisa from Pexels");
    expect(card.subtitle).toContain("Pexels License");
    expect(card.image).toBe(`/v1/assets/${FIRST}/preview.png`);
    expect(card.subtitle.length).toBeLessThanOrEqual(120);
  });

  it("drops a row that has no id or no image, rather than drawing a broken card", () => {
    expect(parsePhoto({ id: 1, src: {} })).toBeNull();
    expect(parsePhoto({ id: 1, src: { medium: FIRST_CARD } })).toBeNull();
    expect(parseSearch({ photos: [{ id: 2 }, { id: 3, src: { medium: FIRST_CARD, large2x: FIRST_FILE } }] }).photos).toHaveLength(1);
  });

  it("refuses a photograph too small to be a material, and never one for being large", () => {
    expect(sizeRefusal({ ...parsePhoto(SEARCH.photos[0])!, width: 40, height: 30 })).toContain("at least 64 pixels");
    // A 6000 px original is fine: `large2x` is what is served, and it is ~1880 px.
    expect(sizeRefusal(parsePhoto(SEARCH.photos[0])!)).toBeNull();
  });

  it("turns the store's 401 into a sentence naming the setting", () => {
    const sentence = refusalOf(401, '{"error":"OAuth2 authentication failed"}', "the search");
    expect(sentence).toContain("PEXELS_API_KEY");
    expect(sentence).toContain("OAuth2 authentication failed");
    // The relay's own missing-key sentence ("Nothing was sent") is `relay.test.ts`; this is the store answering with a bad key.
    expect(sentence).toContain("missing or not valid");
  });

  it("searches, opens one photo by its own route, and sends the key as a header", async () => {
    const stub = answering([
      [`${API}/v1/search`, () => json(SEARCH)],
      [`${API}/v1/photos/${FIRST}`, () => json(SEARCH.photos[0])],
      ["https://images.pexels.com/", () => new Response(png(64, 64), { status: 200, headers: { "content-type": "image/png" } })],
    ]);
    const adapter = createPexelsAdapter({ apiKey: KEY, fetch: stub.fetch });

    const found = await adapter.search({ query: "concrete", page: 1 });
    expect(found.total).toBe(8000);
    expect(found.assets).toHaveLength(2);
    expect(stub.calls[0]!.headers["authorization"]).toBe(KEY);

    const detail = await adapter.detail(FIRST);
    expect(detail.title).toBe("Brown wooden surface");
    const photo = await adapter.material(FIRST);
    expect(photo).toMatchObject({ format: "png", width: 64, height: 64 });
    expect(stub.calls.some((call) => call.url === FIRST_FILE)).toBe(true);
    const preview = await adapter.preview(FIRST);
    expect(preview.width).toBe(64);
    expect(stub.calls.some((call) => call.url === FIRST_CARD)).toBe(true);
  });

  it("asks the store nothing for an empty query, and refuses a file over the envelope by its own bytes", async () => {
    const stub = answering([
      [`${API}/v1/photos/${FIRST}`, () => json(SEARCH.photos[0])],
      [
        "https://images.pexels.com/",
        () =>
          new Response(new Uint8Array(MAX_IMAGE_BYTES + 1), { status: 200, headers: { "content-type": "image/jpeg" } }),
      ],
    ]);
    const adapter = createPexelsAdapter({ apiKey: KEY, fetch: stub.fetch });
    expect(await adapter.search({ query: "   ", page: 1 })).toEqual({ assets: [], total: 0 });
    expect(stub.calls).toHaveLength(0);
    await expect(adapter.material(FIRST)).rejects.toThrow(`${MAX_IMAGE_BYTES + 1} bytes`);
  });

  it("does not retry a refusal, because a key that was refused will be refused again", async () => {
    const calls: string[] = [];
    const fetch = async (input: string | URL | Request) => {
      calls.push(String(input));
      return json({ error: "OAuth2 authentication failed" }, 401);
    };
    const adapter = createPexelsAdapter({ apiKey: "wrong", fetch: fetch as unknown as typeof globalThis.fetch });
    await expect(adapter.search({ query: "concrete", page: 1 })).rejects.toThrow("PEXELS_API_KEY");
    expect(calls).toHaveLength(1);
  });

  it("has no sky to import, and says so", async () => {
    const adapter = createPexelsAdapter({ apiKey: KEY, fetch: (async () => json({})) as unknown as typeof globalThis.fetch });
    await expect(adapter.sky("1")).rejects.toThrow("photographs, not sky panoramas");
  });
});
