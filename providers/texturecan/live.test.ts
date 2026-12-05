/**
 * PH11 — TextureCan, live, because this store is read at runtime and nothing else checks it.
 *
 * `adapter.test.ts` runs against pages recorded on 2026-12-03, which is right for testing this adapter's logic. But the
 * relay reads the store live, so a page that changes shape breaks the shipped plugin before any offline test notices —
 * Poly Haven's F31 was exactly that. This file is the tripwire: skipped unless asked for, so `npm test` stays offline.
 *
 *   TEXTURECAN_LIVE=1 npx vitest run --root . providers/texturecan/live.test.ts
 *
 * It asserts the three things the adapter relies on: a search page with rows, a detail page with a 1K zip link, and a
 * set archive that really contains `_color_` and `_normal_opengl_` — then reads the colour map out of it.
 */
import { describe, expect, it } from "vitest";
import { lastPage, parseDetail, parseListing, zipFor } from "./adapter.js";
import { readZipEntry } from "./unzip.js";

const LIVE = process.env.TEXTURECAN_LIVE === "1";
const UA = "PenteractTextureCanMaterials/0.1 (+https://penteract.example/plugins/texturecan)";

const page = async (path: string): Promise<string> => {
  const response = await fetch(`https://www.texturecan.com${path}`, {
    headers: { "user-agent": UA, accept: "text/html" },
  });
  expect(response.status, path).toBe(200);
  return response.text();
};

describe.skipIf(!LIVE)("TextureCan, live", () => {
  it("answers a search with rows and pages", async () => {
    const html = await page("/search/brick/");
    const rows = parseListing(html);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows[0]!.id).toMatch(/^\d+$/);
    expect(rows[0]!.title.length).toBeGreaterThan(3);
    expect(lastPage(html)).toBeGreaterThanOrEqual(1);
  }, 60_000);

  it("carries a 1K set that holds the colour map and the OpenGL normal", async () => {
    const rows = parseListing(await page("/search/paper/"));
    const chosen = rows[0]!;
    const detail = parseDetail(await page(`/details/${chosen.id}/`), chosen.id);
    const zip = zipFor(detail, "1K");
    const response = await fetch(`https://www.texturecan.com${zip.path}`, { headers: { "user-agent": UA } });
    expect(response.status, zip.path).toBe(200);
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(bytes.byteLength).toBeLessThan(8 * 1024 * 1024);
    const colour = await readZipEntry(bytes, "_color_");
    // The store names every set's maps the same way, whatever the texture: colour, roughness, AO, two normals.
    expect(colour.path).toMatch(/_color_/);
    expect(colour.bytes.byteLength).toBeGreaterThan(1_000);
    expect([colour.bytes[0], colour.bytes[1]], "JPEG SOI").toEqual([0xff, 0xd8]);
    const normal = await readZipEntry(bytes, "_normal_opengl_");
    expect(normal.path).toMatch(/_normal_opengl_/);
  }, 120_000);
});
