/**
 * PH18 — Pexels' adapter: the second keyed store, built while Pexels' key desk is shut.
 *
 * The terms were read on 2026-12-08 (`docs/CAPABILITIES.md` F44) and they allow exactly what this depot does: no rule asks
 * for a hotlink, the help centre *asks for* a response cache ("24 hours is a good amount of time to cache responses for"),
 * and credit is optional in the terms and requested by the guidelines. What stopped PH18 was that **no key can be
 * issued**: `pexels.com/api` says, twice, "New API key issuance is currently paused and cannot be requested."
 *
 * So this file is read from the store's own documentation (2026-12-12: `pexels.com/api/documentation/`), and it says so:
 *
 * 1. `GET https://api.pexels.com/v1/search?query=…&per_page=24&page=1` with `Authorization: <key>` returns
 *    `{ page, per_page, total_results, photos[] }`; the documented `per_page` maximum is **80**, so 24 fits.
 * 2. A photo is `{ id, width, height, url, photographer, alt, src: { original, large2x, large, medium, small, … } }`.
 * 3. `GET https://api.pexels.com/v1/photos/{id}` answers one photo — a detail call that needs no search.
 * 4. The default limit is 200 requests an hour and 20,000 a month, and the quota headers only come on 2xx answers.
 *
 * The key travels in a header here (Pixabay's is a query parameter), which is why `dev.mjs` and the relay never log it and
 * why the adapter is handed the value rather than reading the environment (PH15, model a).
 *
 * A photo is not a PBR set: no normal, roughness or AO map, and this store declares none.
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

export const ORIGIN = "https://www.pexels.com";

/** The API host: every request is one of its `/v1/` routes. */
export const API = "https://api.pexels.com";

/** 24, the editor's own page. The store documents `per_page` up to 80, so one request fills one page. */
export const PER_PAGE = 24;

/** The material library's per-image ceiling (see the Poly Haven adapter's note). */
export const MAX_IMAGE_BYTES = 2_999_982;

/** The editor's material window: 64–4096 px a side (`PLUGIN_IMPORT_LIMITS`). */
export const MIN_SIDE = 64;
export const MAX_SIDE = 4096;

/** The licence every row comes back under: Pexels' own, not CC0. */
export const LICENCE = "Pexels License";

export const USER_AGENT = "PenteractPexelsMaterials/0.1 (+https://penteract.example/plugins/pexels)";

/** The documented ceiling is 200 an hour; this asks for far less, and the relay's per-client cap is the editor's 30/min. */
export const REQUESTS_PER_SECOND = 1;

