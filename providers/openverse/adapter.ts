/**
 * PH16 — Openverse's adapter: the sixth store, the only one that needs no key, and the first that is a photo library.
 *
 * Every fact below was measured on 2026-12-08 and recorded in `providers/openverse/fixtures/TRANSPORT.md`:
 *
 * 1. **The API is keyless, open and CORS-open.** `GET /v1/images/?q=brick+wall&license=cc0` answers 200 JSON with
 *    `access-control-allow-origin: *` — the first candidate the roadmap found that a browser may call directly.
 * 2. **`license=cc0` is load-bearing.** Without it the same query answers `cc0, by, by-sa, by-nc-nd, by-nc-sa`, so a grid
 *    under one CC0 badge would be five licences. This adapter always sends it, and `detail` refuses a record that came
 *    back under any other licence, so an id typed by hand cannot smuggle one in.
 * 3. **Anonymous `page_size` may not exceed 20** — 24 answers **401**
 *    `{"detail":"page_size may not exceed 20 for anonymous requests"}`. The editor's page is 24, so one panel page is read
 *    from two API pages and sliced; `sliceFor` holds that arithmetic and its tests pin it.
 * 4. **`result_count` was 240 for every non-empty query tried** (“texture”, “brick”, “brick wall”, “wall”) and 0 for a
 *    nonsense one, which reads as a cap rather than a coincidence. So the shelf says “240” and never claims the library's
 *    real size.
 * 5. **The thumbnail is Openverse's own proxy**, `https://api.openverse.org/v1/images/{id}/thumb/` (52,253 B JPEG), while
 *    the full file is on the contributing site — `upload.wikimedia.org`, `live.staticflickr.com` — so the bytes still
 *    travel through this relay, and the card image does not need to leave the declared host.
 * 6. **`filesize` is often null** (flickr rows carry none), so the per-image cap is enforced on the bytes as they arrive.
 * 7. **The anonymous quota is 100 requests a minute and 1,000 a day**, reported in `x-ratelimit-*` headers.
 *
 * A photo is not a PBR set: there is no normal, roughness or AO map, and nothing here pretends otherwise — the store
 * declares no `materialMaps` and its panel says a photo is one flat image.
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

export const ORIGIN = "https://api.openverse.org";

/** The one endpoint this store has: `/v1/images/` answers both the search and a single record. */
export const IMAGES = `${ORIGIN}/v1/images`;

/** Measured 2026-12-08: 24 answers 401 “page_size may not exceed 20 for anonymous requests”. */
export const PAGE_SIZE = 20;

/** The editor's own page (`services.ts`: 24). One panel page is read from two API pages. */
export const PANEL_SIZE = 24;

/** The material library's per-image ceiling (see the Poly Haven adapter's note). */
export const MAX_IMAGE_BYTES = 2_999_982;

/** The editor's material window: 64–4096 px a side (`PLUGIN_IMPORT_LIMITS`). */
export const MIN_SIDE = 64;
export const MAX_SIDE = 4096;

/** What this adapter serves, and the only licence it will serve. */
export const LICENCE = "cc0";

export const USER_AGENT = "PenteractOpenverseMaterials/0.1 (+https://penteract.example/plugins/openverse)";

/**
 * This adapter's own promise, not the store's. The store allows 100 a minute, and one panel page is two requests, so a
 * relay that used the store's ceiling would spend a person's whole minute on two pages of a shelf.
 */
export const REQUESTS_PER_SECOND = 2;

