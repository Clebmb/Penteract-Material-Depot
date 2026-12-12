/**
 * PH12 — cgbookcase's adapter: the fourth store, and the second that ships a set as one archive.
 *
 * Every fact below was measured on 2026-12-05 and recorded in `providers/cgbookcase/fixtures/TRANSPORT.md`:
 *
 * 1. **The catalogue is one keyless JSON answer.** `GET /api/textures` → 200 `application/octet-stream`, 231,380 B,
 *    582 records with `id`, `title`, `tags`, `queries`, `categories` and `files` — the map list itself, so a set is
 *    described before anything is downloaded.
 * 2. **The set is an archive on a different host.** `GET /textures/{slug}` carries a size `<select>` and one
 *    `thanks?t={archive}` anchor; the route chunk that page loads clicks
 *    `https://cgbookcase-volume.b-cdn.net/t/{archive}` after 3.3 s.
 * 3. **That host wants a referer, and only `https://www.cgbookcase.com/`.** No referer, `Origin` alone, the bare
 *    `cgbookcase.com` origin and `http://` all answer 403. A referer is not a credential: this adapter runs in the relay
 *    and sets it, which is why the store is relay-only (the editor's own fetcher sends no headers at all).
 * 4. **`_MR_` lives in the archive's name, never in its entries.** `BlackTiles07_MR_1K.zip` holds
 *    `BlackTiles07_1K_BaseColor.png` … so the archive's name is taken from the page and the entries are matched by their
 *    own fragments. `BlackTiles07_1K.zip` (without `_MR_`) is a 404.
 * 5. **Not every set is square.** 512×1024 and 1024×1024 were both measured, so nothing here assumes a size; the
 *    framework's own 64–4096 px check is the only one applied.
 * 6. **1K fits and 2K usually does not.** 1K archives measured 1,341,831 B – 8,763,846 B (the last is over the
 *    8,388,608-byte cap and is refused by name), while a 2K archive of Birch Bark 01 is 10,878,462 B.
 *
 * Skies are not offered: this is a texture store, and `sky()` says so rather than pretending.
 */
import { createCache, createLimiter, withRetry } from "../../framework/src/catalogue.js";
import { checkMaterialImage, readImageHeader } from "../../framework/src/image.js";
import type {
  MaterialMapChannel,
  NormalisedArchive,
  NormalisedImage,
  ProviderAdapter,
  ProviderArchive,
  ProviderCard,
  ProviderFacetValue,
  ProviderKind,
  RawAsset,
  SearchAnswer,
  SearchInput,
} from "../../framework/src/types.js";
import { ProviderNotFound } from "../../framework/src/types.js";
import { readSetEntry } from "./entry.js";
import providerFile from "./provider.json";

export const ORIGIN = "https://www.cgbookcase.com";

/** The one catalogue answer this store publishes; measured at 231,380 B for 582 records. */
export const CATALOGUE_PATH = "/api/textures";

/** Thumbnails and render derivatives. */
export const CDN = "https://cgbookcase.b-cdn.net";

/** The archives, on the volume host that demands a referer. */
export const ARCHIVE_HOST = "https://cgbookcase-volume.b-cdn.net";

/** Measured 2026-12-05: the only referer this host accepts, `www.` and slash included. */
export const REFERER = "https://www.cgbookcase.com/";

/** The editor's largest page; this store has no pagination of its own, so the adapter pages the catalogue itself. */
export const PAGE_SIZE = 24;

/**
 * The preview is the store's own `_BaseColor` thumbnail, resized by its CDN. At `width=256&quality=40` the two textures
 * that were measured answered 283,206 B and 47,801 B — inside the relay's 512 KB preview cap; the same file without the
 * width is 1,111,871 B, which is not.
 */
export const PREVIEW_WIDTH = 256;

export const USER_AGENT = "PenteractCgbookcaseMaterials/0.1 (+https://penteract.example/plugins/cgbookcase)";

/** The material library's per-image ceiling, as a store-side size check (see the Poly Haven adapter's note). */
export const MAX_IMAGE_BYTES = 2_999_982;

/** What one request may weigh: the relay's image cap, and what a set archive is held to. */
export const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024;

/** The values this adapter filters by, from the one declaration in `provider.json`. */
export const CATEGORY_VALUES: ReadonlySet<string> = new Set(
  (providerFile.facets?.category ?? []).map((choice) => choice.value),
);

