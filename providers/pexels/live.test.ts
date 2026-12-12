import { describe, expect, it } from "vitest";
import { createPexelsAdapter } from "./adapter.js";

/**
 * PH18 — Pexels, live, and opt-in twice: it needs a key **and** the flag.
 *
 * It exists because `fixtures/search-concrete.json` is the store's *documented* shape, not a measured answer: no key can be
 * issued while Pexels' key desk is shut. The first person with an old key runs
 *
 *   PEXELS_LIVE=1 PEXELS_API_KEY=… npx vitest run --root . providers/pexels/live.test.ts
 *
 * and this file turns each documented fact into a measured one. It is skipped everywhere else.
 */
const KEY = process.env.PEXELS_API_KEY ?? "";
const LIVE = process.env.PEXELS_LIVE === "1" && KEY.length > 0;

describe.skipIf(!LIVE)("PH18 Pexels live", () => {
  it("returns photos for a search, with the documented fields", async () => {
    const adapter = createPexelsAdapter({ apiKey: KEY });
    const answer = await adapter.search({ query: "concrete", page: 1 });
    expect(answer.assets.length).toBeGreaterThan(0);
    expect(answer.total).toBeGreaterThan(0);
    const first = answer.assets[0]!;
    expect(String(first.id)).toMatch(/^\d+$/);
    expect(String(first.creator ?? "").length).toBeGreaterThan(0);
  });

  it("opens one photo by id and serves its file and its card image", async () => {
    const adapter = createPexelsAdapter({ apiKey: KEY });
    const found = await adapter.search({ query: "concrete", page: 1 });
    const id = String(found.assets[0]!.id);
    const detail = await adapter.detail(id);
    expect(String(detail.id)).toBe(id);
    const material = await adapter.material(id);
    expect(material.bytes.byteLength).toBeGreaterThan(0);
    const preview = await adapter.preview(id);
    expect(preview.width).toBeGreaterThan(0);
  });
});
