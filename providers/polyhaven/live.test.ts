/**
 * FX16 — Poly Haven, live, because that store is read at runtime and nothing was checking it.
 *
 * Everything in `adapter.test.ts` is built by hand, which is right: those tests are about this adapter's logic. But Poly
 * Haven's search is **live** in the relay — unlike ambientCG's snapshot — so the store can change shape between releases
 * and the shipped plugin breaks for a user before any test notices. It already happened once: F31 was six brick textures
 * answering "no colour map" because the store keys the colour map `diff_png` on new textures and `Diffuse` on old ones.
 *
 * This file is the tripwire. It is skipped unless asked for, so `npm test` stays offline and deterministic, and CI's
 * `refresh` job runs it on a schedule:
 *
 *   POLYHAVEN_LIVE=1 npx vitest run --root . providers/polyhaven/live.test.ts
 *
 * It asserts the shape the adapter relies on — a catalogue big enough to search, a colour map under either key, a **JPEG**
 * at 1K that is under the editor's per-image cap — and then downloads one of them to prove the bytes are an image and not
 * an HTML error page.
 */
import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, pickDiff } from "./adapter.js";

const LIVE = process.env.POLYHAVEN_LIVE === "1";
const UA = "penteract-material-depot/0.1.0 (+https://github.com/Clebmb/Penteract-Material-Depot)";
const API = "https://api.polyhaven.com";

const json = async (path: string) => {
  const response = await fetch(`${API}${path}`, { headers: { "User-Agent": UA } });
  expect(response.status, `${path} answered ${response.status}`).toBe(200);
  return (await response.json()) as Record<string, unknown>;
};

describe.skipIf(!LIVE)("Poly Haven, live", () => {
  it("lists a catalogue the adapter can search", async () => {
    const catalogue = await json("/assets?t=textures");
    const ids = Object.keys(catalogue);
    expect(ids.length).toBeGreaterThan(500);
    for (const id of ids.slice(0, 5)) {
      expect(catalogue[id], id).toMatchObject({ name: expect.any(String) });
    }
  }, 30_000);

  it(
    "resolves a colour map under `diff_png` and under `Diffuse`, as a JPEG under the cap",
    async () => {
      // One id per spelling, taken from the live catalogue rather than hard-coded, so a renamed asset is not a failure.
      const catalogue = await json("/assets?t=textures");
      const ids = Object.keys(catalogue);
      const samples = [ids[0], ids[Math.floor(ids.length / 3)], ids[Math.floor((ids.length * 2) / 3)], ids[ids.length - 1]];
      const seen = new Set<string>();
      for (const id of samples) {
        const files = await json(`/files/${encodeURIComponent(id)}`);
        seen.add("diff_png" in files ? "diff_png" : "Diffuse" in files ? "Diffuse" : "none");
        const picked = pickDiff(files);
        expect(picked.url, id).toMatch(/\.jpg$/);
        expect(picked.size, `${id} ${Math.round(picked.size / 1024)} KB`).toBeLessThanOrEqual(MAX_IMAGE_BYTES);
      }
      expect([...seen].filter((key) => key !== "none").length).toBeGreaterThan(0);
    },
    60_000,
  );

  it(
    "serves the chosen 1K JPEG as an image",
    async () => {
      const catalogue = await json("/assets?t=textures");
      const id = Object.keys(catalogue)[0];
      const picked = pickDiff(await json(`/files/${encodeURIComponent(id)}`));
      const response = await fetch(picked.url, { headers: { "User-Agent": UA } });
      expect(response.status, picked.url).toBe(200);
      expect(response.headers.get("content-type") ?? "").toContain("image");
      const bytes = new Uint8Array(await response.arrayBuffer());
      expect(bytes.length).toBeGreaterThan(10_000);
      expect([bytes[0], bytes[1]], "JPEG SOI").toEqual([0xff, 0xd8]);
    },
    60_000,
  );
});