export interface PhotoRecord {
  readonly id: string;
  /** `alt` when the store has one, otherwise the photographer's name. Pexels has no tags. */
  readonly title: string;
  readonly creator: string;
  readonly pageUrl: string;
  readonly width: number;
  readonly height: number;
  /** `src.medium`, 350 px wide: the card image. */
  readonly cardUrl: string;
  /** `src.large2x`, 1880 px wide: what is imported, and inside the editor's 4096 px ceiling. */
  readonly fileUrl: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** The `src` object's URLs, named so a missing one is a refusal rather than an `undefined` fetch. */
function sourcesOf(raw: Record<string, unknown>): { card: string; file: string } {
  const src = isRecord(raw["src"]) ? raw["src"] : {};
  return { card: text(src["medium"]), file: text(src["large2x"]) || text(src["large"]) };
}

/** One photo as this adapter wants it. A row without an id and both images is not a photo. */
export function parsePhoto(raw: unknown): PhotoRecord | null {
  if (!isRecord(raw)) return null;
  const id = text(raw["id"]);
  const { card, file } = sourcesOf(raw);
  if (!id || !card || !file) return null;
  const creator = text(raw["photographer"]);
  const alt = text(raw["alt"]);
  return {
    id,
    title: alt || (creator ? `Photo by ${creator}` : `Pexels photo ${id}`),
    creator,
    pageUrl: text(raw["url"]),
    width: count(raw["width"]),
    height: count(raw["height"]),
    cardUrl: card,
    fileUrl: file,
  };
}

export interface SearchPage {
  readonly photos: readonly PhotoRecord[];
  readonly total: number;
}

/** A search answer: `{ page, per_page, total_results, photos[] }`. */
export function parseSearch(payload: unknown): SearchPage {
  if (!isRecord(payload)) throw new Error("Pexels' search answer is no longer an object.");
  const rows = payload["photos"];
  if (!Array.isArray(rows)) throw new Error("Pexels' search answer no longer carries a list of photos.");
  return {
    photos: rows.flatMap((row) => {
      const photo = parsePhoto(row);
      return photo ? [photo] : [];
    }),
    total: count(payload["total_results"]),
  };
}

/** The API URL for one page of one query. No key in the URL: Pexels takes a header. */
export function searchUrl(query: string, page: number, base = API): string {
  const params = new URLSearchParams({
    query: query.trim(),
    per_page: String(PER_PAGE),
    page: String(Math.max(1, page)),
  });
  return `${base}/v1/search?${params.toString()}`;
}

/** One photo by id: its own route, so no search is spent to open a card. */
export function photoUrl(id: string, base = API): string {
  return `${base}/v1/photos/${encodeURIComponent(id)}`;
}

/** A record as the contract's raw asset. */
export function rawOf(photo: PhotoRecord): RawAsset {
  return {
    id: photo.id,
    title: photo.title,
    kind: "material",
    creator: photo.creator,
    provider: "Pexels",
    width: photo.width,
    height: photo.height,
    licence: LICENCE,
    releasedAt: "",
  };
}

/** A card, drawn from what the store said. The credit is the guidelines' sentence, in short. */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const title = String(raw.title ?? id);
  const creator = text(raw["creator"]);
  const width = count(raw["width"]);
  const height = count(raw["height"]);
  const who = creator ? `Photo by ${creator}` : "Pexels";
  return {
    id,
    title: title.length > 60 ? `${title.slice(0, 57)}…` : title,
    subtitle: `${who} · Pexels License${width && height ? ` · ${width}×${height}` : ""}`.slice(0, 120),
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
  };
}

/**
 * Why a photo cannot be a material, or nothing when it can — refused by name before a byte is downloaded.
 *
 * Only the **smaller** bound is judged here. `width`/`height` are the store's *original* photograph, and what this adapter
 * serves is `src.large2x`, which the store caps near 1880 px whatever the original was; refusing a 6000 px photograph would
 * refuse a perfectly good 1880 px file. The upper bound is still enforced on the bytes that arrive (`checkMaterialImage`),
 * so a served file over 4096 px is refused after the download with its own dimensions.
 */
export function sizeRefusal(photo: PhotoRecord): string | null {
  const { width, height } = photo;
  if (!width || !height) return null;
  if (width < MIN_SIDE || height < MIN_SIDE)
    return `Pexels' “${photo.title}” is ${width}×${height} pixels; a material must be at least ${MIN_SIDE} pixels a side, so it is not imported.`;
  return null;
}

/** The sentence for a refusal. Pexels answers JSON, so its own `error` is quoted when there is one. */
export function refusalOf(status: number, body: string, what: string): string {
  let said = body.trim().replace(/\s+/g, " ").slice(0, 180);
  try {
    const parsed = JSON.parse(body) as { error?: unknown; message?: unknown };
    const sentence = text(parsed.error) || text(parsed.message);
    if (sentence) said = sentence.slice(0, 180);
  } catch {
    // Not JSON: the store's own words are still the best sentence there is.
  }
  if (status === 401 || status === 403)
    return `Pexels refused ${what} because the relay's key is missing or not valid: ${said || "the store said nothing more"}. Set PEXELS_API_KEY on the relay and search again.`;
  if (status === 429)
    return `Pexels refused ${what} because the key's hourly limit is spent: ${said || "the store said nothing more"}`;
  return `Pexels refused ${what} with ${status}: ${said || "the store said nothing"}`;
}

