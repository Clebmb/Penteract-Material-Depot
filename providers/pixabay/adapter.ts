/**
 * PH17 — Pixabay's adapter: the seventh store, and the first that needs a key.
 *
 * Pixabay is **free but keyed**, which is why PH15 had to be answered before this file could exist. What was measured
 * (2026-12-08, recorded in `fixtures/TRANSPORT.md`):
 *
 * 1. **The API refuses everything without a key, in plain text.** `GET https://pixabay.com/api/?q=concrete&per_page=3`
 *    answers **400** `text/plain`, 71 bytes: `[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).`
 *    The same sentence comes back for a made-up key and for an empty query, so the store checks the key before it looks at
 *    anything else.
 * 2. **It is not CORS-open.** That 400 carried no `access-control-allow-origin`, even with an `Origin` header, so a panel
 *    could not call this store directly even if it had a key. The relay is mandatory here, unlike Openverse where it was
 *    only needed for the bytes.
 * 3. **The key lives in the relay** (PH15, model a): `requireApiKey` reads `PIXABAY_API_KEY` in one place, and this
 *    adapter is handed the value — it never looks at the environment itself.
 *
 * The answer shape below is **documented, not measured**, because a probe without a key cannot see it: `hits[]` with `id`,
 * `pageURL`, `tags`, `previewURL`, `webformatURL`, `webformatWidth/Height`, `largeImageURL`, `imageWidth/imageHeight`,
 * `imageSize`, `user`, plus `total`, `totalHits`. `fixtures/search-concrete.json` follows that document and says so in its
 * own `_note`. Every case in `adapter.test.ts` runs against it; `live.test.ts` is the tripwire that will correct it the
 * first time a real key is set.
 *
 * A photo is not a PBR set: no normal, roughness or AO map, and the store declares none.
 */
import { createCache, createLimiter, withRetry } from "../../framework/src/catalogue.js";
import { checkMaterialImage, readImageHeader } from "../../framework/src/image.js";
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
import { ProviderNotFound } from "../../framework/src/types.js";
import providerFile from "./provider.json";

export const ORIGIN = "https://pixabay.com";

/** The one endpoint: `/api/` answers both a search (`q`) and a single record (`id`). */
export const API = `${ORIGIN}/api/`;

/**
 * 24, the editor's own page, in one request. The store documents `per_page` from 3 to 200, so 24 is inside its range —
 * unlike Openverse, where 24 was a hard 401 and one panel page had to be read from two. **Unverified without a key**, which
 * is exactly what `live.test.ts` checks first.
 */
export const PER_PAGE = 24;

/** The material library's per-image ceiling (see the Poly Haven adapter's note). */
export const MAX_IMAGE_BYTES = 2_999_982;

/** The editor's material window: 64–4096 px a side (`PLUGIN_IMPORT_LIMITS`). */
export const MIN_SIDE = 64;
export const MAX_SIDE = 4096;

/** The licence every row comes back under: Pixabay's own, not CC0. */
export const LICENCE = "Pixabay Content License";

export const USER_AGENT = "PenteractPixabayMaterials/0.1 (+https://penteract.example/plugins/pixabay)";

/** The store allows 100 requests a minute for a key; this adapter asks for less than half of that. */
export const REQUESTS_PER_SECOND = 2;

export interface PhotoRecord {
  readonly id: string;
  /** The store's tags are one comma-separated string; `title` is the first two, because a hit has no title field. */
  readonly title: string;
  readonly tags: readonly string[];
  readonly creator: string;
  readonly pageUrl: string;
  readonly width: number;
  readonly height: number;
  readonly size: number;
  /** 640 px wide: the card image. */
  readonly cardUrl: string;
  /** 1280 px wide: what is imported. */
  readonly fileUrl: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** A hit has no title, so its tags are its name: `"concrete, wall, grey"` becomes `concrete, wall`. */
export function titleOf(tags: string): string {
  const parts = tags
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.slice(0, 2).join(", ");
}

/** One hit as this adapter wants it. A row without an id, a file URL or a card URL is not a photo. */
export function parseHit(raw: unknown): PhotoRecord | null {
  if (!isRecord(raw)) return null;
  const id = text(raw["id"]);
  const fileUrl = text(raw["largeImageURL"]);
  const cardUrl = text(raw["webformatURL"]);
  if (!id || !fileUrl || !cardUrl) return null;
  const tags = text(raw["tags"]);
  const title = titleOf(tags) || `Pixabay photo ${id}`;
  return {
    id,
    title,
    tags: tags
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, 4),
    creator: text(raw["user"]),
    pageUrl: text(raw["pageURL"]),
    width: count(raw["imageWidth"]) || count(raw["webformatWidth"]),
    height: count(raw["imageHeight"]) || count(raw["webformatHeight"]),
    size: count(raw["imageSize"]),
    cardUrl,
    fileUrl,
  };
}

