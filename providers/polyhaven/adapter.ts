/**
 * FX12 — Poly Haven's adapter: the second store, and the proof that a store is an adapter.
 *
 * Measured against the live store (2026-12-01). Poly Haven's public API is CORS-open (`access-control-allow-origin: *`)
 * and needs no key, which is why this adapter can be simpler than ambientCG's: there is no ZIP to range-read and no
 * tokenised redirect to re-resolve.
 *
 * Three store facts shaped this file:
 *
 * 1. **There is no search endpoint.** `GET /assets?t=textures` returns the whole catalogue — 874 textures in 860,103 B (2026-12-02)
 *    (1,000 HDRIs in 1,079,732 B) — with `name`, `tags`, `categories`, `category`, `download_count` and
 *    `date_published` on every row. So the search is an index over that catalogue, cached for ten minutes, and the
 *    filters are answered here rather than by the store. The framework's contract does not say where a store's search
 *    runs, only that it answers `SearchInput`.
 * 2. **`t=materials` is a 400.** The type is `textures` (`GET /types` → `["hdris","textures","models"]`), which is why
 *    the kind map below is the first thing in the file.
 * 3. **A texture's colour map is a plain CDN file**, not an archive: `GET /files/<id>` lists `diff_png` by resolution and
 *    the 1K JPEG is 787,261 B for `church_bricks_02`. One request for the file list, one for the bytes.
 *
 * Skies are **not** offered, and that is a measurement rather than a preference: every Poly Haven HDRI is a 16,384×8,192
 * to 30,000 px panorama whose only tone-mapped JPEG is full resolution — 20.91 MB for `studio_small_09`, 21.1 MB for
 * `aarfontein_dawn`, and 4.98 MB for the smallest of the two HDRIs that fit the editor's width cap (`lot_01`). The editor
 * reads a sky at most 8,192 px wide as a data URL of at most 4,000,000 characters (`environment.ts`
 * `MAX_SKY_IMAGE_CHARS`), so **no** Poly Haven sky can be imported without a downscaling proxy. `sky()` exists only to
 * say so.
 */
import { createCache, createLimiter, withRetry } from "../../framework/src/catalogue.js";
import { checkMaterialImage, readImageHeader } from "../../framework/src/image.js";
import type {
  MaterialMapChannel,
  NormalisedImage,
  ProviderAdapter,
  ProviderCard,
  ProviderFacetValue,
  ProviderKind,
  RawAsset,
  SearchAnswer,
  SearchInput,
} from "../../framework/src/types.js";
import { ProviderNotFound } from "../../framework/src/types.js";
import providerFile from "./provider.json";

export const API = "https://api.polyhaven.com";
export const ASSETS = `${API}/assets`;
export const FILES = `${API}/files`;

/** The editor's page size (`services.ts`: 24). A store page must match it or paging drifts. */
export const PAGE_SIZE = 24;

/** `/assets?t=…` is the whole catalogue, so it is cached rather than asked per keystroke. */
const CATALOGUE_TTL_MS = 10 * 60_000;

/**
 * FX14/F30 — the material library stores the *data URL*, capped at 4,000,000 characters (`MATERIAL_TEXTURE_MAX_CHARS`),
 * so base64's third leaves this much for the JPEG: floor((4,000,000 - 23) * 3 / 4). Poly Haven lists each file's size in
 * `/files/<id>`, so a colour map over the cap is refused here — before a byte is fetched — with its own size in the
 * sentence, which is what lets 2K be offered at all (2 of 6 measured textures fit it).
 */
export const MAX_IMAGE_BYTES = 2_999_982;

export const USER_AGENT = "PenteractPolyHavenMaterials/0.1 (+https://penteract.example/plugins/polyhaven)";

const TYPE_OF: Readonly<Record<ProviderKind, "textures" | "hdris">> = { material: "textures", sky: "hdris" };

