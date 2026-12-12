/**
 * PH17 — Pixabay, live, and opt-in twice: it needs a key **and** the flag.
 *
 * `adapter.test.ts` runs against the store's **documented** shape, because a probe without a key cannot see a `hits` array.
 * This file is the correction: the first run with a real key turns every assumption in that fixture into a measured fact,
 * or fails. It is skipped unless both `PIXABAY_LIVE=1` and `PIXABAY_API_KEY` are set, so `npm test` stays offline.
 *
 *   PIXABAY_LIVE=1 PIXABAY_API_KEY=… npx vitest run --root . providers/pixabay/live.test.ts
 *
 * It asserts what the adapter relies on and nothing more: one page of 24 is accepted, every row carries the fields a card
 * and an import need, the photographer is named, and the file downloads inside the editor's window.
 */
import { describe, expect, it } from "vitest";
import { API, createPixabayAdapter, MAX_SIDE, MIN_SIDE, parseSearch, PER_PAGE, USER_AGENT } from "./adapter.js";

const KEY = process.env.PIXABAY_API_KEY ?? "";
const LIVE = process.env.PIXABAY_LIVE === "1" && KEY.length > 0;

const get = (url: string, accept = "application/json") => fetch(url, { headers: { "user-agent": USER_AGENT, accept } });

describe.skipIf(!LIVE)("Pixabay, live", () => {
  it("accepts one page of 24 and names a photographer on every row", async () => {
    const url = `${API}?key=${encodeURIComponent(KEY)}&q=concrete&image_type=photo&per_page=${PER_PAGE}&page=1`;
    const response = await get(url);
    // A wrong key is a 400 with a plain-text sentence, so this prints the store's own words instead of “expected 200”.
    const body = await response.text();
    expect(response.status, body.slice(0, 200)).toBe(200);
    const answer = parseSearch(JSON.parse(body));
    expect(answer.total).toBeGreaterThan(0);
    expect(answer.photos.length).toBeGreaterThan(5);
    for (const photo of answer.photos) {
      expect(photo.fileUrl).toMatch(/^https:\/\//);
      expect(photo.cardUrl).toMatch(/^https:\/\//);
      expect(photo.creator.length).toBeGreaterThan(0);
      expect(photo.width).toBeGreaterThan(0);
    }
  }, 60_000);

  it("is not CORS-open, which is why the relay exists", async () => {
    const response = await fetch(`${API}?key=${encodeURIComponent(KEY)}&q=concrete&per_page=3`, {
      headers: { origin: "http://127.0.0.1:5173", "user-agent": USER_AGENT },
    });
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  }, 60_000);

  it("imports one photo as image bytes inside the editor's window", async () => {
    const url = `${API}?key=${encodeURIComponent(KEY)}&q=concrete&image_type=photo&per_page=${PER_PAGE}&page=1`;
    const answer = parseSearch(await (await get(url)).json());
    const photo = answer.photos.find((entry) => entry.width >= MIN_SIDE && entry.height >= MIN_SIDE && entry.width <= MAX_SIDE);
    expect(photo).toBeDefined();
    const adapter = createPixabayAdapter({ apiKey: KEY });
    const image = await adapter.material(photo!.id);
    expect(["png", "jpeg", "webp"]).toContain(image.format);
    expect(image.width).toBeGreaterThanOrEqual(MIN_SIDE);
    expect(image.width).toBeLessThanOrEqual(MAX_SIDE);
  }, 180_000);
});
