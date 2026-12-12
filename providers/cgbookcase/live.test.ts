/**
 * PH12 — cgbookcase, live, because this store is read at runtime and nothing else checks it.
 *
 * `adapter.test.ts` runs against answers recorded on 2026-12-05, which is right for testing this adapter's logic. But the
 * relay reads the store live, so a page that changes shape — or a CDN gate that tightens — breaks the shipped plugin
 * before any offline test notices. This file is the tripwire: skipped unless asked for, so `npm test` stays offline.
 *
 *   CGBOOKCASE_LIVE=1 npx vitest run --root . providers/cgbookcase/live.test.ts
 *
 * It asserts the four things the adapter relies on: a catalogue with hundreds of rows, a detail page that still carries
 * the size `<select>`, an archive name that still resolves, and an archive that really holds `_BaseColor` — fetched with
 * the one referer the volume host accepts.
 */
import { describe, expect, it } from "vitest";
import {
  archiveFor,
  archiveUrl,
  CATALOGUE_PATH,
  MAX_ARCHIVE_BYTES,
  ORIGIN,
  parseCatalogue,
  parseDetail,
  REFERER,
  slugOf,
  USER_AGENT,
} from "./adapter.js";
import { readSetEntry } from "./entry.js";

const LIVE = process.env.CGBOOKCASE_LIVE === "1";

const get = (url: string, accept: string, extra: Record<string, string> = {}) =>
  fetch(url, { headers: { "user-agent": USER_AGENT, accept, ...extra } });

describe.skipIf(!LIVE)("cgbookcase, live", () => {
  it("answers its catalogue", async () => {
    const response = await get(`${ORIGIN}${CATALOGUE_PATH}`, "application/json");
    expect(response.status).toBe(200);
    const records = parseCatalogue(await response.text());
    expect(records.length).toBeGreaterThan(500);
    expect(records[0]!.files.length).toBeGreaterThan(0);
  }, 60_000);

  it("still publishes the set the adapter names, behind the referer", async () => {
    const records = parseCatalogue(await (await get(`${ORIGIN}${CATALOGUE_PATH}`, "application/json")).text());
    const chosen = records.find((record) => record.title === "Birch Bark 01") ?? records[0]!;
    const page = await get(`${ORIGIN}/textures/${slugOf(chosen.title)}`, "text/html");
    expect(page.status, chosen.title).toBe(200);
    const detail = parseDetail(await page.text(), chosen.id);
    expect(detail.sizes).toContain("1K");
    const archive = archiveFor(detail, "1K");
    // Without the referer this answers 403; with it, the archive itself.
    const without = await get(archiveUrl(archive.name), "application/zip");
    expect(without.status).toBe(403);
    const answer = await get(archiveUrl(archive.name), "application/zip", { referer: REFERER });
    expect(answer.status).toBe(200);
    const bytes = new Uint8Array(await answer.arrayBuffer());
    expect(bytes.byteLength).toBeLessThan(MAX_ARCHIVE_BYTES);
    const colour = await readSetEntry(bytes, "_BaseColor");
    expect(colour.path).toMatch(/_BaseColor\.png$/);
    expect(colour.bytes.byteLength).toBeGreaterThan(1_000);
    expect([colour.bytes[0], colour.bytes[1], colour.bytes[2], colour.bytes[3]]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  }, 180_000);
});