export interface SearchPage {
  readonly photos: readonly PhotoRecord[];
  readonly total: number;
}

/**
 * A search answer: `{ total, totalHits, hits }`.
 *
 * The store's own refusal is **not** JSON — it is the plain-text `[ERROR 400] …` sentence — so a non-JSON body is refused
 * with a sentence naming the setting rather than a parse error.
 */
export function parseSearch(payload: unknown): SearchPage {
  if (!isRecord(payload)) throw new Error("Pixabay's search answer is no longer an object.");
  const rows = payload["hits"];
  if (!Array.isArray(rows)) throw new Error("Pixabay's search answer no longer carries a list of hits.");
  return {
    photos: rows.flatMap((row) => {
      const photo = parseHit(row);
      return photo ? [photo] : [];
    }),
    total: count(payload["totalHits"]) || count(payload["total"]),
  };
}

/** The API URL for one page of one query. The key is a parameter — Pixabay has no header form — so it must never log. */
export function searchUrl(query: string, page: number, key: string, base = API): string {
  const params = new URLSearchParams({
    key,
    q: query.trim(),
    image_type: "photo",
    per_page: String(PER_PAGE),
    page: String(Math.max(1, page)),
  });
  return `${base}?${params.toString()}`;
}

/** The API URL for one record, by id: `?id=` answers `hits` with that one row. */
export function recordUrl(id: string, key: string, base = API): string {
  const params = new URLSearchParams({ key, id });
  return `${base}?${params.toString()}`;
}

/** A record as the contract's raw asset. */
export function rawOf(photo: PhotoRecord): RawAsset {
  return {
    id: photo.id,
    title: photo.title,
    kind: "material",
    creator: photo.creator,
    provider: "Pixabay",
    width: photo.width,
    height: photo.height,
    licence: LICENCE,
    releasedAt: "",
  };
}

/** A card, drawn from what the store said — the photographer is the store's own `user`. */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const title = String(raw.title ?? id);
  const creator = text(raw["creator"]);
  const width = count(raw["width"]);
  const height = count(raw["height"]);
  const who = creator ? `by ${creator}` : "Pixabay";
  return {
    id,
    title: title.length > 60 ? `${title.slice(0, 57)}…` : title,
    subtitle: `${who} · Pixabay Content License${width && height ? ` · ${width}×${height}` : ""}`.slice(0, 120),
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
  };
}

/** Why a photo cannot be a material, or nothing when it can. Refused by name before a byte is downloaded. */
export function sizeRefusal(photo: PhotoRecord): string | null {
  const { width, height } = photo;
  if (!width || !height) return null;
  if (width < MIN_SIDE || height < MIN_SIDE)
    return `Pixabay's “${photo.title}” is ${width}×${height} pixels; a material must be at least ${MIN_SIDE} pixels a side, so it is not imported.`;
  if (width > MAX_SIDE || height > MAX_SIDE)
    return `Pixabay's “${photo.title}” is ${width}×${height} pixels; a material may be at most ${MAX_SIDE} pixels a side, so it is not imported at full size.`;
  return null;
}

/** The sentence for a plain-text refusal: the store's own words, and what to do about them. */
export function refusalOf(status: number, body: string, what: string): string {
  const said = body.trim().replace(/\s+/g, " ").slice(0, 180);
  if (status === 400 && /api key/i.test(said))
    return `Pixabay refused ${what} because the relay's key is missing or not valid: ${said} Set PIXABAY_API_KEY on the relay and search again.`;
  if (status === 429)
    return `Pixabay refused ${what} because the key's hourly limit is spent: ${said || "the store said nothing more"}`;
  return `Pixabay refused ${what} with ${status}: ${said || "the store said nothing"}`;
}

export interface PixabayOptions {
  /** The relay's key. PH15 model (a): read once by the relay, never by this adapter. */
  readonly apiKey?: string;
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly origin?: string;
  readonly requestsPerSecond?: number;
}

