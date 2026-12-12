/**
 * FX06 — ambientCG's adapter: the store's own vocabulary, and nothing else.
 *
 * Measured against the live store (2026-12-01): 2,047 materials and 440 HDRIs on `/api/v3/assets`, no CORS, and a
 * downloadable ZIP per resolution on a CORS-open CDN. The adapter therefore never asks the browser for anything: the
 * editor's contract is answered from the catalogue (search), the API (detail) and the ZIP (images).
 *
 * Three store facts shaped this file:
 *
 * 1. **There is no `category` field.** The API filters by `category` but never returns it, so a category comes from the
 *    asset id's longest matching prefix against `/api/v3/categories` — and the builder proves that derivation against
 *    the store's own per-category counts rather than trusting it.
 * 2. **A download is a 10.1 MB ZIP** holding one 1.44 MB `_Color.jpg`. The framework reads the member by range, so an
 *    image costs ~1.5 MB and three requests instead of 10.1 MB and one.
 * 3. **The CDN link is a tokenised redirect** off a stable `ambientcg.com/get?file=…` handle. The resolved link is
 *    cached for ten minutes and re-resolved on a 403, so an expired token is never served twice.
 */
import { createCache, createLimiter, withRetry } from "../../framework/src/catalogue.js";
import { checkMaterialImage, checkSkyImage, readImageHeader } from "../../framework/src/image.js";
import type {
  NormalisedImage,
  ProviderAdapter,
  ProviderCard,
  ProviderFacetValue,
  ProviderKind,
  RawAsset,
  SearchAnswer,
  SearchInput,
} from "../../framework/src/types.js";
// The one type in that module which is also a value: a route answers 404 rather than 502 with it.
import { ProviderNotFound } from "../../framework/src/types.js";
import { fetchZipMember, ZipError, type RemoteZipMember } from "../../framework/src/zip.js";
import { CATEGORIES } from "./categories.js";
import providerFile from "./provider.json";

export const API = "https://ambientcg.com/api/v3/assets";
export const CATEGORIES_URL = "https://ambientcg.com/api/v3/categories";
export const GET = "https://ambientcg.com/get";

/** The editor's page size (`services.ts`: 24). A store page must match it or paging drifts. */
export const PAGE_SIZE = 24;

/** `type` is included so an id's kind is never guessed from its spelling. */
// `releaseDate` and `downloadStatistics` are what make the `sort` facet honest: “latest” and “popular” are the store's
// own numbers, not an invented ranking. `downloads` (the file list) and `downloadStatistics` (the counters) differ.
export const INCLUDE = "type,title,tags,maps,downloads,thumbnails,releaseDate,downloadStatistics";

export const USER_AGENT = "PenteractAmbientCGMaterials/0.1 (+https://penteract.example/plugins/ambientcg)";

const TYPE_OF: Readonly<Record<ProviderKind, "material" | "hdri">> = { material: "material", sky: "hdri" };

/** A tokenised CDN link outlives a few minutes of use; ten is short enough to outlive nothing it must not. */
const RESOLVE_TTL_MS = 10 * 60_000;

/** Statuses that mean “this link is dead”, not “this store is down”: the adapter re-resolves and tries once more. */
const STALE = new Set([401, 403, 404, 410]);

export interface StoreDownload {
  readonly attributes: string;
  readonly extension: string;
  readonly url: string;
  readonly size: number;
}

export interface StoreAsset {
  readonly id: string;
  readonly title?: string;
  readonly type?: string;
  readonly tags?: readonly string[];
  readonly maps?: readonly string[];
  readonly downloads?: readonly StoreDownload[];
  readonly thumbnails?: Readonly<Record<string, string>>;
  readonly releaseDate?: string;
  readonly downloadStatistics?: { readonly total?: number };
  /** PH09: the asset's physical width and height in centimetres, as every search row publishes them. */
  readonly dimensionX?: number;
  readonly dimensionY?: number;
}

/**
 * A catalogue row, as `build.ts` writes it. It is deliberately smaller than the store's record: what a panel can draw,
 * the resolutions a panel imports, and the licence — nothing else.
 */
