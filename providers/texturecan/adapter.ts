/**
 * PH11 — TextureCan's adapter: the third store, and the first that publishes a set as one **archive**.
 *
 * Measured against the live store on 2026-12-03 with `curl`, and every fact below is one of those measurements:
 *
 * 1. **Search is the store's own.** `GET /search/{query}/{page}/` answers 200 with 20 texture rows and links to the pages
 *    that exist (`/search/brick/`, `/search/brick/2/`, `/search/brick/3/`); `/search/?q=brick` is a 404. An empty query
 *    browses `/category/New/{page}/`, which ends at page 33 with 10 rows — 650 textures, matching the store's own
 *    “650+ Free PBR Textures”.
 * 2. **A category is a path segment**, `/category/Bricks/` … 14 of them on the home page, each paginated the same way.
 *    So the panel's category filter is a different URL shape rather than a query parameter.
 * 3. **A texture is one zip, not five images.** `/details/361/` carries
 *    `/downloads/others_0027/others_0027_1k_48eRVz.zip` beside the 2K, 4K and SBSAR links; the trailing token is part of
 *    the link, so it is read from the page at import time rather than composed. The 1K archive for `paper_0037` is
 *    634,565 B with `_color_`, `_roughness_`, `_normal_opengl_`, `_normal_directx_`, `_ao_`, a height map, a preview and
 *    two text files — hence `materialArchive` in `provider.json` and the relay's `/set.zip` route.
 * 4. **There is a DirectX normal beside the OpenGL one**, and only one of them is right for the renderer, so the entry
 *    fragment names `_normal_opengl_` and the DirectX file is never chosen.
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
import { readZipEntry } from "./unzip.js";
import providerFile from "./provider.json";

export const ORIGIN = "https://www.texturecan.com";

/** The store's own page size, measured: 20 rows on every listing and search page. */
export const PAGE_SIZE = 20;

export const USER_AGENT = "PenteractTextureCanMaterials/0.1 (+https://penteract.example/plugins/texturecan)";

/** The material library's per-image ceiling, as a store-side size check (see the Poly Haven adapter's note). */
export const MAX_IMAGE_BYTES = 2_999_982;

export interface ListingEntry {
  readonly id: string;
  /** The store's own title, tags stripped and whitespace collapsed. */
  readonly title: string;
  /** The texture's own folder name (`others_0027`), which is how its images are addressed. */
  readonly slug: string;
}

export interface DetailPage {
  readonly id: string;
  readonly title: string;
  /** The store's 1200 px render, (`…_1200.jpg`); the card image is derived from it. */
  readonly image: string;
  readonly slug: string;
  /** Size token (`1k`, `2k`, `4k`, `sbsar`) → the zip's path on the store. */
  readonly zips: Readonly<Record<string, string>>;
}

const stripTags = (html: string): string =>
  html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const absolute = (path: string): string => new URL(path, ORIGIN).toString();

/**
 * One listing page's textures.
 *
 * A row is two anchors: the title (`<a href="/details/361/">Title</a>`) and the thumbnail
 * (`<img src="/img/textures/others_0027/others_0027_sphere_300.png" />`). The id is in both, so the chunks are merged by
 * id — the first title and the first slug win, and a row that has neither is dropped rather than shown as a blank card.
 */
export function parseListing(html: string): readonly ListingEntry[] {
  const found = new Map<string, { title: string; slug: string }>();
  for (const chunk of html.split('<a href="/details/').slice(1)) {
    const id = /^(\d+)\//.exec(chunk)?.[1];
    if (!id) continue;
    const title = stripTags(/^[^>]*>([\s\S]*?)<\/a>/.exec(chunk)?.[1] ?? "");
    const slug = /\/img\/textures\/([A-Za-z0-9_-]+)\//.exec(chunk)?.[1] ?? "";
    const seen = found.get(id);
    if (!seen) found.set(id, { title, slug });
    else if (!seen.slug && slug) seen.slug = slug;
  }
  return [...found.entries()]
    .filter(([, row]) => row.title)
    .map(([id, row]) => ({ id, title: row.title, slug: row.slug }));
}

