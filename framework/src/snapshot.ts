/**
 * FX07 — search over a built catalogue, so a panel's query never touches the store.
 *
 * A snapshot is a list of records the builder already mapped: id, title, the store's category and the raw card. Searching
 * it is deliberately dumb — words are ANDed against the title, the id and the category, a facet must match exactly, and
 * the order is the catalogue's own. No ranking, because the editor's own broker (`src/plugins/federation.ts`) is what
 * fuses several stores' orders and it should not be second-guessed here.
 */
import type { ProviderKind, RawAsset, SearchAnswer, SearchInput } from "./types.js";

/** One catalogue row. `raw` is the store's record as the adapter mapped it, so a hit can be answered without a request. */
export interface SnapshotRecord {
  readonly id: string;
  readonly title: string;
  readonly kind: ProviderKind;
  /** The store's own category, for the facet. */
  readonly category: string;
  /** The store's map set (`color`, `normal`, `roughness`…), for the `maps` facet. */
  readonly maps?: readonly string[];
  /** ISO release date, for `sort=latest`; a record without one sorts last. */
  readonly releasedAt?: string;
  /** The store's own download count, for `sort=popular`. */
  readonly popularity?: number;
  readonly raw: RawAsset;
}

export interface SnapshotSearch {
  (input: SearchInput): SearchAnswer;
  readonly count: (kind: ProviderKind) => number;
}

/**
 * U7: per-value counts for the two facets the panel offers, over the text-matching set and before their own filter, so
 * choosing “Rock” does not empty every other category out of a fused shelf's picker. Keys are the values the panel
 * sends, which is what `readServiceCounts` hands to `federatedFacets`.
 */
function facetCounts(records: readonly SnapshotRecord[]): Readonly<Record<string, Readonly<Record<string, number>>>> {
  const category: Record<string, number> = {};
  const maps: Record<string, number> = {};
  for (const record of records) {
    if (record.category) category[record.category] = (category[record.category] ?? 0) + 1;
    for (const map of record.maps ?? []) maps[map] = (maps[map] ?? 0) + 1;
  }
  return { category, maps };
}

const words = (query: string): readonly string[] =>
  query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0);

export function createSnapshotSearch(records: readonly SnapshotRecord[], pageSize = 24): SnapshotSearch {
  const byKind = new Map<ProviderKind, SnapshotRecord[]>();
  for (const record of records) {
    const list = byKind.get(record.kind) ?? [];
    list.push(record);
    byKind.set(record.kind, list);
  }

  const search = ((input: SearchInput): SearchAnswer => {
    const asked = words(input.query);
    const category = input.facets["category"];
    const map = input.facets["maps"];
    const sort = input.facets["sort"];
    // `filter` already copies, so sorting below never reorders the catalogue itself.
    const matching = (byKind.get(input.kind) ?? []).filter((record) => {
      if (!asked.length) return true;
      const haystack = `${record.title} ${record.id} ${record.category}`.toLowerCase();
      return asked.every((word) => haystack.includes(word));
    });
    const hits = matching.filter(
      (record) => (!category || record.category === category) && (!map || (record.maps ?? []).includes(map)),
    );
    if (sort === "latest") hits.sort((a, b) => (b.releasedAt ?? "").localeCompare(a.releasedAt ?? ""));
    else if (sort === "popular") hits.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    const from = (Math.max(1, input.page) - 1) * pageSize;
    return {
      assets: hits.slice(from, from + pageSize).map((record) => record.raw),
      total: hits.length,
      // U7: the counts a fused shelf's picker shows. They are taken before this facet's own filter, so a chosen
      // category does not zero every other category out of the rail — the usual faceting rule.
      facets: facetCounts(matching),
    };
  }) as SnapshotSearch;

  return Object.assign(search, { count: (kind: ProviderKind): number => (byKind.get(kind) ?? []).length });
}