export interface PexelsOptions {
  /** The relay's key. PH15 model (a): read once by the relay, never by this adapter. */
  readonly apiKey?: string;
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly origin?: string;
  readonly requestsPerSecond?: number;
}

export function createPexelsAdapter(options: PexelsOptions = {}): ProviderAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const base = options.origin ?? API;
  const key = options.apiKey ?? "";
  const limit = createLimiter(options.requestsPerSecond ?? REQUESTS_PER_SECOND, now);
  const pages = createCache<SearchPage>(32);
  const records = createCache<PhotoRecord>(32);
  const files = createCache<Uint8Array>(6);

  const get = async (url: string, what: string, accept: string): Promise<Response> => {
    await limit();
    return withRetry(
      async () => {
        const response = await send(url, {
          // The key is a header, so it never appears in a URL, a cache key or a log line.
          headers: { authorization: key, "user-agent": USER_AGENT, accept },
        });
        if (response.status === 404) throw new ProviderNotFound(`Pexels has no ${what} any more.`);
        if (response.status === 401 || response.status === 403 || response.status === 429) {
          throw new Error(refusalOf(response.status, await response.text().catch(() => ""), what));
        }
        if (!response.ok) throw new Error(`Pexels answered ${response.status} for ${what}.`);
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
    const response = await get(searchUrl(query, page, base), `“${query.trim() || "everything"}” page ${page}`, "application/json");
    return pages.set(cacheKey, parseSearch(await response.json()));
  };

  const photoOf = async (id: string): Promise<PhotoRecord> => {
    const cached = records.get(id);
    if (cached) return cached;
    const response = await get(photoUrl(id, base), `the photo “${id}”`, "application/json");
    const photo = parsePhoto(await response.json());
    if (!photo) throw new ProviderNotFound(`Pexels has no photo “${id}”.`);
    return records.set(id, photo);
  };

  const imageOf = async (url: string, what: string): Promise<Uint8Array> => {
    const cached = files.get(url);
    if (cached) return cached;
    const response = await get(url, what, "image/*");
    return files.set(url, new Uint8Array(await response.arrayBuffer()));
  };

  return {
    id: "pexels",
    label: providerFile.label,
    homepage: providerFile.homepage,
    licence: providerFile.licence,
    // PH15: the relay draws this on every card, so a person can see whose key the search spends.
    keyTag: providerFile.key.tag,
    limits: { requestsPerSecond: REQUESTS_PER_SECOND, userAgent: USER_AGENT, retries: 2 },
    kinds: providerFile.kinds as readonly ProviderKind[],
    // No facets. The store's filters (`orientation`, `size`, `color`) narrow a photograph, not a material, and the editor's
    // facet vocabulary is the twelve neutral nouns (bricks, wood, …) — a mapping would be a guess. The search box is the shelf.
    facets: {} as Readonly<Record<string, readonly ProviderFacetValue[]>>,

    async search(input: SearchInput): Promise<SearchAnswer> {
      // An empty query asks the store nothing: `search` needs words, and a shelf of popular photographs is not a search.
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
     * The 1880 px `large2x` file through this relay.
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
          `Pexels' file for “${photo.title}” is ${bytes.byteLength} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image (base64 adds a third).`,
        );
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      const shape = checkMaterialImage(read.header);
      if (!shape.ok) throw new Error(shape.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },

    async sky(): Promise<NormalisedImage> {
      throw new Error("Pexels publishes photographs, not sky panoramas, so there is no sky to import.");
    },

    /** The 350 px `src.medium`: the card image, instead of 24 full photographs. */
    async preview(id): Promise<NormalisedImage> {
      const bytes = await imageOf((await photoOf(id)).cardUrl, `the card image of “${id}”`);
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },
  };
}

/** The adapter a relay builds once it has a key. */
export const pexelsFor = (apiKey: string, options: Omit<PexelsOptions, "apiKey"> = {}): ProviderAdapter =>
  createPexelsAdapter({ ...options, apiKey });
