/**
 * FX05 — the provider-neutral relay: one deployment, one host name per slot.
 *
 * The editor's fetcher can only ask for a path on a declared host, and its panel binds to exactly one declared host
 * (FX05's F11), so the **host is the route**: the relay keys its providers by hostname and serves `/v1/search`,
 * `/v1/assets/{id}`, `/v1/assets/{id}/material.jpg`, `/v1/assets/{id}/sky.jpg`, `/v1/assets/{id}/preview.png` and
 * `/v1/health` on each. FX06 found why this cannot be a path segment instead: one adapter serves two kinds, and a single
 * `/search` path could only ever answer the materials panel.
 *
 * FX07 added the three things a public service needs and a local one did not: a **per-client cap** at the editor's own
 * rate (30 a minute — a relay that allows more only starves the editor), a **reuse cache** so a repeated query is cheap,
 * and **aggregate counters** on `/health` so the service can be watched without logging a single query.
 *
 * It never proxies a request it was not asked for, never forwards the CDN's headers, and always says
 * `Access-Control-Allow-Origin: *` (the CDN echoes the caller's origin, which is not the same thing — CAPABILITIES F7).
 */
import { readImageHeader, checkMaterialImage, checkSkyImage } from "./image.js";
import { MATERIAL_MAP_CHANNELS, ProviderNotFound } from "./types.js";
import type { MaterialMapChannel, ProviderAdapter, ProviderKind } from "./types.js";

export interface RelayProvider {
  readonly adapter: ProviderAdapter;
  /** Which of the adapter's kinds this host serves. A host answers one panel and no more. */
  readonly kind: ProviderKind;
  /** When the snapshot behind `search` was built; shown in the panel, because a panel cannot read settings. */
  readonly generatedAt: string;
  readonly counts: Readonly<Record<ProviderKind, number>>;
}

export interface RelayOptions {
  /** Keyed by hostname, lower case, without a port: `ambientcg-materials.example.com`. */
  readonly providers: Readonly<Record<string, RelayProvider>>;
  readonly now?: () => number;
  /** `search`/`detail` caps from the editor's own budget. */
  readonly jsonLimit?: number;
  readonly imageLimit?: number;
  readonly skyLimit?: number;
  readonly previewLimit?: number;
  /** Requests a minute per client. Default 30, the editor's own per-host budget. */
  readonly perMinute?: number;
  /** How long an answer is reused before it is rebuilt. Default five minutes. */
  readonly cacheMs?: number;
  readonly cacheEntries?: number;
  /** How a client is recognised for the cap. */
  readonly clientOf?: (request: Request) => string;
}

export interface RelayUsage {
  readonly requests: number;
  readonly searches: number;
  readonly details: number;
  readonly images: number;
  readonly refused: number;
  readonly rateLimited: number;
  readonly cacheHits: number;
}

export interface Relay {
  handle(request: Request): Promise<Response>;
  /** Aggregate counters only: no path, no query, no client is ever recorded. */
  readonly usage: RelayUsage;
}

const MEGABYTE = 1024 * 1024;
const CACHEABLE = new Set(["content-type", "cache-control", "access-control-allow-origin"]);