export interface CatalogueRecord {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly licence: "CC0-1.0";
  readonly maps: readonly string[];
  readonly preview: string;
  readonly downloads: Readonly<Record<string, { readonly url: string; readonly size: number }>>;
  /** The store's release date, `YYYY-MM-DD`, for `sort=latest`. */
  readonly releasedAt: string;
  /** The store's own total download count, for `sort=popular`. */
  readonly popularity: number;
  /** PH09: the measured scale in metres (`dimensionX / 100`); absent in a catalogue built before U11. */
  readonly tileUnits?: number;
}

/** A catalogue row as the contract's raw asset, so a snapshot answer and a live answer are the same shape. */
export function recordToRaw(record: CatalogueRecord, kind: ProviderKind): RawAsset {
  return {
    id: record.id,
    title: record.title,
    kind,
    type: TYPE_OF[kind],
    category: record.category,
    maps: record.maps,
    tags: [],
    downloads: Object.entries(record.downloads).map(([attributes, download]) => ({
      attributes,
      extension: "zip",
      url: download.url,
      size: download.size,
    })),
    preview: record.preview,
    ...(record.tileUnits === undefined ? {} : { tileUnits: record.tileUnits }),
  };
}

export interface AmbientCgOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly api?: string;
  readonly requestsPerSecond?: number;
}

/** What a card can carry, and nothing else — `services.ts` refuses a link on a host the plugin does not declare. */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const downloadsOf = (value: unknown): readonly StoreDownload[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const url = text(entry["url"]);
    const attributes = text(entry["attributes"]);
    const size = Number(entry["size"]);
    if (!url || !attributes || !Number.isFinite(size)) return [];
    return [{ attributes, extension: text(entry["extension"]), url, size }];
  });
};

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];

/** One API record, as the adapter and the builder both want it. */
export function parseAsset(raw: unknown): StoreAsset | null {
  if (!isRecord(raw)) return null;
  const id = text(raw["id"]);
  if (!id) return null;
  const thumbnails = isRecord(raw["thumbnails"])
    ? Object.fromEntries(
        Object.entries(raw["thumbnails"]).flatMap(([key, url]) => (typeof url === "string" ? [[key, url]] : [])),
      )
    : {};
  const downloads = downloadsOf(raw["downloads"]);
  const statistics = isRecord(raw["downloadStatistics"]) ? raw["downloadStatistics"] : undefined;
  const centimetres = (value: unknown): number | undefined =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
  const dimensionX = centimetres(raw["dimensionX"]);
  const dimensionY = centimetres(raw["dimensionY"]);
  return {
    id,
    ...(text(raw["title"]) ? { title: text(raw["title"]) } : {}),
    ...(text(raw["type"]) ? { type: text(raw["type"]) } : {}),
    tags: strings(raw["tags"]),
    maps: strings(raw["maps"]),
    ...(downloads.length ? { downloads } : {}),
    ...(Object.keys(thumbnails).length ? { thumbnails } : {}),
    ...(text(raw["releaseDate"]) ? { releaseDate: text(raw["releaseDate"]) } : {}),
    ...(statistics && Number.isFinite(Number(statistics["total"]))
      ? { downloadStatistics: { total: Number(statistics["total"]) } }
      : {}),
    ...(dimensionX === undefined ? {} : { dimensionX }),
    ...(dimensionY === undefined ? {} : { dimensionY }),
  };
}

const roundUnits = (value: number): number => Math.round(value * 100) / 100;

/**
 * PH09/U11: the physical size ambientCG publishes on every search row, as the editor's tile size.
 *
 * `dimensionX` is in centimetres and the site prints the same number in metres (“ca. 1.7 m” for `Carpet016`'s 170),
 * so the metre value is exact to two decimals — never a rounded guess. A row with no size, or one outside the editor's
 * 0.25–64 range, carries none and the descriptor's single value stays in force.
 */
export function tileUnitsOf(asset: StoreAsset): number | undefined {
  if (asset.dimensionX === undefined) return undefined;
  const metres = roundUnits(asset.dimensionX / 100);
  return metres >= 0.25 && metres <= 64 ? metres : undefined;
}