export interface CatalogueRecord {
  readonly id: string;
  readonly title: string;
  readonly tags: readonly string[];
  /** The store's own search words, which are better than the tags for a text query. */
  readonly queries: readonly string[];
  readonly categories: readonly string[];
  /** The set's map list (`Base_Color`, `Normal`, …), read but not trusted: the archive is what is imported. */
  readonly files: readonly string[];
  readonly released: string;
}

export interface DetailPage {
  /** The archive the page's download anchor names, `_MR_` and all: `BlackTiles07_MR_4K.zip`. */
  readonly archive: string;
  /** The sizes the page's `<select>` really offers, as `1K`, `2K`, … — never assumed. */
  readonly sizes: readonly string[];
}

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/**
 * `Birch Bark 01` → `birch-bark-01`: the store's own page path, and the value a panel choice carries.
 *
 * One function for both, because they are one rule. Measured titles hold only letters, digits and spaces, and
 * `Natural Stone` → `natural-stone` is the same rule applied to a category.
 */
export const slugOf = (title: string): string => title.trim().toLowerCase().replace(/\s+/g, "-");

/** `Birch Bark 01` → `BirchBark01`: the stem every archive and entry name starts with. */
export const stemOf = (title: string): string => title.replace(/\s+/g, "");

/**
 * The catalogue, from the store's one JSON answer.
 *
 * A row without an id or a title is dropped rather than shown as a blank card; an answer that is not a list, or holds
 * nothing usable, is a refusal with a sentence — a store that changes shape must break loudly, not quietly empty the
 * shelf.
 */
export function parseCatalogue(text: string): readonly CatalogueRecord[] {
  const parsed: unknown = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error("cgbookcase's catalogue is no longer a list of textures.");
  const records: CatalogueRecord[] = [];
  for (const row of parsed) {
    if (!row || typeof row !== "object") continue;
    const entry = row as Record<string, unknown>;
    const id = typeof entry["id"] === "number" ? String(entry["id"]) : typeof entry["id"] === "string" ? entry["id"] : "";
    const title = typeof entry["title"] === "string" ? entry["title"].trim() : "";
    if (!id || !title) continue;
    records.push({
      id,
      title,
      tags: strings(entry["tags"]),
      queries: strings(entry["queries"]),
      categories: strings(entry["categories"]),
      files: strings(entry["files"]),
      released: typeof entry["releasedate"] === "string" ? entry["releasedate"] : "",
    });
  }
  if (!records.length) throw new Error("cgbookcase's catalogue answered, but held no usable texture.");
  return records;
}