export interface StoreRecord {
  readonly id: string;
  readonly name: string;
  readonly tags: readonly string[];
  readonly categories: readonly string[];
  /** The store's own path, `Stone/Rock & Cliffs/Rough Rock Faces`. */
  readonly category: string;
  readonly published: number;
  readonly popularity: number;
  readonly preview: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];

/** One catalogue row, as this adapter wants it. A row without an id or a name is not a texture. */
export function parseRecord(key: string, raw: unknown): StoreRecord | null {
  if (!isRecord(raw)) return null;
  const id = text(key);
  const name = text(raw["name"]);
  if (!id || !name) return null;
  return {
    id,
    name,
    tags: strings(raw["tags"]),
    categories: strings(raw["categories"]),
    category: text(raw["category"]),
    published: Number(raw["date_published"]) || 0,
    popularity: Number(raw["download_count"]) || 0,
    preview: text(raw["thumbnail_url"]),
  };
}

/** The whole catalogue, keyed and ordered by nothing: search sorts what it returns. */
export function parseCatalogue(payload: unknown): readonly StoreRecord[] {
  if (!isRecord(payload)) return [];
  return Object.entries(payload).flatMap(([key, raw]) => {
    const record = parseRecord(key, raw);
    return record ? [record] : [];
  });
}

/** The top of the store's path: `Stone/Rock & Cliffs/…` is a Stone. The panel offers these twelve. */
export function topCategory(category: string): string {
  return category.split("/")[0]!.trim();
}

/**
 * The name a facet value stands for: `Brick & Block` → `brick-block`. The editor accepts only letters, digits, `_`, `.`
 * and `-` in a filter choice value, and Poly Haven's categories are written for people, so the panel filters by slug.
 */
export function categoryValue(category: string): string {
  return category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The words a query is matched by: lowercase, punctuation dropped, so “brick & block” finds the category. */
export function terms(query: string): readonly string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length > 1);
}

/** A row matches when every term appears in its id, name, tags or categories. */
export function matches(record: StoreRecord, words: readonly string[]): boolean {
  if (!words.length) return true;
  const haystack = [record.id.replace(/_/g, " "), record.name, record.tags.join(" "), record.categories.join(" ")]
    .join(" ")
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}

/** The values this adapter will filter by, from the one declaration in `provider.json`. */
export const CATEGORY_VALUES: ReadonlySet<string> = new Set(
  (providerFile.facets?.category ?? []).map((choice) => choice.value),
);

/** Ordered, filtered, paged — the answer the framework's contract wants. */
export function searchCatalogue(records: readonly StoreRecord[], input: SearchInput): SearchAnswer {
  const words = terms(input.query);
  const category = input.facets["category"];
  const matching = records.filter((record) => matches(record, words));
  const filtered = matching.filter(
    (record) => !category || !CATEGORY_VALUES.has(category) || categoryValue(topCategory(record.category)) === category,
  );
  const sort = input.facets["sort"];
  const ordered = [...filtered].sort((a, b) =>
    sort === "latest"
      ? b.published - a.published || a.id.localeCompare(b.id)
      : b.popularity - a.popularity || a.id.localeCompare(b.id),
  );
  const start = (Math.max(1, input.page) - 1) * PAGE_SIZE;
  // PL14.02: counts for the values this adapter filters by, over the text-matching set and before this facet's own
  // filter — so choosing “Stone” does not empty every other category out of the merged picker. Keyed by the slug the
  // panel sends (`brick-block`), which is what `readServiceCounts` hands to `federatedFacets`.
  const counts: Record<string, number> = {};
  for (const record of matching) {
    const value = categoryValue(topCategory(record.category));
    if (!CATEGORY_VALUES.has(value)) continue;
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return {
    assets: ordered.slice(start, start + PAGE_SIZE).map((record) => rawOf(record, input.kind)),
    total: ordered.length,
    facets: { category: counts },
  };
}

/** A catalogue row as the contract's raw asset. */
export function rawOf(record: StoreRecord, kind: ProviderKind): RawAsset {
  return {
    id: record.id,
    title: record.name,
    kind,
    category: topCategory(record.category),
    tags: record.tags,
    releasedAt: new Date(record.published * 1000).toISOString().slice(0, 10),
    popularity: record.popularity,
    preview: record.preview,
  };
}

/**
 * A card, drawn from the store's own record. Every link points at the relay: the editor refuses a card image on any
 * other host, and the store's thumbnail is on `cdn.polyhaven.com`.
 */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const category = text(raw["category"]);
  const releasedAt = text(raw["releasedAt"]);
  const tags = strings(raw["tags"]);
  // The card has five fields and no licence field, so the facts a person needs ride in the subtitle: what it is, that it
  // is CC0, and the year the store published it.
  return {
    id,
    title: text(raw.title) || id,
    subtitle: `${category || "Poly Haven"} · CC0 · ${releasedAt.slice(0, 4) || "1K"}`,
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
    ...(tags.length ? { tags: tags.slice(0, 6) } : {}),
  };
}

