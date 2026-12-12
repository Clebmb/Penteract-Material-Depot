/**
 * PH13 — 3DTextures.me's adapter: the fifth store, and the first whose bytes are a public Drive folder.
 *
 * Every fact below was measured on 2026-12-08 and recorded in `providers/3dtextures/fixtures/TRANSPORT.md`:
 *
 * 1. **The catalogue is WordPress's own REST API, open and keyless.** `GET /wp-json/wp/v2/posts?search=wood` answers
 *    200 JSON, and `X-WP-Total` carries the real count (1,508 posts; 171 for “wood”). One page of 24 posts with their
 *    rendered content is 497,349 B — the content is where the download link and the preview live, so it is asked for.
 * 2. **There is no archive.** Every post links a **Google Drive folder**, not a zip: the current posts use
 *    `drive.google.com/drive/folders/{id}`, the older ones `drive.google.com/open?id={id}`.
 * 3. **A folder can be listed keyless.** `GET https://drive.google.com/embeddedfolderview?id={folder}` answers 200 with
 *    5,458–7,992 B of HTML naming every entry — `Wood_Base_Walnut_001_basecolor.png` beside `_normal`, `_roughness`,
 *    `_ambientOcclusion`, `_height` — so a set's maps are known before a byte is downloaded.
 * 4. **Each map is its own file.** `GET https://drive.google.com/uc?export=download&id={file}` answers 303 to
 *    `drive.usercontent.google.com`, then 200 `image/png` (or `image/jpeg` on older sets) with the file itself:
 *    1,107,324 B for a 1024×1024 colour map, 640,901 B for its normal. One import is therefore one request per map, not
 *    one archive request, and this adapter declares `materialMaps` rather than `materialArchive`.
 * 5. **Entry names changed twice.** Current sets use `{Stem}_basecolor` …; the 2020-era sets use
 *    `{Stem}_basecolor.jpg` (JPEG); the 2016–2018 sets use `Wood_002_COLOR.jpg`, `_NORM`, `_ROUGH`, `_OCC`. Matching is
 *    by a whole token of the name, so all three spellings resolve and `Material_2005.png` (the preview) never does.
 * 6. **Drive sends no CORS header.** `embeddedfolderview` and the download answer with no `access-control-allow-origin`,
 *    so this store is relay-only, like every other store here: the editor's own fetcher sends no headers and reads only
 *    what a browser may read.
 * 7. **A post with no folder exists.** `plastic-001-w-speckles-and-fingerprints` links no Drive folder at all, and its
 *    maps are only Diffuse and Roughness anyway. Both are refusals with a sentence, never an empty set.
 *
 * Skies are not offered: this is a texture site, and `sky()` says so rather than pretending.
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

export const ORIGIN = "https://3dtextures.me";

/** WordPress's REST root. The catalogue is `/posts`, the categories `/categories`. */
export const API = `${ORIGIN}/wp-json/wp/v2`;

export const POSTS = `${API}/posts`;
export const CATEGORIES = `${API}/categories`;

/** The folder listing, which is a public page and needs no key. */
export const DRIVE = "https://drive.google.com";

/** One entry of a folder, as a file download: a 303 to `drive.usercontent.google.com`, then the bytes. */
export const DRIVE_FILE = `${DRIVE}/uc?export=download&id=`;

/** WordPress's image CDN, which resizes a preview to a card without a key. 36,476 B at 256×256 was measured. */
export const PHOTON = "https://i0.wp.com";

/** The editor's page size (`services.ts`: 24). A store page must match it or paging drifts. */
export const PAGE_SIZE = 24;

/** A card's image: the store's own preview, resized. Measured 36,476 B, against the relay's 512 KB preview cap. */
export const PREVIEW_PX = 256;

/** The fields one post is asked for: the content is where the folder link and the preview live. */
export const POST_FIELDS = "id,slug,link,title,content,date";

export const USER_AGENT = "Penteract3dTexturesMaterials/0.1 (+https://penteract.example/plugins/3dtextures)";

/** The material library's per-image ceiling, as a store-side size check (see the Poly Haven adapter's note). */
export const MAX_IMAGE_BYTES = 2_999_982;

/** The values this adapter filters by, from the one declaration in `provider.json`. */
export const CATEGORY_VALUES: ReadonlySet<string> = new Set(
  (providerFile.facets?.category ?? []).map((choice) => choice.value),
);

export interface PostRecord {
  readonly id: string;
  readonly title: string;
  readonly link: string;
  /** The post's own date, `2026-11-02`. */
  readonly released: string;
  /** The Drive folder a post links, or `""` when it links none. */
  readonly folder: string;
  /** The preview image's own URL, or `""` when the post has none. */
  readonly preview: string;
}