const json = (body: unknown, status = 200, maxAge = 300): Response => {
  const text = JSON.stringify(body);
  return new Response(text, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${maxAge}`,
      "access-control-allow-origin": "*",
    },
  });
};

const fail = (status: number, message: string, headers: Record<string, string> = {}): Response => {
  const response = json({ error: message }, status, 0);
  for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
  return response;
};

const TYPE: Readonly<Record<string, string>> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };

const SLOT_OF: Readonly<Record<ProviderKind, { slot: "materials" | "skyboxes"; file: string }>> = {
  material: { slot: "materials", file: "material.jpg" },
  sky: { slot: "skyboxes", file: "sky.jpg" },
};

const PREVIEW = "preview.png";

export function createRelay(options: RelayOptions): Relay {
  const now = options.now ?? Date.now;
  const jsonLimit = options.jsonLimit ?? 2 * MEGABYTE;
  const imageLimit = options.imageLimit ?? 8 * MEGABYTE;
  const skyLimit = options.skyLimit ?? 3 * MEGABYTE;
  const previewLimit = options.previewLimit ?? 512 * 1024;
  const perMinute = options.perMinute ?? 30;
  const cacheMs = options.cacheMs ?? 5 * 60_000;
  const cacheEntries = options.cacheEntries ?? 256;
  const clientOf =
    options.clientOf ??
    ((request: Request) =>
      (request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anonymous").split(",")[0]!.trim());

  const buckets = new Map<string, { count: number; resetAt: number }>();
  const reuse = new Map<string, { at: number; status: number; headers: Record<string, string>; body: Uint8Array }>();
  const usage = { requests: 0, searches: 0, details: 0, images: 0, refused: 0, rateLimited: 0, cacheHits: 0 };

  /** True when this client has spent its minute. The bucket is refilled by the clock, not by a timer. */
  const overBudget = (client: string): number => {
    const at = now();
    const bucket = buckets.get(client);
    if (!bucket || at >= bucket.resetAt) {
      buckets.set(client, { count: 1, resetAt: at + 60_000 });
      return 0;
    }
    bucket.count += 1;
    if (bucket.count <= perMinute) return 0;
    return Math.max(1, Math.ceil((bucket.resetAt - at) / 1000));
  };

  /** Store a 200 for reuse. Awaited, so the next request in the same tick already sees it. */
  const remember = async (key: string, response: Response): Promise<Response> => {
    if (response.status !== 200) return response;
    const headers: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      if (CACHEABLE.has(name)) headers[name] = value;
    });
    const body = new Uint8Array(await response.clone().arrayBuffer());
    reuse.delete(key);
    reuse.set(key, { at: now(), status: response.status, headers, body });
    while (reuse.size > cacheEntries) {
      const oldest = reuse.keys().next().value;
      if (oldest === undefined) break;
      reuse.delete(oldest);
    }
    return response;
  };

  const search = async (provider: RelayProvider, url: URL): Promise<Response> => {
    const adapter = provider.adapter;
    const query = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
    const page = Math.min(1000, Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1));
    const facets: Record<string, string> = {};
    for (const id of Object.keys(adapter.facets)) {
      const value = url.searchParams.get(id);
      if (value) facets[id] = value.slice(0, 40);
    }
    usage.searches += 1;
    const answer = await adapter.search({ kind: provider.kind, query, facets, page });
    // FX11: the catalogue is a snapshot of the store, so every card carries the day it was read. The panel shows tags on
    // the card and in the detail, which is where a person can see it without opening a separate page.
    const stamp = `snapshot ${provider.generatedAt.slice(0, 10)}`;
    // F33/PH06: the credit the store declares is rendered, as a tag on every card, instead of sitting in a file nobody
    // reads. The generator refuses a tag over the editor's 40-character cap, so this can never be silently dropped.
    const credit = adapter.licence.tag;
    // PH15: a keyed store's card says whose key signs the request, beside the credit and before the snapshot stamp.
    const keyTag = adapter.keyTag;
    const assets = answer.assets.slice(0, 24).map((raw) => {
      const card = adapter.mapAsset(raw);
      return { ...card, tags: [...(card.tags ?? []), ...(credit ? [credit] : []), ...(keyTag ? [keyTag] : []), stamp] };
    });
    const body = {
      total: answer.total,
      page,
      kind: provider.kind,
      assets,
      generatedAt: provider.generatedAt,
      ...(answer.facets ? { facets: answer.facets } : {}),
    };
    const text = JSON.stringify(body);
    if (text.length > jsonLimit) return fail(500, `The answer for “${query}” is larger than the 2 MB cap.`);
    return json(body);
  };

  const detail = async (provider: RelayProvider, id: string): Promise<Response> => {
    usage.details += 1;
    try {
      const raw = await provider.adapter.detail(id);
      return json({ ...provider.adapter.mapAsset(raw), generatedAt: provider.generatedAt });
    } catch (error) {
      return fail(404, error instanceof Error ? error.message : `No asset “${id}” in this store.`);
    }
  };

  const serve = async (provider: RelayProvider, id: string, file: string, asked: string): Promise<Response> => {
    const adapter = provider.adapter;
    if (file === PREVIEW) {
      if (!adapter.preview) return fail(404, `This store has no card previews.`);
      let normalised;
      try {
        normalised = await adapter.preview(id);
      } catch (error) {
        const message = error instanceof Error ? error.message : `“${id}” has no preview in this store.`;
        return fail(error instanceof ProviderNotFound ? 404 : 502, message);
      }
      const bytes = normalised.bytes;
      if (bytes.byteLength > previewLimit) return fail(502, `The preview for “${id}” is ${bytes.byteLength} bytes, over the cap.`);
      const read = readImageHeader(bytes);
      if (!read.ok) return fail(502, read.message);
      return new Response(bytes.slice().buffer, {
        status: 200,
        headers: {
          "content-type": TYPE[read.header.format] ?? "application/octet-stream",
          "content-length": String(bytes.byteLength),
          "cache-control": "public, max-age=86400",
          "access-control-allow-origin": "*",
        },
      });
    }
    const entry = (Object.keys(SLOT_OF) as ProviderKind[]).find((kind) => SLOT_OF[kind].file === file);
    if (!entry) return fail(404, `“${file}” is not a download this store serves.`);
    const kind = entry;
    if (provider.kind !== kind)
      return fail(404, `“${SLOT_OF[kind].file}” is not served on this host; it answers ${SLOT_OF[provider.kind].file} only.`);
    if (!adapter.kinds.includes(kind)) return fail(404, `This store has no ${kind} images.`);
    // FX14: a size is one the store itself declares; an undeclared one is a 404 with the list, never a silent fallback.
    const sizes = adapter.sizes ?? [];
    const size = asked.trim();
    if (size && kind === "sky")
      return fail(404, `“${SLOT_OF.sky.file}” has no size variants; the size selector belongs to a material import.`);
    if (size && sizes.length && !sizes.includes(size))
      return fail(404, `“${id}” has no “${size}” image; this store serves ${sizes.join(", ")}.`);
    let bytes: Uint8Array;
    try {
      const normalised =
        kind === "material" ? await adapter.material(id, size || undefined) : await adapter.sky(id);
      bytes = normalised.bytes;
    } catch (error) {
      const message = error instanceof Error ? error.message : `“${id}” could not be fetched from this store.`;
      return fail(error instanceof ProviderNotFound ? 404 : 502, message);
    }
    const cap = kind === "sky" ? skyLimit : imageLimit;
    if (bytes.byteLength > cap) return fail(502, `The ${kind} for “${id}” is ${bytes.byteLength} bytes, over the cap.`);
    const read = readImageHeader(bytes);
    if (!read.ok) return fail(502, read.message);
    const shape = kind === "sky" ? checkSkyImage(read.header) : checkMaterialImage(read.header);
    if (!shape.ok) return fail(502, shape.message);
    // `.slice()` copies into a plain ArrayBuffer, which is the `BodyInit` TypeScript accepts for a typed array.
    return new Response(bytes.slice().buffer, {
      status: 200,
      headers: {
        "content-type": TYPE[read.header.format] ?? "application/octet-stream",
        "content-length": String(bytes.byteLength),
        "cache-control": "public, max-age=86400",
        "access-control-allow-origin": "*",
      },
    });
  };

  /**
   * PH03: one extra map of a texture, at `/v1/assets/{id}/map/{channel}` (with the same `?size=` rule as the colour map).
   * A channel the store does not declare is a 404 that lists what it does serve, never a silent colour map in its place.
   */
  const serveMap = async (
    provider: RelayProvider,
    id: string,
    channel: string,
    asked: string,
  ): Promise<Response> => {
    const adapter = provider.adapter;
    if (provider.kind !== "material")
      return fail(404, `This host serves ${provider.kind} images; a texture's other maps belong to a materials host.`);
    const channels = adapter.materialMaps ?? [];
    if (!channels.length || !adapter.materialMap)
      return fail(404, `This store serves one image per texture; it has no extra maps.`);
    if (!(MATERIAL_MAP_CHANNELS as readonly string[]).includes(channel) || !channels.includes(channel as MaterialMapChannel))
      return fail(404, `“${channel}” is not a map this store serves; it offers ${channels.join(", ")}.`);
    const sizes = adapter.sizes ?? [];
    const size = asked.trim();
    if (size && sizes.length && !sizes.includes(size))
      return fail(404, `“${id}” has no “${size}” image; this store serves ${sizes.join(", ")}.`);
    let bytes: Uint8Array;
    try {
      bytes = (await adapter.materialMap(id, channel as MaterialMapChannel, size || undefined)).bytes;
    } catch (error) {
      const message = error instanceof Error ? error.message : `“${id}” has no ${channel} in this store.`;
      return fail(error instanceof ProviderNotFound ? 404 : 502, message);
    }
    if (bytes.byteLength > imageLimit)
      return fail(502, `The ${channel} for “${id}” is ${bytes.byteLength} bytes, over the cap.`);
    const read = readImageHeader(bytes);
    if (!read.ok) return fail(502, read.message);
    const shape = checkMaterialImage(read.header);
    if (!shape.ok) return fail(502, shape.message);
    return new Response(bytes.slice().buffer, {
      status: 200,
      headers: {
        "content-type": TYPE[read.header.format] ?? "application/octet-stream",
        "content-length": String(bytes.byteLength),
        "cache-control": "public, max-age=86400",
        "access-control-allow-origin": "*",
      },
    });
  };

  /**
   * PH10: a store's set archive, at `/v1/assets/{id}/set.zip`.
   *
   * The relay does not open it — the editor does — so its only jobs are the host's, the size rule's, and proving the
   * answer really is a zip: a store that answers an HTML error page with a 200 must not look like a set. The cap is the
   * image cap, because the editor reads an archive through its image-sized request budget.
   */
  const serveArchive = async (provider: RelayProvider, id: string, asked: string): Promise<Response> => {
    const adapter = provider.adapter;
    if (provider.kind !== "material")
      return fail(404, `This host serves ${provider.kind} images; a set archive belongs to a materials host.`);
    if (!adapter.materialArchive || !adapter.materialZip)
      return fail(404, `This store serves one image per map; it has no set archive.`);
    const sizes = adapter.sizes ?? [];
    const size = asked.trim();
    if (size && sizes.length && !sizes.includes(size))
      return fail(404, `“${id}” has no “${size}” archive; this store serves ${sizes.join(", ")}.`);
    let bytes: Uint8Array;
    try {
      bytes = (await adapter.materialZip(id, size || undefined)).bytes;
    } catch (error) {
      const message = error instanceof Error ? error.message : `“${id}” could not be fetched from this store.`;
      return fail(error instanceof ProviderNotFound ? 404 : 502, message);
    }
    if (bytes.byteLength > imageLimit)
      return fail(502, `The set archive for “${id}” is ${bytes.byteLength} bytes, over the ${imageLimit}-byte cap.`);
    // A zip starts with “PK” and a record signature; anything else is a page or a document wearing a zip's name.
    const zip = bytes.byteLength > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!zip) return fail(502, `“${id}” did not answer with a zip archive; a set is fetched as bytes, never as a page.`);
    return new Response(bytes.slice().buffer, {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-length": String(bytes.byteLength),
        "cache-control": "public, max-age=86400",
        "access-control-allow-origin": "*",
      },
    });
  };

  return {
    get usage(): RelayUsage {
      return Object.freeze({ ...usage });
    },
    async handle(request: Request): Promise<Response> {
      usage.requests += 1;
      const url = new URL(request.url);
      const host = url.hostname.toLowerCase();
      if (request.method !== "GET") {
        usage.refused += 1;
        return fail(405, "The relay answers GET only.");
      }
      const provider = options.providers[host] ?? null;
      if (!provider) {
        usage.refused += 1;
        return fail(404, `No store is served at “${host}”.`);
      }
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts[0] !== "v1") {
        usage.refused += 1;
        return fail(404, `No route for ${url.pathname}.`);
      }
      const rest = parts.slice(1);
      if (rest.length === 1 && rest[0] === "health")
        return json({
          ok: true,
          provider: provider.adapter.id,
          kind: provider.kind,
          catalogue: {
            count: provider.counts[provider.kind] ?? 0,
            generatedAt: provider.generatedAt,
            now: new Date(now()).toISOString(),
          },
          usage: { ...usage, cache: reuse.size },
        });

      const wait = overBudget(clientOf(request));
      if (wait > 0) {
        usage.rateLimited += 1;
        return fail(429, `This client has asked for more than ${perMinute} answers a minute.`, {
          "retry-after": String(wait),
        });
      }

      const key = `${host}${url.pathname}${url.search}`;
      const cached = reuse.get(key);
      if (cached && now() - cached.at < cacheMs) {
        usage.cacheHits += 1;
        return new Response(cached.body.slice(), { status: cached.status, headers: { ...cached.headers, "x-relay-cache": "hit" } });
      }

      let response: Response;
      if (rest.length === 1 && rest[0] === "search") response = await search(provider, url);
      else if (rest[0] === "assets" && rest.length === 2) response = await detail(provider, decodeURIComponent(rest[1]!));
      else if (rest[0] === "assets" && rest.length === 4 && rest[2] === "map") {
        response = await serveMap(
          provider,
          decodeURIComponent(rest[1]!),
          decodeURIComponent(rest[3]!),
          url.searchParams.get("size") ?? "",
        );
        if (response.status === 200) usage.images += 1;
      } else if (rest[0] === "assets" && rest.length === 3 && rest[2] === "set.zip") {
        response = await serveArchive(provider, decodeURIComponent(rest[1]!), url.searchParams.get("size") ?? "");
        if (response.status === 200) usage.images += 1;
      } else if (rest[0] === "assets" && rest.length === 3) {
        response = await serve(provider, decodeURIComponent(rest[1]!), rest[2]!, url.searchParams.get("size") ?? "");
        if (response.status === 200) usage.images += 1;
      } else {
        usage.refused += 1;
        return fail(404, `No route for ${url.pathname}.`);
      }
      if (response.status >= 400) usage.refused += 1;
      return await remember(key, response);
    },
  };
}

/** Exposed for the generated descriptors: the editor's own naming, so a card and a slot cannot drift apart. */
export const relayPaths = (
  kind: ProviderKind,
): {
  search: string;
  detail: string;
  download: string;
  preview: string;
  /** PH03: one request per extra map; `?size=` is appended by the generator when the store has sizes. */
  map: (channel: MaterialMapChannel) => string;
  /** PH10: the whole set as one zip, for a store that publishes one. */
  archive: string;
  slot: "materials" | "skyboxes";
} => ({
  search: "/v1/search",
  detail: "/v1/assets/{id}",
  download: `/v1/assets/{id}/${SLOT_OF[kind].file}`,
  preview: "/v1/assets/{id}/preview.png",
  map: (channel) => `/v1/assets/{id}/map/${channel}`,
  archive: "/v1/assets/{id}/set.zip",
  slot: SLOT_OF[kind].slot,
});

/** For a store's own health page and the contract suite. */
export const relayNow = (now: () => number): string => new Date(now()).toISOString();
