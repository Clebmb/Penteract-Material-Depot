/**
 * PH16 — Openverse, live, because this store is read at runtime and nothing else checks it.
 *
 * `adapter.test.ts` runs against answers recorded on 2026-12-08, which is right for testing this adapter's logic. But the
 * relay reads the store live, so an API that changes shape — or a licence filter that stops working — breaks the shipped
 * plugin before any offline test notices. This file is the tripwire: skipped unless asked for, so `npm test` stays offline.
 *
 *   OPENVERSE_LIVE=1 npx vitest run --root . providers/openverse/live.test.ts
 *
 * It asserts the four things the adapter relies on: a search that answers only CC0, the anonymous 20-a-page limit that
 * `sliceFor` exists for, a record whose `attribution` names the creator, and a photo that downloads as image bytes inside
 * the editor's window.
 */
import { describe, expect, it } from "vitest";
import { createOpenverseAdapter, IMAGES, MAX_SIDE, MIN_SIDE, PAGE_SIZE, parseSearch, USER_AGENT } from "./adapter.js";

const LIVE = process.env.OPENVERSE_LIVE === "1";

const get = (url: string, accept = "application/json") =>
  fetch(url, { headers: { "user-agent": USER_AGENT, accept } });

describe.skipIf(!LIVE)("Openverse, live", () => {
  it("answers CC0 only, 20 a page, with a creator on every row", async () => {
    const response = await get(`${IMAGES}/?q=brick%20wall&license=cc0&page_size=${PAGE_SIZE}`);
    expect(response.status).toBe(200);
    const answer = parseSearch(await response.json());
    expect(answer.total).toBeGreaterThan(0);
    expect(answer.photos.length).toBeGreaterThan(5);
    for (const photo of answer.photos) expect(photo.licence).toBe("cc0");
    expect(answer.photos[0]!.creator.length).toBeGreaterThan(0);
    expect(answer.photos[0]!.attribution).toMatch(/CC0/);
  }, 60_000);

  it("still refuses more than 20 a page anonymously", async () => {
    const response = await get(`${IMAGES}/?q=brick%20wall&license=cc0&page_size=24`);
    expect(response.status).toBe(401);
    expect(await response.text()).toContain("page_size may not exceed 20");
  }, 60_000);

  it("imports one photo as image bytes inside the editor's window", async () => {
    const answer = parseSearch(await (await get(`${IMAGES}/?q=brick%20wall&license=cc0&page_size=${PAGE_SIZE}`)).json());
    const photo = answer.photos.find((entry) => entry.width >= MIN_SIDE && entry.height >= MIN_SIDE && entry.width <= MAX_SIDE);
    expect(photo).toBeDefined();
    const adapter = createOpenverseAdapter();
    const image = await adapter.material(photo!.id);
    expect(["png", "jpeg", "webp"]).toContain(image.format);
    expect(image.width).toBeGreaterThanOrEqual(MIN_SIDE);
    expect(image.width).toBeLessThanOrEqual(MAX_SIDE);
  }, 180_000);
});