/**
 * The keys Poly Haven uses for a colour map: `diff_png` on textures listed recently and `Diffuse` on the older ones, both
 * a map of resolutions, each with `jpg`/`png`/`exr`. F31: the adapter knew only the first spelling, so every older
 * texture answered “no colour map” (measured 2026-12-02: `red_brick`, `stone_brick_wall_001`, `red_bricks_04`,
 * `brick_wall_006`, `factory_brick` and `medieval_red_brick` all fail that way, while `church_bricks_02` works).
 */
const COLOUR_MAP_KEYS = ["diff_png", "Diffuse"] as const;

/** The colour map a material import downloads, at 1K unless 2K was asked for, as a JPEG. */
export function pickDiff(files: unknown, requested?: string): { url: string; size: number } {
  if (!isRecord(files)) throw new Error("Poly Haven listed no files for this texture.");
  const colourKey = COLOUR_MAP_KEYS.find((key) => isRecord(files[key]));
  const diff = colourKey ? files[colourKey] : undefined;
  if (!isRecord(diff)) throw new Error("Poly Haven lists no colour map (`diff_png` or `Diffuse`) for this texture.");
  // FX14: `2K` asks for the 2K JPEG; the 1K file is not served in its place, because the panel's selector said 2K.
  const order = /^2k$/i.test(requested ?? "") ? ["2k", "1k"] : ["1k", "2k"];
  const sizes = order.filter((size) => isRecord(diff[size]));
  if (/^2k$/i.test(requested ?? "") && !sizes.includes("2k"))
    throw new Error("Poly Haven lists no 2K colour map for this texture, so a 2K import cannot be honoured.");
  for (const size of sizes) {
    const entry = diff[size] as Record<string, unknown>;
    const jpg = entry["jpg"];
    if (!isRecord(jpg)) continue;
    const url = text(jpg["url"]);
    const bytes = Number(jpg["size"]);
    if (!url) continue;
    if (Number.isFinite(bytes) && bytes > MAX_IMAGE_BYTES)
      throw new Error(
        `Poly Haven's ${size.toUpperCase()} colour map for this texture is ${Math.round(bytes / 1024)} KB; the material library stores at most ${Math.round(MAX_IMAGE_BYTES / 1024)} KB per image (base64 adds a third), so ` +
          (size === "1k" ? "this texture cannot be imported at any size." : "import the 1K size instead."),
      );
    return { url, size: Number.isFinite(bytes) ? bytes : 0 };
  }
  throw new Error("Poly Haven lists no 1K or 2K JPEG colour map for this texture.");
}

/**
 * PH03: the map each channel comes from, and what a refusal calls it. `nor_gl` is the glTF/OpenGL tangent space the
 * renderer draws with; `nor_dx` is DirectX and is never served. `Rough` and `AO` are the unpacked maps: the packed `arm`
 * and `rough_ao` publish no channel order, so using them would be a guess (F36).
 */
const MAP_KEYS: Readonly<Record<MaterialMapChannel, readonly string[]>> = Object.freeze({
  normalMap: ["nor_gl"],
  roughnessMap: ["Rough"],
  aoMap: ["AO"],
});