export interface PhotoRecord {
  readonly id: string;
  readonly title: string;
  readonly creator: string;
  /** The contributing site's own name (`wikimedia`, `flickr`). */
  readonly provider: string;
  readonly licence: string;
  readonly licenceUrl: string;
  readonly width: number;
  readonly height: number;
  /** The file's size when the record says: flickr rows answer null. */
  readonly filesize: number;
  readonly fileUrl: string;
  readonly landingUrl: string;
  /** The sentence the API writes for a credit, e.g. `"Red brick wall" by Picdrome … is marked with CC0 1.0.` */
  readonly attribution: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** One result as this adapter wants it. A row without an id, a title or a URL is not a photo. */
export function parsePhoto(raw: unknown): PhotoRecord | null {
  if (!isRecord(raw)) return null;
  const id = text(raw["id"]);
  const title = text(raw["title"]);
  const fileUrl = text(raw["url"]);
  if (!id || !title || !fileUrl) return null;
  return {
    id,
    title,
    creator: text(raw["creator"]),
    provider: text(raw["provider"]),
    licence: text(raw["license"]).toLowerCase(),
    licenceUrl: text(raw["license_url"]),
    width: count(raw["width"]),
    height: count(raw["height"]),
    filesize: count(raw["filesize"]),
    fileUrl,
    landingUrl: text(raw["foreign_landing_url"]),
    attribution: text(raw["attribution"]),
  };
}

export interface SearchPage {
  readonly photos: readonly PhotoRecord[];
  readonly total: number;
  readonly page: number;
}

/** A search answer: `{ result_count, page, results }`, or a refusal with the store's own sentence. */
export function parseSearch(payload: unknown): SearchPage {
  if (!isRecord(payload)) throw new Error("Openverse's search answer is no longer an object.");
  const rows = payload["results"];
  if (!Array.isArray(rows)) throw new Error("Openverse's search answer no longer carries a list of results.");
  return {
    photos: rows.flatMap((row) => {
      const photo = parsePhoto(row);
      return photo ? [photo] : [];
    }),
    total: count(payload["result_count"]),
    page: count(payload["page"]) || 1,
  };
}

/**
 * Which API pages one panel page needs, and how many rows of the first to drop.
 *
 * 20 a page is the store's anonymous limit and 24 is the editor's page, so they never line up: panel page 1 is pages 1–2
 * of 20 (rows 0–39, taken 0–23), panel page 2 is pages 2–3 (rows 20–59, taken 24–47). Without this the shelf would skip
 * four photos on every page turn, which is the kind of bug a person reports as “the results jump”.
 */
export function sliceFor(page: number): { first: number; last: number; skip: number } {
  const start = (Math.max(1, page) - 1) * PANEL_SIZE;
  const first = Math.floor(start / PAGE_SIZE) + 1;
  const last = Math.ceil((start + PANEL_SIZE) / PAGE_SIZE);
  return { first, last, skip: start - (first - 1) * PAGE_SIZE };
}

/** The API URL for one page of one query. `license=cc0` is not a default here: it is the only thing this store may ask. */
export function searchUrl(query: string, page: number, base = IMAGES): string {
  const params = new URLSearchParams({
    q: query.trim(),
    license: LICENCE,
    page_size: String(PAGE_SIZE),
    page: String(Math.max(1, page)),
  });
  return `${base}/?${params.toString()}`;
}

/** A record as the contract's raw asset. Everything a card needs is here, so a card costs no second request. */
export function rawOf(photo: PhotoRecord): RawAsset {
  return {
    id: photo.id,
    title: photo.title,
    kind: "material",
    creator: photo.creator,
    provider: photo.provider,
    width: photo.width,
    height: photo.height,
    licence: photo.licence,
    releasedAt: "",
  };
}

/** A card, drawn only from what the store said — the credit is the API's own creator and licence. */
export function cardOf(raw: RawAsset): ProviderCard {
  const id = String(raw.id);
  const title = String(raw.title ?? id);
  const creator = text(raw["creator"]);
  const provider = text(raw["provider"]);
  const width = count(raw["width"]);
  const height = count(raw["height"]);
  const who = creator || provider || "Openverse";
  return {
    id,
    title: title.length > 60 ? `${title.slice(0, 57)}…` : title,
    subtitle: `${who} · CC0 1.0${width && height ? ` · ${width}×${height}` : ""}`.slice(0, 120),
    image: `/v1/assets/${encodeURIComponent(id)}/preview.png`,
    ...(provider ? { tags: [provider] } : {}),
  };
}

/**
 * Why a photo cannot be a material, or nothing when it can. The dimensions come from the record, so an out-of-window hit
 * is refused by name **before** a byte is downloaded — a 5,000 px photo would otherwise be fetched and thrown away.
 */
export function sizeRefusal(photo: PhotoRecord): string | null {
  const { width, height } = photo;
  if (!width || !height) return null;
  if (width < MIN_SIDE || height < MIN_SIDE)
    return `Openverse's “${photo.title}” is ${width}×${height} pixels; a material must be at least ${MIN_SIDE} pixels a side, so it is not imported.`;
  if (width > MAX_SIDE || height > MAX_SIDE)
    return `Openverse's “${photo.title}” is ${width}×${height} pixels; a material may be at most ${MAX_SIDE} pixels a side, so it is not imported at full size.`;
  return null;
}

export interface OpenverseOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly origin?: string;
  readonly requestsPerSecond?: number;
}