/**
 * The store's category for an id, by its longest matching prefix. `Bricks113A` is a Brick, `PavingStones036` is a
 * PavingStone and not a Stone — which is exactly why the match is longest-first and not first-hit.
 */
export function categoryOf(id: string, kind: ProviderKind): string | undefined {
  const type = TYPE_OF[kind];
  let found: string | undefined;
  for (const category of CATEGORIES) {
    if (category.type !== type) continue;
    if (!id.startsWith(category.id)) continue;
    if (found === undefined || category.id.length > found.length) found = category.id;
  }
  return found;
}

/** The category values this adapter will pass to the store, from the one declaration in `provider.json`. */
export const CATEGORY_VALUES: ReadonlySet<string> = new Set(
  (providerFile.facets?.category ?? []).map((choice) => choice.value),
);

/** A query the store understands, built from the editor's page, the panel's filter and this adapter's own rules. */
export function searchUrl(input: SearchInput, api = API): string {
  const url = new URL(api);
  url.searchParams.set("type", TYPE_OF[input.kind]);
  if (input.query.trim()) url.searchParams.set("q", input.query.trim());
  const category = input.facets["category"];
  if (category && CATEGORY_VALUES.has(category)) url.searchParams.set("category", category);
  // The panel offers two orders and both are the store's own (`latest` = releaseDate, `popular` = downloads). The
  // `maps` facet is answered by the snapshot; the store's API has no map filter, so it is not sent.
  const sort = input.facets["sort"];
  url.searchParams.set("sort", sort === "latest" || sort === "popular" ? sort : "popular");
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("offset", String((Math.max(1, input.page) - 1) * PAGE_SIZE));
  url.searchParams.set("include", INCLUDE);
  return url.toString();
}

/** The one-page answer, as the framework's contract wants it: raw records plus the store's own total. */
export function parseSearch(payload: unknown, kind: ProviderKind): SearchAnswer {
  if (!isRecord(payload)) return { assets: [], total: 0 };
  const assets = Array.isArray(payload["assets"])
    ? payload["assets"].flatMap((entry) => {
        const asset = parseAsset(entry);
        return asset ? [rawOf(asset, kind)] : [];
      })
    : [];
  const total = Number(payload["totalResults"]);
  return { assets, total: Number.isFinite(total) ? total : assets.length };
}

/** What the relay and the builder pass around between mapping steps. */
export function rawOf(asset: StoreAsset, kind: ProviderKind): RawAsset {
  return {
    id: asset.id,
    title: asset.title ?? asset.id,
    kind,
    type: asset.type ?? TYPE_OF[kind],
    category: categoryOf(asset.id, kind) ?? "",
    maps: asset.maps ?? [],
    tags: asset.tags ?? [],
    downloads: asset.downloads ?? [],
    preview: asset.thumbnails?.["512-PNG"] ?? asset.thumbnails?.["256-PNG"] ?? "",
    // PH09: a card's own scale wins over the descriptor's, so a 1.7 m carpet paints at 1.7.
    ...(tileUnitsOf(asset) === undefined ? {} : { tileUnits: tileUnitsOf(asset) }),
  };
}

/**
 * The resolution a panel imports.
 *
 * Materials take the 1K JPG archive: it is the smallest one that carries the colour map (1.44 MB of a 10.1 MB ZIP).
 * Skies take the 2K archive, because it already holds a tone-mapped **2048×1024** panorama at 1.14 MB (measured, of a
 * 9.15 MB ZIP) — exactly the size FX07 wants to serve, so no tone-mapping operator runs anywhere in this pipeline.
 * Before FX06 the 1K archive was assumed to be the only tone-mapped one; it is 1024×512, half the width.
 */