const MAP_LABEL: Readonly<Record<MaterialMapChannel, string>> = Object.freeze({
  normalMap: "normal map",
  roughnessMap: "roughness map",
  aoMap: "ambient occlusion map",
});

/** One extra map at 1K unless 2K was asked for, as a JPEG, refused by name when the store has none or it is too large. */
export function pickMap(
  files: unknown,
  channel: MaterialMapChannel,
  requested?: string,
): { url: string; size: number } {
  if (!isRecord(files)) throw new Error("Poly Haven listed no files for this texture.");
  const label = MAP_LABEL[channel];
  const keys = MAP_KEYS[channel] ?? [];
  const key = keys.find((entry) => isRecord(files[entry]));
  const map = key ? files[key] : undefined;
  if (!isRecord(map))
    throw new Error(`Poly Haven lists no ${label} (${keys.map((entry) => `“${entry}”`).join(" or ")}) for this texture, so this texture has no ${label} to import.`);
  const order = /^2k$/i.test(requested ?? "") ? ["2k", "1k"] : ["1k", "2k"];
  const sizes = order.filter((size) => isRecord(map[size]));
  if (/^2k$/i.test(requested ?? "") && !sizes.includes("2k"))
    throw new Error(`Poly Haven lists no 2K ${label} for this texture, so a 2K import cannot be honoured.`);
  for (const size of sizes) {
    const entry = map[size] as Record<string, unknown>;
    const jpg = entry["jpg"];
    if (!isRecord(jpg)) continue;
    const url = text(jpg["url"]);
    const bytes = Number(jpg["size"]);
    if (!url) continue;
    if (Number.isFinite(bytes) && bytes > MAX_IMAGE_BYTES)
      throw new Error(
        `Poly Haven's ${size.toUpperCase()} ${label} for this texture is ${Math.round(bytes / 1024)} KB; the material library stores at most ${Math.round(MAX_IMAGE_BYTES / 1024)} KB per image (base64 adds a third), so ` +
          (size === "1k" ? `this texture cannot be imported with its ${label}.` : `import the 1K ${label} instead.`),
      );
    return { url, size: Number.isFinite(bytes) ? bytes : 0 };
  }
  throw new Error(`Poly Haven lists no 1K or 2K JPEG ${label} for this texture.`);
}

export interface PolyHavenOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly api?: string;
  readonly requestsPerSecond?: number;
}