export interface FolderEntry {
  readonly id: string;
  readonly name: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** The store's titles and folder names carry WordPress's entities (`&#8217;`, `&amp;`); a card shows text, not markup. */
export function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'");
}

/**
 * The Drive folder a post links. Measured 2026-12-08: current posts use `/drive/folders/{id}` and the 2018-era posts
 * use `/open?id={id}`; both are the same folder, and a post that links neither (`plastic-001-w-speckles-…`) has no set
 * this store can import.
 */
export function folderIn(html: string): string {
  const folder = /drive\.google\.com\/drive\/folders\/([A-Za-z0-9_-]{10,})/.exec(html)?.[1];
  if (folder) return folder;
  return /drive\.google\.com\/open\?id=([A-Za-z0-9_-]{10,})/.exec(html)?.[1] ?? "";
}

/**
 * The preview image a post shows, as the store's own upload. The first `uploads` image is a banner on some posts, so a
 * file named `Material_…` wins; that is the studio render, which is what a card should show.
 */
export function previewIn(html: string): string {
  const sources = [...html.matchAll(/src="([^"]+)"/g)]
    .map((match) => match[1] ?? "")
    .filter((src) => src.includes("/wp-content/uploads/") && /\.(png|jpe?g|webp)(\?|$)/i.test(src));
  const named = sources.find((src) => /\/material[^/]*\.(png|jpe?g|webp)(\?|$)/i.test(src));
  return named ?? sources[0] ?? "";
}

/** The preview at card size, through the store's resizing CDN, which needs no key. */
export function photonUrl(src: string): string {
  if (!src) return "";
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return "";
  }
  const site = url.hostname === new URL(PHOTON).hostname ? "" : `/${url.hostname}`;
  return `${PHOTON}${site}${url.pathname}?resize=${PREVIEW_PX}%2C${PREVIEW_PX}&ssl=1`;
}

/** One post as this adapter wants it. A row without an id or a title is not a texture. */
export function parsePost(raw: unknown): PostRecord | null {
  if (!isRecord(raw)) return null;
  const id = String(raw["id"] ?? "").trim();
  const titleRaw = isRecord(raw["title"]) ? text(raw["title"]["rendered"]) : "";
  const title = decodeEntities(titleRaw);
  if (!id || !title) return null;
  const html = isRecord(raw["content"]) ? text(raw["content"]["rendered"]) : "";
  return {
    id,
    title,
    link: text(raw["link"]),
    released: text(raw["date"]).slice(0, 10),
    folder: folderIn(html),
    preview: previewIn(html),
  };
}

/** A search answer's rows. An answer that is not a list is a refusal with a sentence, never an empty shelf. */
export function parsePosts(payload: unknown): readonly PostRecord[] {
  if (!Array.isArray(payload)) throw new Error("3DTextures.me's posts answer is no longer a list.");
  return payload.flatMap((row) => {
    const post = parsePost(row);
    return post ? [post] : [];
  });
}

/**
 * A folder's entries, from the page Drive serves for an embedded listing: one `flip-entry` per file, its id in the
 * element's own id and its name in the title. 5,458–7,992 B per folder; the preview render is in there too, and is
 * ignored by name rather than by position.
 */
export function parseListing(html: string): readonly FolderEntry[] {
  const entries: FolderEntry[] = [];
  const pattern = /id="entry-([A-Za-z0-9_-]+)"[\s\S]{0,2000}?flip-entry-title">([^<]+)</g;
  for (const match of html.matchAll(pattern)) {
    const id = match[1] ?? "";
    const name = decodeEntities((match[2] ?? "").trim());
    if (id && name) entries.push({ id, name });
  }
  return entries;
}

/**
 * What a file's name says it is, as a whole token. The three eras the store has used are all here: `_basecolor`,
 * `_COLOR`, `_NORM`, `_OCC`, `_ambientOcclusion`. A token match, not a substring one: `Material_2005.png` matches
 * nothing, and a normal map is never taken for the colour.
 */
export const COLOUR_NAME = /(^|[_\-. ])(base[_\-. ]?colou?r|colou?r|albedo|diffuse|diff)([_\-. ]|$)/i;

export const MAP_NAME: Readonly<Record<MaterialMapChannel, RegExp>> = Object.freeze({
  normalMap: /(^|[_\-. ])(normal|norm|nrm)([_\-. ]|$)/i,
  roughnessMap: /(^|[_\-. ])(roughness|rough|rgh)([_\-. ]|$)/i,
  aoMap: /(^|[_\-. ])(ao|occ|ambient[_\-. ]?occlusion)([_\-. ]|$)/i,
});

const LABEL: Readonly<Record<MaterialMapChannel, string>> = Object.freeze({
  normalMap: "normal map",
  roughnessMap: "roughness map",
  aoMap: "ambient occlusion map",
});