export function createPixabayAdapter(options: PixabayOptions = {}): ProviderAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const base = options.origin ? `${options.origin}/api/` : API;
  const key = options.apiKey ?? "";
  const limit = createLimiter(options.requestsPerSecond ?? REQUESTS_PER_SECOND, now);
  const pages = createCache<SearchPage>(32);
  const records = createCache<PhotoRecord>(32);
  const files = createCache<Uint8Array>(6);

  const get = async (url: string, what: string, accept: string): Promise<Response> => {
    await limit();
    return withRetry(
      async () => {
        const response = await send(url, { headers: { "user-agent": USER_AGENT, accept } });
        if (response.status === 404) throw new ProviderNotFound(`Pixabay has no ${what} any more.`);
        if (response.status === 400 || response.status === 401 || response.status === 429) {
          // The store's refusals are plain text, not JSON: the sentence is the whole answer.
          throw new Error(refusalOf(response.status, await response.text().catch(() => ""), what));
        }
        if (!response.ok) throw new Error(`Pixabay answered ${response.status} for ${what}.`);
        return response;
      },
      {
        retries: 2,
        backoffMs: 1000,
        // A spent quota or a bad key is an answer, not a fault: asking again cannot change it, and it would spend more.
        retryable: (error) =>
          !(error instanceof ProviderNotFound) && !/\brefused\b/.test(error instanceof Error ? error.message : String(error)),
      },
    );
  };

  const pageOf = async (query: string, page: number): Promise<SearchPage> => {
    const cacheKey = `${query.trim().toLowerCase()}|${page}`;
    const cached = pages.get(cacheKey);
    if (cached) return cached;
    const response = await get(searchUrl(query, page, key, base), `“${query.trim() || "everything"}” page ${page}`, "application/json");
    return pages.set(cacheKey, parseSearch(await response.json()));
  };

  const photoOf = async (id: string): Promise<PhotoRecord> => {
    const cached = records.get(id);
    if (cached) return cached;
    const response = await get(recordUrl(id, key, base), `the photo “${id}”`, "application/json");
    const page = parseSearch(await response.json());
    const photo = page.photos[0];
    if (!photo) throw new ProviderNotFound(`Pixabay has no photo “${id}”.`);
    return records.set(id, photo);
  };

  const imageOf = async (url: string, what: string): Promise<Uint8Array> => {
    const cached = files.get(url);
    if (cached) return cached;
    const response = await get(url, what, "image/*");
    return files.set(url, new Uint8Array(await response.arrayBuffer()));
  };

  return {
    id: "pixabay",
    label: providerFile.label,
    homepage: providerFile.homepage,
    licence: providerFile.licence,
    // PH15: the relay draws this on every card, so a person can see whose key the search spends.
    keyTag: providerFile.key.tag,
    limits: { requestsPerSecond: REQUESTS_PER_SECOND, userAgent: USER_AGENT, retries: 2 },
    kinds: providerFile.kinds as readonly ProviderKind[],
    // No facets. The store's `category` values (`backgrounds`, `buildings`, `industry`, …) are its own vocabulary and do
    // not map honestly onto the editor's twelve neutral nouns, so a filter would be a guess; the search box is the shelf.
    facets: {} as Readonly<Record<string, readonly ProviderFacetValue[]>>,

    async search(input: SearchInput): Promise<SearchAnswer> {
      // An empty query asks the store nothing: without words Pixabay returns its popular photos, and a shelf of random
      // photographs under one "search" box is not a search.
      if (!input.query.trim()) return { assets: [], total: 0 };
      const answer = await pageOf(input.query, input.page);
      for (const photo of answer.photos) records.set(photo.id, photo);
      return { assets: answer.photos.map(rawOf), total: answer.total };
    },

    async detail(id): Promise<RawAsset> {
      return rawOf(await photoOf(id));
    },

    mapAsset: cardOf,

    /**
     * The 1280 px `largeImageURL`, through this relay.
     *
     * Two refusals with sentences: a photo outside the editor's 64–4096 px window (before the download) and a file over
     * the library's per-image ceiling (with its own byte count).
     */
    async material(id): Promise<NormalisedImage> {
      const photo = await photoOf(id);
      const refusal = sizeRefusal(photo);
      if (refusal) throw new Error(refusal);
      const bytes = await imageOf(photo.fileUrl, `the photo “${id}”`);
      if (bytes.byteLength > MAX_IMAGE_BYTES)
        throw new Error(
          `Pixabay's file for “${photo.title}” is ${bytes.byteLength} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image (base64 adds a third).`,
        );
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      const shape = checkMaterialImage(read.header);
      if (!shape.ok) throw new Error(shape.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },

    async sky(): Promise<NormalisedImage> {
      throw new Error("Pixabay publishes photographs, not sky panoramas, so there is no sky to import.");
    },

    /** The 640 px `webformatURL`: the card image, instead of 24 full photographs. */
    async preview(id): Promise<NormalisedImage> {
      const bytes = await imageOf((await photoOf(id)).cardUrl, `the card image of “${id}”`);
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },
  };
}

/** The adapter a relay builds once it has a key. */
export const pixabayFor = (apiKey: string, options: Omit<PixabayOptions, "apiKey"> = {}): ProviderAdapter =>
  createPixabayAdapter({ ...options, apiKey });