/** The last page the listing links to. The store shows every page number, so this is read, not guessed. */
export function lastPage(html: string): number {
  let max = 1;
  for (const match of html.matchAll(/\/(?:search|category)\/[^"'\s]*?\/(\d+)\//g)) max = Math.max(max, Number(match[1]));
  return max;
}

/**
 * The store never states a total, so the panel gets the page-aligned estimate: every full page is 20 rows, and the last
 * page is short. It is an estimate and the code says so; a store-side count does not exist to be quoted.
 */
export function estimateTotal(pages: number, page: number, rows: number): number {
  return page >= pages ? (pages - 1) * PAGE_SIZE + rows : pages * PAGE_SIZE;
}

/** A texture's own page: its title, its render, and the zip link for each size the store offers. */
export function parseDetail(html: string, id: string): DetailPage {
  const title = stripTags(/<title>([^<]*)/.exec(html)?.[1] ?? "").replace(/\s*\|\s*Free PBR.*$/, "");
  const image = /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? "";
  const slug = /\/img\/textures\/([A-Za-z0-9_-]+)\//.exec(html)?.[1] ?? "";
  const zips: Record<string, string> = {};
  for (const match of html.matchAll(/href="(\/downloads\/[^"]+\.zip)"/g)) {
    const path = match[1]!;
    const size = /_([a-z0-9]+)_[A-Za-z0-9]+\.zip$/i.exec(path)?.[1]?.toLowerCase();
    if (size && zips[size] === undefined) zips[size] = path;
  }
  if (!title) throw new ProviderNotFound(`TextureCan has no texture “${id}”.`);
  return { id, title, image, slug, zips };
}

/** The card image: the store's 300 px sphere render, derived from the 1200 px render the detail page announces. */
export function previewPath(image: string): string {
  const derived = image.replace(/_1200\.jpg$/, "_sphere_300.png");
  if (derived === image) throw new Error("TextureCan named no render for this texture, so it has no card image.");
  return derived;
}

/** The one archive link for a size; an undeclared size is a refusal that lists what the store does serve. */
export function zipFor(detail: DetailPage, requested?: string): { size: string; path: string } {
  const wanted = (requested ?? "1K").trim().toLowerCase();
  const path = detail.zips[wanted];
  if (path) return { size: wanted, path };
  const offered = Object.keys(detail.zips).filter((size) => size !== "sbsar");
  throw new Error(
    `TextureCan has no “${requested ?? "1K"}” archive for “${detail.id}”; this texture is served at ${offered.join(", ") || "no size"}.`,
  );
}

/** A listing row as the contract's raw asset. */
export function rawOf(entry: ListingEntry, category?: string): RawAsset {
  return {
    id: entry.id,
    title: entry.title,
    kind: "material",
    slug: entry.slug,
    ...(category ? { category } : {}),
  };
}

/** A card, drawn only from what the store said. Its image is the relay's own route, never the store's host. */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const title = String(raw.title ?? id);
  const category = typeof raw["category"] === "string" ? raw["category"] : "PBR";
  const tags = Array.isArray(raw["tags"]) ? (raw["tags"] as unknown[]).filter((tag): tag is string => typeof tag === "string") : [];
  return {
    id,
    // The editor's card title is 60 characters; the store's titles are longer than that more often than not.
    title: title.length > 60 ? `${title.slice(0, 57)}…` : title,
    subtitle: `${category} · CC0 · ${String(raw["slug"] ?? "1K")}`,
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
    ...(tags.length ? { tags: tags.slice(0, 6) } : {}),
  };
}

/** The path a search or a browse asks the store for. */
export function listingPath(input: Pick<SearchInput, "query" | "facets" | "page">): string {
  const page = Math.max(1, Math.floor(input.page) || 1);
  const suffix = page === 1 ? "" : `${page}/`;
  const query = input.query.trim();
  if (query) return `/search/${encodeURIComponent(query.replace(/[\s/]+/g, "-"))}/${suffix}`;
  const category = (input.facets["category"] ?? "").trim();
  return category ? `/category/${encodeURIComponent(category)}/${suffix}` : `/category/New/${suffix}`;
}

export interface TextureCanOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly origin?: string;
  readonly requestsPerSecond?: number;
}

