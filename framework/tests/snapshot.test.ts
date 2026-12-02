/**
 * FX07 — the snapshot search, offline.
 *
 * The relay answers a panel's query from the catalogue, so these are the only rules between a user's words and a page
 * of cards: words ANDed against title, id and category; a facet that must match exactly; the catalogue's own order.
 */
import { describe, expect, it } from "vitest";
import { createSnapshotSearch, type SnapshotRecord } from "../src/snapshot.js";
import type { RawAsset } from "../src/types.js";

const record = (
  id: string,
  title: string,
  category: string,
  kind: "material" | "sky" = "material",
): SnapshotRecord => ({
  id,
  title,
  kind,
  category,
  raw: { id, title, kind, type: kind === "sky" ? "hdri" : "material", category, maps: ["color"], tags: [], downloads: [] } as RawAsset,
});

const records: SnapshotRecord[] = [
  record("Bricks113A", "Bricks 113A", "Bricks"),
  record("Bricks113B", "Bricks 113B", "Bricks"),
  record("Rock023", "Rock 023", "Rock"),
  record("WoodFloor001", "Wood Floor 001", "WoodFloor"),
  record("DaySkyHDRI029A", "Day Sky HDRI 029A", "DaySkyHDRI", "sky"),
];

describe("FX07 snapshot search", () => {
  const search = createSnapshotSearch(records, 2);

  it("counts each kind separately", () => {
    expect(search.count("material")).toBe(4);
    expect(search.count("sky")).toBe(1);
  });

  it("ands the words of a query against title, id and category", () => {
    expect(search({ kind: "material", query: "bricks 113a", facets: {}, page: 1 }).total).toBe(1);
    expect(search({ kind: "material", query: "brick", facets: {}, page: 1 }).total).toBe(2);
    expect(search({ kind: "material", query: "brick granite", facets: {}, page: 1 }).total).toBe(0);
    expect(search({ kind: "material", query: "woodfloor", facets: {}, page: 1 }).total).toBe(1);
  });

  it("keeps the kinds apart", () => {
    expect(search({ kind: "sky", query: "brick", facets: {}, page: 1 }).total).toBe(0);
    expect(search({ kind: "sky", query: "sky", facets: {}, page: 1 }).total).toBe(1);
  });

  it("narrows on a facet exactly, and pages at the editor's size", () => {
    const bricks = search({ kind: "material", query: "", facets: { category: "Bricks" }, page: 1 });
    expect(bricks.total).toBe(2);
    expect(bricks.assets.map((asset) => asset.id)).toEqual(["Bricks113A", "Bricks113B"]);
    const second = search({ kind: "material", query: "", facets: {}, page: 2 });
    expect(second.total).toBe(4);
    expect(second.assets.map((asset) => asset.id)).toEqual(["Rock023", "WoodFloor001"]);
    expect(search({ kind: "material", query: "", facets: {}, page: 9 }).assets).toEqual([]);
  });

  it("matches nothing for a facet the store never declared", () => {
    expect(search({ kind: "material", query: "", facets: { category: "nope" }, page: 1 }).total).toBe(0);
  });
});