/**
 * The one file a channel means. Zero matches and two matches are both refusals with the folder's own contents in the
 * sentence, because a guess here would import the wrong relief — the store has 5–8 files per set and no manifest.
 */
export function pickEntry(
  entries: readonly FolderEntry[],
  what: "colour" | MaterialMapChannel,
  id: string,
): FolderEntry {
  const label = what === "colour" ? "colour map" : LABEL[what];
  const pattern = what === "colour" ? COLOUR_NAME : MAP_NAME[what];
  const matches = entries.filter((entry) => pattern.test(entry.name));
  if (matches.length === 1) return matches[0]!;
  const names = entries.map((entry) => entry.name).join(", ") || "nothing";
  if (!matches.length)
    throw new ProviderNotFound(
      `3DTextures.me's folder for “${id}” holds no file whose name marks it as the ${label}; it holds ${names}.`,
    );
  throw new Error(
    `3DTextures.me's folder for “${id}” holds ${matches.length} files whose names mark them as the ${label} (${matches
      .map((entry) => entry.name)
      .join(", ")}), so this set cannot be imported without a guess.`,
  );
}

/** A post as the contract's raw asset. The folder and the preview ride along, so a card costs no second request. */
export function rawOf(post: PostRecord): RawAsset {
  return {
    id: post.id,
    title: post.title,
    kind: "material",
    releasedAt: post.released,
    folder: post.folder,
    preview: post.preview,
  };
}

/** A card, drawn only from what the store said. Its image is the relay's own route, never the store's host. */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const title = String(raw.title ?? id);
  const released = text(raw["releasedAt"]);
  const year = released.slice(0, 4);
  return {
    id,
    title: title.length > 60 ? `${title.slice(0, 57)}…` : title,
    subtitle: year ? `CC0 · ${year}` : "CC0",
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
  };
}

export interface Cat3dOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly origin?: string;
  readonly requestsPerSecond?: number;
}