export function createTextureCanAdapter(options: TextureCanOptions = {}): ProviderAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const origin = options.origin ?? ORIGIN;
  // The store publishes no rate limit; two requests a second is this adapter's own promise.
  const limit = createLimiter(options.requestsPerSecond ?? 2, now);
  const pages = createCache<{ at: number; html: string }>(64);
  const details = createCache<DetailPage>(64);
  // A set is 634 KB for `paper_0037`; the relay serves its colour map and the editor may import it, so one download is
  // reused rather than paid twice. Eight entries is a few megabytes at worst, and only while the isolate lives.
  const archives = createCache<{ bytes: Uint8Array; size: string }>(8);

  const text = async (path: string): Promise<string> => {
    const cached = pages.get(path);
    if (cached && now() - cached.at < 60_000) return cached.html;
    await limit();
    return withRetry(
      async () => {
        const response = await send(absolute(path), {
          headers: { "user-agent": USER_AGENT, accept: "text/html" },
        });
        if (response.status === 404) throw new ProviderNotFound(`TextureCan has no page at ${path}.`);
        if (!response.ok) throw new Error(`TextureCan answered ${response.status} for ${path}.`);
        return (await response.text()).slice(0, 512 * 1024);
      },
      { retries: 2, backoffMs: 1000 },
    ).then((html) => {
      pages.set(path, { at: now(), html });
      return html;
    });
  };

  const bytesOf = async (url: string, what: string): Promise<Uint8Array> => {
    await limit();
    const response = await send(url, { headers: { "user-agent": USER_AGENT } });
    if (response.status === 404) throw new ProviderNotFound(`TextureCan has no ${what} any more.`);
    if (!response.ok) throw new Error(`TextureCan answered ${response.status} for ${what}.`);
    return new Uint8Array(await response.arrayBuffer());
  };

  const detailOf = async (id: string): Promise<DetailPage> => {
    const cached = details.get(id);
    if (cached) return cached;
    const page = parseDetail(await text(`/details/${encodeURIComponent(id)}/`), id);
    details.set(id, page);
    return page;
  };

  const archiveOf = async (id: string, size?: string): Promise<{ bytes: Uint8Array; size: string }> => {
    const detail = await detailOf(id);
    const zip = zipFor(detail, size);
    const key = `${id}|${zip.size}`;
    const cached = archives.get(key);
    if (cached) return cached;
    const bytes = await bytesOf(absolute(zip.path), `“${zip.size}” archive of “${id}”`);
    if (bytes.byteLength > 8 * 1024 * 1024)
      throw new Error(
        `TextureCan's ${zip.size.toUpperCase()} archive for “${id}” is ${Math.round(bytes.byteLength / 1024)} KB, over the 8 MB a set may weigh.`,
      );
    return archives.set(key, { bytes, size: zip.size });
  };

  const materialArchive = providerFile.materialArchive as ProviderArchive;

  return {
    id: "texturecan",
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
      const html = await text(listingPath(input));
      const entries = parseListing(html);
      const pages = lastPage(html);
      const category = input.facets["category"];
      return {
        assets: entries.map((entry) => rawOf(entry, category)),
        total: estimateTotal(pages, Math.max(1, input.page), entries.length),
      };
    },

    async detail(id) {
      const page = await detailOf(id);
      return {
        id: page.id,
        title: page.title,
        kind: "material",
        slug: page.slug,
        sizes: Object.keys(page.zips).filter((size) => size !== "sbsar"),
      };
    },

    mapAsset: cardOf,

    /**
     * The colour map, for the relay's `/material.jpg` route: the same archive the import takes, with its `_color_` entry
     * read out. A store with one zip has no separate colour file to ask for.
     */
    async material(id, size): Promise<NormalisedImage> {
      const archive = await archiveOf(id, size);
      const entry = await readZipEntry(archive.bytes, materialArchive.color);
      if (entry.bytes.byteLength > MAX_IMAGE_BYTES)
        throw new Error(
          `TextureCan's colour map for “${id}” is ${Math.round(entry.bytes.byteLength / 1024)} KB; the material library stores at most ${Math.round(MAX_IMAGE_BYTES / 1024)} KB per image.`,
        );
      const read = readImageHeader(entry.bytes);
      if (!read.ok) throw new Error(read.message);
      const shape = checkMaterialImage(read.header);
      if (!shape.ok) throw new Error(shape.message);
      return { bytes: entry.bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },

    async sky(): Promise<NormalisedImage> {
      throw new Error("TextureCan is a texture store: it publishes no sky panoramas, so there is no sky to import.");
    },

    /** The 300 px sphere render, which is a few kilobytes beside a 177 KB colour map. */
    async preview(id): Promise<NormalisedImage> {
      const detail = await detailOf(id);
      const bytes = await bytesOf(absolute(previewPath(detail.image)), `the card image of “${id}”`);
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },
  };
}

/** The adapter the relay uses. */
export const texturecan: ProviderAdapter = createTextureCanAdapter();