export function createOpenverseAdapter(options: OpenverseOptions = {}): ProviderAdapter {
  const send = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const api = options.origin ? `${options.origin}/v1/images` : IMAGES;
  const limit = createLimiter(options.requestsPerSecond ?? REQUESTS_PER_SECOND, now);
  const pages = createCache<SearchPage>(32);
  const records = createCache<PhotoRecord>(32);
  // One photo is 100 KB–1 MB and the relay serves it while the editor imports it, so a download is reused rather than
  // paid twice. Six entries is a few megabytes, and only while the isolate lives.
  const files = createCache<Uint8Array>(6);

  const get = async (url: string, what: string, accept: string): Promise<Response> => {
    await limit();
    return withRetry(
      async () => {
        const response = await send(url, { headers: { "user-agent": USER_AGENT, accept } });
        if (response.status === 404) throw new ProviderNotFound(`Openverse has no ${what} any more.`);
        // Measured 2026-12-08: the store's own thumbnail proxy answers **424** for a photo it cannot read back from the
        // contributing site, and **406** for the same photo when the request says `Accept: image/*` — it cannot satisfy
        // an image, so it says so. Neither is a relay fault or a missing record: the card shows no picture and nothing
        // else changes.
        if (response.status === 424 || response.status === 406)
          throw new ProviderNotFound(`Openverse's own proxy could not produce a thumbnail for this image.`);
        if (response.status === 401 || response.status === 429) {
          // The store's refusals are `{"detail": "…"}`; the sentence is the useful half, the JSON wrapper is not.
          const body = await response.text().catch(() => "");
          let reason = body.trim();
          try {
            const parsed: unknown = JSON.parse(body);
            if (isRecord(parsed) && typeof parsed["detail"] === "string") reason = parsed["detail"].trim();
          } catch {
            /* not JSON: the body itself is the sentence */
          }
          throw new Error(
            `Openverse refused ${what} with ${response.status}: ${reason || "the anonymous quota may be spent for today"}`,
          );
        }
        if (!response.ok) throw new Error(`Openverse answered ${response.status} for ${what}.`);
        return response;
      },
      {
        retries: 2,
        backoffMs: 1000,
        // “No such image” is an answer, not a fault: asking the store a second time cannot make the record appear, and a
        // card whose thumbnail the store cannot make should not hold the shelf for two seconds of backoff.
        retryable: (error) => !(error instanceof ProviderNotFound),
      },
    );
  };

  const pageOf = async (query: string, page: number): Promise<SearchPage> => {
    const key = `${query.trim().toLowerCase()}|${page}`;
    const cached = pages.get(key);
    if (cached) return cached;
    const response = await get(
      searchUrl(query, page, api),
      `“${query.trim() || "everything"}” page ${page}`,
      "application/json",
    );
    return pages.set(key, parseSearch(await response.json()));
  };

  const photoOf = async (id: string): Promise<PhotoRecord> => {
    const cached = records.get(id);
    if (cached) return cached;
    // The trailing slash is the store's own shape: without it the answer is a 301 to the same path with one.
    let response: Response;
    try {
      response = await get(`${api}/${encodeURIComponent(id)}/`, "an image", "application/json");
    } catch (error) {
      // The generic 404 sentence names no id; this one does, because a card is opened by id.
      if (error instanceof ProviderNotFound) throw new ProviderNotFound(`Openverse has no image “${id}”.`);
      throw error;
    }
    const photo = parsePhoto(await response.json());
    if (!photo) throw new ProviderNotFound(`Openverse has no image “${id}”.`);
    return records.set(id, photo);
  };

  const imageOf = async (url: string, what: string): Promise<Uint8Array> => {
    const cached = files.get(url);
    if (cached) return cached;
    const response = await get(url, what, "image/*");
    return files.set(url, new Uint8Array(await response.arrayBuffer()));
  };

  return {
    id: "openverse",
    label: providerFile.label,
    homepage: providerFile.homepage,
    licence: providerFile.licence,
    limits: { requestsPerSecond: REQUESTS_PER_SECOND, userAgent: USER_AGENT, retries: 2 },
    kinds: providerFile.kinds as readonly ProviderKind[],
    // No facets: the store's own `category` was null on every row read, so a picker would offer nothing real.
    facets: {} as Readonly<Record<string, readonly ProviderFacetValue[]>>,
    // No `sizes`: a photo is whatever the contributing site published. No `materialMaps`: a photo is one flat image.

    async search(input: SearchInput): Promise<SearchAnswer> {
      // An empty shelf asks the store nothing. Openverse's answer is 240 hits whatever the words are, so a search with
      // no words would fill the panel with random photographs — and in the unfiltered pages read, most of those were
      // photos whose own thumbnail the store cannot make. The panel's placeholder names what to type instead.
      if (!input.query.trim()) return { assets: [], total: 0 };
      const { first, last, skip } = sliceFor(input.page);
      const fetched: PhotoRecord[] = [];
      for (let page = first; page <= last; page += 1) fetched.push(...(await pageOf(input.query, page)).photos);
      const answer = await pageOf(input.query, first);
      const photos = fetched.slice(skip, skip + PANEL_SIZE);
      for (const photo of photos) records.set(photo.id, photo);
      return { assets: photos.map(rawOf), total: answer.total };
    },

    async detail(id): Promise<RawAsset> {
      return rawOf(await photoOf(id));
    },

    mapAsset: cardOf,

    /**
     * The photo itself, from the contributing site's own URL, through this relay.
     *
     * Three refusals, each with a sentence: a record the API returned under any licence but CC0 (never asked for, but an
     * id can be typed), a photo outside the editor's 64–4096 px window (refused before the download), and a file over the
     * library's per-image ceiling (refused with its own byte count).
     */
    async material(id): Promise<NormalisedImage> {
      const photo = await photoOf(id);
      if (photo.licence !== LICENCE)
        throw new Error(
          `Openverse lists “${photo.title}” under ${photo.licence || "no licence"}, not CC0, so this store will not import it.`,
        );
      const refusal = sizeRefusal(photo);
      if (refusal) throw new Error(refusal);
      const bytes = await imageOf(photo.fileUrl, `the photo of “${id}”`);
      if (bytes.byteLength > MAX_IMAGE_BYTES)
        throw new Error(
          `Openverse's file for “${photo.title}” is ${bytes.byteLength} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image (base64 adds a third).`,
        );
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      const shape = checkMaterialImage(read.header);
      if (!shape.ok) throw new Error(shape.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },

    async sky(): Promise<NormalisedImage> {
      throw new Error("Openverse is a photo library: it publishes no sky panoramas, so there is no sky to import.");
    },

    /** The store's own thumbnail proxy: 52,253 B at its measured size, against the relay's 512 KB preview cap. */
    async preview(id): Promise<NormalisedImage> {
      const bytes = await imageOf(`${api}/${encodeURIComponent(id)}/thumb/`, `the card image of “${id}”`);
      const read = readImageHeader(bytes);
      if (!read.ok) throw new Error(read.message);
      return { bytes, format: read.header.format, width: read.header.width, height: read.header.height };
    },
  };
}

/** The adapter the relay uses. */
export const openverse: ProviderAdapter = createOpenverseAdapter();