/** A texture's page: the sizes its `<select>` offers and the archive its download anchor names. */
export function parseDetail(html: string, id: string): DetailPage {
  const sizes: string[] = [];
  // The label is `4K (max.)` on the largest option, so the token comes from the value, not the text.
  for (const match of html.matchAll(/<option value="(\d+)">/g)) {
    const token = Number(match[1]);
    if (Number.isFinite(token) && token > 0 && !sizes.includes(`${token}K`)) sizes.push(`${token}K`);
  }
  // `[^"&]+` stops at the `&` that separates `t` from the page's other parameters, so `&amp;` never reaches it.
  const named = /\/textures\/thanks\?t=([^"&]+)/.exec(html)?.[1] ?? "";
  const archive = decodeURIComponent(named).trim();
  if (!archive || !/_\d+K\.zip$/i.test(archive))
    throw new ProviderNotFound(`cgbookcase has no downloadable set for “${id}”.`);
  return { archive, sizes };
}

/**
 * The archive for one size: the page's own name with its resolution token swapped.
 *
 * `_MR_` is copied through untouched because it is the store's own marker, and the size is checked against the page's
 * `<select>` first — a texture published at 1K–4K must refuse `8K` by name rather than answer 404 from the CDN.
 */
export function archiveFor(page: DetailPage, requested?: string): { size: string; name: string } {
  const wanted = (requested ?? "1K").trim().toUpperCase();
  if (!page.sizes.includes(wanted))
    throw new Error(
      `cgbookcase has no “${requested ?? "1K"}” set for this texture; it publishes ${page.sizes.join(", ") || "no size"}.`,
    );
  // `parseDetail` already refused a name without a `_{N}K.zip` ending, so the swap always lands.
  return { size: wanted, name: page.archive.replace(/_\d+K\.zip$/i, `_${wanted}.zip`) };
}

export const archiveUrl = (name: string): string => `${ARCHIVE_HOST}/t/${encodeURIComponent(name)}`;

/** The card image: the store's own `_BaseColor` thumbnail, resized by its CDN. */
export const previewUrl = (stem: string): string =>
  `${CDN}/textures/thumbnails/${stem}_1K/${stem}_1K_BaseColor.png?width=${PREVIEW_WIDTH}&quality=40`;

/** A catalogue row as the contract's raw asset. */
export function rawOf(record: CatalogueRecord): RawAsset {
  return {
    id: record.id,
    title: record.title,
    kind: "material",
    slug: slugOf(record.title),
    category: record.categories[0] ?? "PBR",
    tags: record.tags,
    files: record.files,
    releasedAt: record.released,
  };
}

/** A card, drawn only from what the store said. Its image is the relay's own route, never the store's host. */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const title = String(raw.title ?? id);
  const category = typeof raw["category"] === "string" ? raw["category"] : "PBR";
  const files = strings(raw["files"]);
  const tags = strings(raw["tags"]);
  return {
    id,
    // The editor's card title is 60 characters; a handful of these titles are longer.
    title: title.length > 60 ? `${title.slice(0, 57)}…` : title,
    subtitle: `${category} · CC0 · ${files.length} ${files.length === 1 ? "map" : "maps"}`,
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
    ...(tags.length ? { tags: tags.slice(0, 6) } : {}),
  };
}

const matches = (record: CatalogueRecord, words: readonly string[]): boolean => {
  if (!words.length) return true;
  const haystack = [record.title, ...record.tags, ...record.queries, ...record.categories]
    .join(" ")
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
};

/**
 * Ordered, filtered, paged — the answer the framework's contract wants.
 *
 * The store has no search endpoint and no total, so this searches its catalogue: newest first, which is the only order
 * the store actually publishes (`releasedate`).
 */
export function searchCatalogue(records: readonly CatalogueRecord[], input: SearchInput): SearchAnswer {
  const words = input.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matching = records.filter((record) => matches(record, words));
  const chosen = input.facets["category"] ?? "";
  const filtered = matching.filter(
    (record) => !chosen || !CATEGORY_VALUES.has(chosen) || slugOf(record.categories[0] ?? "") === chosen,
  );
  const ordered = [...filtered].sort(
    (a, b) => b.released.localeCompare(a.released) || b.id.localeCompare(a.id),
  );
  const start = (Math.max(1, input.page) - 1) * PAGE_SIZE;
  // PL14.02: counts over the text-matching set and before this facet's own filter, keyed by the slug the panel sends.
  const counts: Record<string, number> = {};
  for (const record of matching) {
    const value = slugOf(record.categories[0] ?? "");
    if (!CATEGORY_VALUES.has(value)) continue;
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return {
    assets: ordered.slice(start, start + PAGE_SIZE).map((record) => rawOf(record)),
    total: ordered.length,
    facets: { category: counts },
  };
}

export interface CgbookcaseOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly origin?: string;
  readonly requestsPerSecond?: number;
}

export function createCgbookcaseAdapter(options: CgbookcaseOptions = {}): ProviderAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const origin = options.origin ?? ORIGIN;
  // The store publishes no rate limit; two requests a second is this adapter's own promise.
  const limit = createLimiter(options.requestsPerSecond ?? 2, now);
  const details = createCache<DetailPage>(64);
  // A 1K set is 1.3–8.8 MB, and the relay serves its colour map and the editor may import it, so one download is reused
  // rather than paid twice. Six entries is tens of megabytes at worst, and only while the isolate lives.
  const archives = createCache<{ bytes: Uint8Array; size: string }>(6);
  let catalogue: { at: number; records: readonly CatalogueRecord[] } | null = null;

  const get = async (url: string, what: string, headers: Record<string, string>): Promise<Response> => {
    await limit();
    return withRetry(
      async () => {
        const response = await send(url, { headers });
        if (response.status === 404) throw new ProviderNotFound(`cgbookcase has no ${what} any more.`);
        if (response.status === 403)
          throw new Error(`cgbookcase refused ${what} with 403: the archive host's referer gate has changed.`);
        if (!response.ok) throw new Error(`cgbookcase answered ${response.status} for ${what}.`);
        return response;
      },
      { retries: 2, backoffMs: 1000 },
    );
  };

  const catalogueOf = async (): Promise<readonly CatalogueRecord[]> => {
    if (catalogue && now() - catalogue.at < 10 * 60_000) return catalogue.records;
    const response = await get(`${origin}${CATALOGUE_PATH}`, "its catalogue", {
      "user-agent": USER_AGENT,
      accept: "application/json",
    });
    const records = parseCatalogue(await response.text());
    catalogue = { at: now(), records };
    return records;
  };

  const find = async (id: string): Promise<CatalogueRecord> => {
    const record = (await catalogueOf()).find((candidate) => candidate.id === id);
    if (!record) throw new ProviderNotFound(`cgbookcase has no texture “${id}”.`);
    return record;
  };

  const detailOf = async (id: string): Promise<DetailPage> => {
    const cached = details.get(id);
    if (cached) return cached;
    const record = await find(id);
    const response = await get(`${origin}/textures/${slugOf(record.title)}`, `the page of “${id}”`, {
      "user-agent": USER_AGENT,
      accept: "text/html",
    });
    const page = parseDetail(await response.text(), id);
    details.set(id, page);
    return page;
  };

  const archiveOf = async (id: string, size?: string): Promise<{ bytes: Uint8Array; size: string }> => {
    const chosen = archiveFor(await detailOf(id), size);
    const key = `${id}|${chosen.size}`;
    const cached = archives.get(key);
    if (cached) return cached;
    const response = await get(archiveUrl(chosen.name), `the ${chosen.size} archive of “${id}”`, {
      "user-agent": USER_AGENT,
      // Measured 2026-12-05: without this exact referer the volume host answers 403, and no other form it was tried with
      // works. It is the store's own page, not a credential, and the relay is the only place it can be sent.
      referer: REFERER,
      accept: "application/zip, application/octet-stream",
    });
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_ARCHIVE_BYTES)
      throw new Error(
        `cgbookcase's ${chosen.size} archive for “${id}” is ${bytes.byteLength} bytes, over the ${MAX_ARCHIVE_BYTES}-byte cap a set may weigh.`,
      );
    return archives.set(key, { bytes, size: chosen.size });
  };

  const materialArchive = providerFile.materialArchive as ProviderArchive;

  return {
    id: "cgbookcase",
    label: providerFile.label,
    homepage: providerFile.homepage,
    licence: providerFile.licence,
    limits: { requestsPerSecond: 2, userAgent: USER_AGENT, retries: 2 },
    kinds: providerFile.kinds as readonly ProviderKind[],
    facets: (providerFile.facets ?? {}) as Readonly<Record<string, readonly ProviderFacetValue[]>>,
    sizes: providerFile.sizes as readonly string[],
    materialArchive,
    materialZip: async (id, size): Promise<NormalisedArchive> => {
      const archive = await archiveOf(id, size);
      return { bytes: archive.bytes, contentType: "application/zip" };
    },

    async search(input): Promise<SearchAnswer> {
      return searchCatalogue(await catalogueOf(), input);
    },

    async detail(id): Promise<RawAsset> {
      return rawOf(await find(id));
    },

    mapAsset: cardOf,

    /**
     * The colour map, for the relay's `/material.jpg` route: the same archive the import takes, with its `_BaseColor`
     * entry read out. A store with one archive has no separate colour file to ask for.
     */
    async material(id, size): Promise<NormalisedImage> {
      const archive = await archiveOf(id, size);
      const entry = await readSetEntry(archive.bytes, materialArchive.color);
      if (entry.bytes.byteLength > MAX_IMAGE_BYTES)
        throw new Error(
          `cgbookcase's colour map for “${id}” is ${entry.bytes.byteLength} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image.`,
        );
      const read = readImageHeader(entry.bytes);
      if (!read.ok) throw new Error(read.message);
      const shape = checkMaterialImage(read.header);
      if (!shape.ok) throw new Error(shape.message);
      return {
        bytes: entry.bytes,
        format: read.header.format,
        width: read.header.width,
        height: read.header.height,
      };
    },

    async sky(): Promise<NormalisedImage> {
      throw new Error("cgbookcase is a texture store: it publishes no sky panoramas, so there is no sky to import.");
    },

    /** The store's own `_BaseColor` thumbnail, 283,206 B at its largest measured, against the relay's 512 KB cap. */
    async preview(id): Promise<NormalisedImage> {
      const record = await find(id);
      const response = await get(previewUrl(stemOf(record.title)), `the card image of “${id}”`, {
        "user-agent": USER_AGENT,
      });
      const bytes = new Uint8Array(await response.arrayBuffer());
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },
  };
}

/** The adapter the relay uses. */
export const cgbookcase: ProviderAdapter = createCgbookcaseAdapter();