export function createPolyHavenAdapter(options: PolyHavenOptions = {}): ProviderAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const api = options.api ?? API;
  // The store publishes no rate limit; two requests a second is this adapter's own promise, not the store's.
  const limit = createLimiter(options.requestsPerSecond ?? 2, now);
  const catalogues = createCache<{ at: number; records: readonly StoreRecord[] }>(2);
  const files = createCache<unknown>(64);

  const json = async (url: string): Promise<unknown> => {
    await limit();
    return withRetry(
      async () => {
        const response = await send(url, { headers: { "user-agent": USER_AGENT, accept: "application/json" } });
        if (!response.ok) throw new Error(`Poly Haven answered ${response.status} for ${new URL(url).pathname}.`);
        return (await response.json()) as unknown;
      },
      { retries: 2, backoffMs: 1000 },
    );
  };

  const catalogue = async (kind: ProviderKind): Promise<readonly StoreRecord[]> => {
    const cached = catalogues.get(kind);
    if (cached && now() - cached.at < CATALOGUE_TTL_MS) return cached.records;
    const payload = await json(`${api}/assets?t=${TYPE_OF[kind]}`);
    const records = parseCatalogue(payload);
    if (!records.length) throw new Error("Poly Haven answered with an empty catalogue.");
    catalogues.set(kind, { at: now(), records });
    return records;
  };

  const find = async (id: string, kind: ProviderKind): Promise<StoreRecord> => {
    const record = (await catalogue(kind)).find((entry) => entry.id === id);
    if (!record) throw new ProviderNotFound(`Poly Haven has no texture “${id}”.`);
    return record;
  };

  const filesOf = async (id: string): Promise<unknown> => {
    const cached = files.get(id);
    if (cached !== undefined) return cached;
    return files.set(id, await json(`${api}/files/${encodeURIComponent(id)}`));
  };

  const download = async (url: string, what: string): Promise<Uint8Array> => {
    await limit();
    const response = await send(url, { headers: { "user-agent": USER_AGENT } });
    if (!response.ok) throw new Error(`Poly Haven answered ${response.status} for ${what}.`);
    return new Uint8Array(await response.arrayBuffer());
  };

  /** The card's own image: the store's 256 px WebP thumbnail (a few kilobytes), not a 769 KB colour map. */
  const preview = async (id: string): Promise<NormalisedImage> => {
    const record = await find(id, "material");
    if (!record.preview) throw new Error(`Poly Haven has no thumbnail for “${id}”.`);
    const bytes = await download(record.preview, `the thumbnail of “${id}”`);
    const read = readImageHeader(bytes);
    if (!read.ok) throw new Error(read.message);
    return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
  };

  const material = async (id: string, size?: string): Promise<NormalisedImage> => {
    await find(id, "material");
    const diff = pickDiff(await filesOf(id), size);
    const bytes = await download(diff.url, `the colour map of “${id}”`);
    const read = readImageHeader(bytes);
    if (!read.ok) throw new Error(read.message);
    const shape = checkMaterialImage(read.header);
    if (!shape.ok) throw new Error(shape.message);
    return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
  };

  /** PH03: one extra map, proved the way the colour map is (bytes, header, the material image caps). */
  const materialMap = async (
    id: string,
    channel: MaterialMapChannel,
    size?: string,
  ): Promise<NormalisedImage> => {
    await find(id, "material");
    const map = pickMap(await filesOf(id), channel, size);
    const bytes = await download(map.url, `the ${MAP_LABEL[channel]} of “${id}”`);
    const read = readImageHeader(bytes);
    if (!read.ok) throw new Error(read.message);
    const shape = checkMaterialImage(read.header);
    if (!shape.ok) throw new Error(shape.message);
    return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
  };

  return {
    id: "polyhaven",
    label: providerFile.label,
    homepage: providerFile.homepage,
    licence: providerFile.licence,
    limits: { requestsPerSecond: 2, userAgent: USER_AGENT, retries: 2 },
    kinds: providerFile.kinds as readonly ProviderKind[],
    facets: (providerFile.facets ?? {}) as Readonly<Record<string, readonly ProviderFacetValue[]>>,
    // FX14: the store publishes `diff_png` at 1k and 2k; the 1K file is 787,261 B and the 2K one is usually 2–4 MB.
    sizes: providerFile.sizes as readonly string[],
    // PH03: `/files/<id>` lists `nor_gl`, `Rough` and `AO` beside the colour map, so a texture is a set.
    materialMaps: (providerFile.materialMaps ?? []) as readonly MaterialMapChannel[],
    materialMap,

    async search(input) {
      return searchCatalogue(await catalogue(input.kind), input);
    },
    async detail(id) {
      return rawOf(await find(id, "material"), "material");
    },
    mapAsset: cardOf,
    material: (id, size) => material(id, size),
    /**
     * No Poly Haven sky fits the editor: the smallest tone-mapped panorama of the two HDRIs inside its 8,192 px width cap
     * is 4.98 MB (`lot_01`), against a 4,000,000-character data URL. Refused by measurement, not by policy.
     */
    async sky(id) {
      throw new Error(
        `Poly Haven's tone-mapped panorama for “${id}” is full resolution (16,384×8,192 or wider) and several megabytes; the editor reads a sky at most 8,192 px wide and 4,000,000 characters, so this store offers textures only.`,
      );
    },
    preview,
  };
}

/** The adapter the relay uses. */
export const polyhaven: ProviderAdapter = createPolyHavenAdapter();
