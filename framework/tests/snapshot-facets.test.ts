/**
 * FX08 — the snapshot answers the facets the panels now offer.
 *
 * `maps` is a membership test over the record's own map set, `sort` is the store's release date or download count, and
 * `category` is one facet covering both kinds (a material's `Bricks`, a sky's `NightSkyHDRI`) because the store's API
 * calls both of them `category` and a panel only ever lists its own kind's values.
 */
import { describe, expect, it } from "vitest";
import { createSnapshotSearch, type SnapshotRecord } from "../src/snapshot.js";
import type { RawAsset } from "../src/types.js";

const record = (
  id: string,
  category: string,
  maps: readonly string[],
  releasedAt: string,
  popularity: number,
  kind: "material" | "sky" = "material",
): SnapshotRecord => ({
  id,
  title: id.replace(/([A-Z])/g, " $1").trim(),
  kind,
  category,
  maps,
  releasedAt,
  popularity,
  raw: { id, title: id, kind, type: kind === "sky" ? "hdri" : "material", category, maps, tags: [], downloads: [] } as RawAsset,
});

const records: SnapshotRecord[] = [
  record("Bricks113A", "Bricks", ["color", "normal", "roughness"], "2024-01-10", 900),
  record("Bricks113B", "Bricks", ["color", "normal"], "2026-11-01", 100),
  record("Metal049A", "Metal", ["color", "normal", "metalness"], "2025-06-01", 5_000),
  record("Fabric087", "Fabric", ["color", "opacity"], "2026-11-25", 5_799),
  record("NightSkyHDRI011", "NightSkyHDRI", ["color"], "2026-11-17", 1_200, "sky"),
  record("DaySkyHDRI001A", "DaySkyHDRI", ["color"], "2023-02-02", 117_967, "sky"),
];

const ids = (answer: { assets: readonly RawAsset[] }): string[] => answer.assets.map((asset) => asset.id);

describe("FX08 snapshot facets", () => {
  const search = createSnapshotSearch(records, 3);

  it("keeps `category` exact for both kinds", () => {
    expect(ids(search({ kind: "material", query: "", facets: { category: "Bricks" }, page: 1 }))).toEqual([
      "Bricks113A",
      "Bricks113B",
    ]);
    expect(ids(search({ kind: "sky", query: "", facets: { category: "NightSkyHDRI" }, page: 1 }))).toEqual([
      "NightSkyHDRI011",
    ]);
    // A sky value asked of the materials catalogue matches nothing, rather than everything.
    expect(search({ kind: "material", query: "", facets: { category: "NightSkyHDRI" }, page: 1 }).total).toBe(0);
  });

  it("filters on membership of the map set", () => {
    expect(ids(search({ kind: "material", query: "", facets: { maps: "metalness" }, page: 1 }))).toEqual(["Metal049A"]);
    expect(search({ kind: "material", query: "", facets: { maps: "opacity" }, page: 1 }).total).toBe(1);
    expect(search({ kind: "material", query: "", facets: { maps: "scattering" }, page: 1 }).total).toBe(0);
    // `normal` is on two bricks, so the page size still paginates.
    expect(search({ kind: "material", query: "", facets: { maps: "normal" }, page: 2 }).total).toBe(3);
  });

  it("orders by the store's own date or count, without disturbing the catalogue", () => {
    expect(ids(search({ kind: "material", query: "", facets: { sort: "latest" }, page: 1 }))).toEqual([
      "Fabric087",
      "Bricks113B",
      "Metal049A",
    ]);
    expect(ids(search({ kind: "material", query: "", facets: { sort: "popular" }, page: 1 }))).toEqual([
      "Fabric087",
      "Metal049A",
      "Bricks113A",
    ]);
    // The unordered answer is still the catalogue's own order.
    expect(ids(search({ kind: "material", query: "", facets: {}, page: 1 }))).toEqual([
      "Bricks113A",
      "Bricks113B",
      "Metal049A",
    ]);
    expect(search.count("material")).toBe(4);
  });

  it("combines a facet with a query and a page", () => {
    expect(search({ kind: "material", query: "brick", facets: { category: "Bricks" }, page: 1 }).total).toBe(2);
    expect(search({ kind: "material", query: "brick", facets: { category: "Metal" }, page: 1 }).total).toBe(0);
    expect(
      ids(search({ kind: "material", query: "", facets: { maps: "normal", sort: "popular" }, page: 1 })),
    ).toEqual(["Metal049A", "Bricks113A", "Bricks113B"]);
  });
});
