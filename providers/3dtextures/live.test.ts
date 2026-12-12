/**
 * PH13 — 3DTextures.me, live, because this store is read at runtime and nothing else checks it.
 *
 * `adapter.test.ts` runs against answers recorded on 2026-12-08, which is right for testing this adapter's logic. But the
 * relay reads the store live, so a REST answer that changes shape — or a Drive folder that is made private — breaks the
 * shipped plugin before any offline test notices. This file is the tripwire: skipped unless asked for, so `npm test`
 * stays offline.
 *
 *   THREEDTEXTURES_LIVE=1 npx vitest run --root . providers/3dtextures/live.test.ts
 *
 * It asserts the four things the adapter relies on: the posts answer with a real total, a post's folder listed keyless,
 * a colour map downloaded as image bytes from one entry, and the category list still carrying the slugs the panel offers.
 */
import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  create3dtexturesAdapter,
  folderIn,
  MAX_IMAGE_BYTES,
  parseListing,
  parsePost,
  POSTS,
  POST_FIELDS,
  USER_AGENT,
} from "./adapter.js";

const LIVE = process.env.THREEDTEXTURES_LIVE === "1";

const get = (url: string, accept = "application/json") =>
  fetch(url, { headers: { "user-agent": USER_AGENT, accept } });

describe.skipIf(!LIVE)("3DTextures.me, live", () => {
  it("answers its posts, with a total and a folder link", async () => {
    const response = await get(`${POSTS}?search=wood&per_page=2&_fields=${POST_FIELDS}`);
    expect(response.status).toBe(200);
    expect(Number(response.headers.get("x-wp-total"))).toBeGreaterThan(100);
    const rows = (await response.json()) as unknown[];
    const post = parsePost(rows[0]);
    expect(post).not.toBeNull();
    expect(post!.folder).toMatch(/^[A-Za-z0-9_-]{20,}$/);
  }, 60_000);

  it("lists that folder keyless, and downloads its colour map", async () => {
    const rows = (await (await get(`${POSTS}?search=wood&per_page=1&_fields=${POST_FIELDS}`)).json()) as unknown[];
    const post = parsePost(rows[0])!;
    const listing = await get(`https://drive.google.com/embeddedfolderview?id=${post.folder}`, "text/html");
    expect(listing.status).toBe(200);
    const entries = parseListing(await listing.text());
    expect(entries.length).toBeGreaterThan(3);
    const adapter = create3dtexturesAdapter();
    const colour = await adapter.material(post.id);
    expect(["png", "jpeg", "webp"]).toContain(colour.format);
    expect(colour.bytes.byteLength).toBeLessThan(MAX_IMAGE_BYTES);
    expect(colour.width).toBeGreaterThanOrEqual(64);
    expect(colour.width).toBeLessThanOrEqual(4096);
  }, 180_000);

  it("still offers the categories the panel names", async () => {
    const response = await get(`${CATEGORIES}?per_page=100&_fields=slug`);
    expect(response.status).toBe(200);
    const slugs = ((await response.json()) as { slug: string }[]).map((row) => row.slug);
    for (const slug of ["metal", "tiles", "wood", "stone", "fabric"]) expect(slugs).toContain(slug);
  }, 60_000);

  it("finds a folder in a page that has one", () => {
    expect(folderIn('<a href="https://drive.google.com/drive/folders/abcDEF1234567890xyz">')).toBe("abcDEF1234567890xyz");
  });
});