export function create3dtexturesAdapter(options: Cat3dOptions = {}): ProviderAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const origin = options.origin ?? ORIGIN;
  const api = `${origin}/wp-json/wp/v2`;
  // The store publishes no rate limit; two requests a second is this adapter's own promise.
  const limit = createLimiter(options.requestsPerSecond ?? 2, now);
  // A search answer carries each post's folder and preview, so a card's image is answered from here rather than by
  // asking the store again. 64 posts is three pages, which is more than a panel ever shows at once.
  const posts = createCache<PostRecord>(64);
  const folders = createCache<readonly FolderEntry[]>(32);
  // A colour map is 0.1–1.2 MB, and the relay serves it while the editor imports it, so one download is reused rather
  // than paid twice. Six entries is a few megabytes, and only while the isolate lives.
  const files = createCache<Uint8Array>(6);
  let categories: { at: number; bySlug: ReadonlyMap<string, number> } | null = null;

  const get = async (url: string, what: string, accept: string): Promise<Response> => {
    await limit();
    return withRetry(
      async () => {
        const response = await send(url, { headers: { "user-agent": USER_AGENT, accept } });
        if (response.status === 404) throw new ProviderNotFound(`3DTextures.me has no ${what} any more.`);
        if (!response.ok) throw new Error(`3DTextures.me answered ${response.status} for ${what}.`);
        return response;
      },
      { retries: 2, backoffMs: 1000 },
    );
  };

  /** The site's own categories, by slug, so a panel choice filters on the store's server rather than here. */
  const categoriesBySlug = async (): Promise<ReadonlyMap<string, number>> => {
    if (categories && now() - categories.at < 10 * 60_000) return categories.bySlug;
    const response = await get(`${api}/categories?per_page=100&_fields=id,slug`, "its category list", "application/json");
    const parsed: unknown = await response.json();
    const bySlug = new Map<string, number>();
    if (Array.isArray(parsed))
      for (const row of parsed) {
        if (!isRecord(row)) continue;
        const slug = text(row["slug"]);
        const id = Number(row["id"]);
        if (slug && Number.isFinite(id)) bySlug.set(slug, id);
      }
    categories = { at: now(), bySlug };
    return bySlug;
  };

  const postOf = async (id: string): Promise<PostRecord> => {
    const cached = posts.get(id);
    if (cached) return cached;
    const response = await get(`${api}/posts/${encodeURIComponent(id)}?_fields=${POST_FIELDS}`, `a texture “${id}”`, "application/json");
    const post = parsePost(await response.json());
    if (!post) throw new ProviderNotFound(`3DTextures.me has no texture “${id}”.`);
    return posts.set(id, post);
  };

  const folderOf = async (post: PostRecord): Promise<readonly FolderEntry[]> => {
    if (!post.folder)
      throw new ProviderNotFound(
        `3DTextures.me's page for “${post.id}” links no download folder, so this set cannot be imported.`,
      );
    const cached = folders.get(post.folder);
    if (cached) return cached;
    const response = await get(
      `${DRIVE}/embeddedfolderview?id=${encodeURIComponent(post.folder)}`,
      `the folder of “${post.id}”`,
      "text/html",
    );
    const listing = parseListing(await response.text());
    if (!listing.length)
      throw new Error(
        `3DTextures.me's folder for “${post.id}” listed no files, so the set's maps cannot be named. It may have been made private.`,
      );
    return folders.set(post.folder, listing);
  };

  const bytesOf = async (id: string, entry: FolderEntry): Promise<Uint8Array> => {
    const cached = files.get(entry.id);
    if (cached) return cached;
    const response = await get(`${DRIVE_FILE}${encodeURIComponent(entry.id)}`, `the file “${entry.name}”`, "image/*");
    const bytes = new Uint8Array(await response.arrayBuffer());
    return files.set(entry.id, bytes);
  };

  /** Bytes proved the way every other store proves them: a real header, the material caps, and the library's ceiling. */
  const imageOf = async (id: string, entry: FolderEntry): Promise<NormalisedImage> => {
    const bytes = await bytesOf(id, entry);
    if (bytes.byteLength > MAX_IMAGE_BYTES)
      throw new Error(
        `3DTextures.me's “${entry.name}” is ${bytes.byteLength} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image (base64 adds a third).`,
      );
    const read = readImageHeader(bytes);
    if (!read.ok) throw new Error(`${entry.name}: ${read.message}`);
    const shape = checkMaterialImage(read.header);
    if (!shape.ok) throw new Error(shape.message);
    return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
  };

  return {
    id: "3dtextures",
    label: providerFile.label,
    homepage: providerFile.homepage,
    licence: providerFile.licence,
    limits: { requestsPerSecond: 2, userAgent: USER_AGENT, retries: 2 },
    kinds: providerFile.kinds as readonly ProviderKind[],
    facets: (providerFile.facets ?? {}) as Readonly<Record<string, readonly ProviderFacetValue[]>>,
    // PH13: a post is a folder of one file per map — there is no archive to fetch, so the four maps are four requests.
    materialMaps: (providerFile.materialMaps ?? []) as readonly MaterialMapChannel[],

    async search(input: SearchInput): Promise<SearchAnswer> {
      const query = new URLSearchParams({
        search: input.query.trim().slice(0, 120),
        per_page: String(PAGE_SIZE),
        page: String(Math.max(1, input.page)),
        _fields: POST_FIELDS,
      });
      // The store's own category, by the term id its `/categories` answer gave that slug. An undeclared slug is
      // ignored rather than emptying the shelf, which is what every other adapter here does.
      const chosen = input.facets["category"] ?? "";
      if (chosen && CATEGORY_VALUES.has(chosen)) {
        const term = (await categoriesBySlug()).get(chosen);
        if (term !== undefined) query.set("categories", String(term));
      }
      const response = await get(`${api}/posts?${query.toString()}`, "its posts", "application/json");
      const records = parsePosts(await response.json());
      const total = Number(response.headers.get("x-wp-total")) || records.length;
      for (const record of records) posts.set(record.id, record);
      return { assets: records.map(rawOf), total };
    },

    async detail(id): Promise<RawAsset> {
      return rawOf(await postOf(id));
    },

    mapAsset: cardOf,

    /** The colour map: the folder's `_basecolor`/`_COLOR`/`Diffuse` file, as its own request. */
    async material(id): Promise<NormalisedImage> {
      const post = await postOf(id);
      return imageOf(id, pickEntry(await folderOf(post), "colour", id));
    },

    /** PH13: one extra map, from the same folder, refused by name when the set does not carry it. */
    async materialMap(id, channel): Promise<NormalisedImage> {
      const post = await postOf(id);
      return imageOf(id, pickEntry(await folderOf(post), channel, id));
    },

    async sky(): Promise<NormalisedImage> {
      throw new Error("3DTextures.me is a texture site: it publishes no sky panoramas, so there is no sky to import.");
    },

    /** The post's own studio render, resized by the store's CDN to 256 px (36,476 B measured). */
    async preview(id): Promise<NormalisedImage> {
      const post = await postOf(id);
      const url = photonUrl(post.preview);
      if (!url) throw new ProviderNotFound(`3DTextures.me's page for “${id}” shows no preview image.`);
      const response = await get(url, `the card image of “${id}”`, "image/*");
      const bytes = new Uint8Array(await response.arrayBuffer());
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },
  };
}

/** The adapter the relay uses. */
export const threedtextures: ProviderAdapter = create3dtexturesAdapter();