export function pickDownload(
  downloads: readonly StoreDownload[] | undefined,
  kind: ProviderKind,
  size?: string,
): StoreDownload {
  const available = downloads ?? [];
  // FX14: a requested 2K is answered from the 2K archive or refused by name — never served as the 1K file, which would
  // make the selector lie. No size keeps the single-archive order FX06 measured.
  const sized = (size ?? "").toUpperCase();
  const order =
    kind === "material"
      ? sized === "2K"
        ? ["2K-JPG", "2K-PNG", "2K"]
        : ["1K-JPG", "1K-PNG", "1K", "2K-JPG", "2K-PNG", "2K"]
      : ["2K", "1K", "2K-HDR", "1K-HDR"];
  for (const wanted of order) {
    const found = available.find((download) => download.attributes.toUpperCase() === wanted);
    if (found) return found;
  }
  if (sized === "2K")
    throw new Error(
      `ambientCG lists no 2K archive for this asset (it lists ${available.map((download) => download.attributes).join(", ") || "none"}).`,
    );
  const any = available.find((download) => download.attributes.toUpperCase().startsWith("1K"));
  if (any) return any;
  throw new Error(
    `ambientCG lists no 1K archive for this asset (it lists ${available.map((download) => download.attributes).join(", ") || "none"}).`,
  );
}

/** The member a kind needs. `_SQ_` is the site's square preview, and the bare `<id>.png` is a thumbnail — both are refused by name rather than picked by accident. */
export function memberMatcher(kind: ProviderKind): (name: string) => boolean {
  return kind === "material"
    ? (name) => /_color\.(jpg|jpeg|png)$/i.test(name) && !/_sq_/i.test(name)
    : (name) => /_tonemapped\.(jpg|jpeg|png)$/i.test(name) && !/_sq_/i.test(name);
}

/** The token the CDN puts in the link's path: `…/Fabric087_PbQRcKaT/Fabric087_1K-JPG.zip`. */
export function tokenOf(url: string): string {
  const parts = new URL(url).pathname.split("/").filter(Boolean);
  const owner = parts[parts.length - 2] ?? "";
  return owner.includes("_") ? (owner.split("_").pop() ?? "") : "";
}

/** A card, drawn from the store's own record. Every link points at the relay, because the editor refuses any other host. */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const category = text(raw["category"]);
  const maps = strings(raw["maps"]);
  // A card has five fields and no licence or size field, so the facts a person needs before importing ride in the
  // subtitle: what it is, that it is CC0, and which resolution class the import downloads (`1K` for the material's
  // colour map, `2K` for the sky panorama). The exact pixels are named by the import notice once the bytes are read.
  const resolution = text(raw["kind"]) === "sky" ? "2K" : "1K";
  const units = typeof raw["tileUnits"] === "number" && Number.isFinite(raw["tileUnits"]) ? roundUnits(raw["tileUnits"]) : undefined;
  return {
    id,
    title: text(raw.title) || id,
    subtitle: `${category || "ambientCG"} · CC0 · ${resolution}`,
    ...(units === undefined ? {} : { tileUnits: units }),
    // The editor refuses a card link on a host the plugin does not declare (`services.ts`), so every card image is a
    // path on the relay; the grid draws the 256 px preview, not the 1.4 MB colour map.
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
    ...(maps.length ? { tags: maps.slice(0, 6) } : {}),
  };
}

export interface AmbientCgAdapter extends ProviderAdapter {
  /** The store's own category for an id, by longest prefix; `undefined` when the id carries none. */
  categoryOf(id: string, kind: ProviderKind): string | undefined;
}

export function createAmbientCgAdapter(options: AmbientCgOptions = {}): AmbientCgAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const api = options.api ?? API;
  const limit = createLimiter(options.requestsPerSecond ?? 1, now);
  const details = createCache<StoreAsset>(128);
  const resolved = createCache<{ url: string; token: string; at: number }>(64);

  const json = async (url: string): Promise<unknown> => {
    await limit();
    return withRetry(
      async () => {
        const response = await send(url, {
          headers: { "user-agent": USER_AGENT, accept: "application/json" },
          redirect: "follow",
        });
        if (!response.ok) throw new Error(`ambientCG answered ${response.status} for ${new URL(url).pathname}.`);
        return (await response.json()) as unknown;
      },
      { retries: 2, backoffMs: 1000 },
    );
  };

  const detail = async (id: string): Promise<StoreAsset> => {
    const cached = details.get(id);
    if (cached) return cached;
    const payload = await json(`${api}?id=${encodeURIComponent(id)}&include=${INCLUDE}`);
    const first = isRecord(payload) && Array.isArray(payload["assets"]) ? payload["assets"][0] : undefined;
    const asset = parseAsset(first);
    if (!asset) throw new ProviderNotFound(`ambientCG has no asset “${id}”.`);
    return details.set(id, asset);
  };

  const memberFor = async (download: StoreDownload, kind: ProviderKind): Promise<RemoteZipMember> => {
    const cached = resolved.get(download.url);
    const target = cached && now() - cached.at < RESOLVE_TTL_MS ? cached.url : download.url;
    const remember = (member: RemoteZipMember): RemoteZipMember => {
      resolved.set(download.url, { url: member.resolvedUrl, token: tokenOf(member.resolvedUrl), at: now() });
      return member;
    };
    try {
      return remember(await fetchZipMember(target, memberMatcher(kind), { fetch: send }));
    } catch (error) {
      // A cached token can expire between two requests. Re-resolve the stable `get?file=` handle and try once more;
      // anything else is the store's problem and belongs to the caller as a sentence.
      if (!(error instanceof ZipError) || target === download.url || !STALE.has(error.status ?? 0)) throw error;
      resolved.set(download.url, { url: download.url, token: "", at: 0 });
      return remember(await fetchZipMember(download.url, memberMatcher(kind), { fetch: send }));
    }
  };

  /**
   * The card's own image: the store's 256 px PNG (measured 136,946 B for Fabric087, of a 579,867 B 512 px one). No
   * encoder runs — the relay refuses a card image on any other host (F13), and this is small enough to draw in a grid.
   */
  const preview = async (id: string): Promise<NormalisedImage> => {
    const asset = await detail(id);
    const url = asset.thumbnails?.["256-PNG"] ?? asset.thumbnails?.["512-PNG"];
    if (!url) throw new Error(`ambientCG has no thumbnail for “${id}”.`);
    await limit();
    const response = await send(url, { headers: { "user-agent": USER_AGENT } });
    if (!response.ok) throw new Error(`ambientCG answered ${response.status} for the thumbnail of “${id}”.`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const read = readImageHeader(bytes);
    if (!read.ok) throw new Error(read.message);
    return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
  };

  const image = async (id: string, kind: ProviderKind, size?: string): Promise<NormalisedImage> => {
    const asset = await detail(id);
    const download = pickDownload(asset.downloads, kind, size);
    const member = await memberFor(download, kind);
    const read = readImageHeader(member.bytes);
    if (!read.ok) throw new Error(read.message);
    const shape = kind === "sky" ? checkSkyImage(read.header) : checkMaterialImage(read.header);
    if (!shape.ok) throw new Error(shape.message);
    return { bytes: member.bytes, format: read.header.format, width: read.header.width, height: read.header.height };
  };

  return {
    id: "ambientcg",
    label: providerFile.label,
    homepage: providerFile.homepage,
    licence: providerFile.licence,
    limits: { requestsPerSecond: 1, userAgent: USER_AGENT, retries: 3 },
    kinds: providerFile.kinds as readonly ProviderKind[],
    facets: (providerFile.facets ?? {}) as Readonly<Record<string, readonly ProviderFacetValue[]>>,
    // FX14: ambientCG publishes 1K and 2K archives for materials; both are the store's own colour map, no resampling.
    sizes: providerFile.sizes as readonly string[],

    async search(input) {
      return parseSearch(await json(searchUrl(input, api)), input.kind);
    },
    async detail(id) {
      const asset = await detail(id);
      return rawOf(asset, asset.type === "hdri" ? "sky" : "material");
    },
    mapAsset: cardOf,
    material: (id, size) => image(id, "material", size),
    sky: (id) => image(id, "sky"),
    preview,
    categoryOf,
  };
}

/** The adapter the relay uses: one request a second, no cache of its own beyond what the contract allows. */
export const ambientcg: ProviderAdapter = createAmbientCgAdapter();
