# The framework contract

FX02 of [ROADMAP.md](../ROADMAP.md). This is the page a second store's adapter author implements against; it is a
claim until FX05's contract tests enforce it. The framework is part of the Material Depot, the official Penteract plugin:
the depot owns `framework/`, `relay/` and `providers/`, and each store is a source it reads, not a plugin of its own. Everything below that is a *measurement* cites
[docs/EVIDENCE.md](EVIDENCE.md) or [docs/CAPABILITIES.md](CAPABILITIES.md).

## 1. The decision, in one paragraph

One project-owned relay on **one host**, with the store in the path (`/v1/{provider}/…`), serving a **scheduled
catalogue snapshot** for search and **live-resolved detail/download** for bytes. Each store is one plugin package,
generated from `providers/<id>/provider.json`. The panel only ever names paths on its own declared host; the relay is
the only thing that talks to a store. The alternative — one deployment per store — is recorded in §3 and is not
taken now.

Why a relay at all (re-measured 2026-12-01): ambientCG's API answers `200` with **no** `Access-Control-Allow-Origin`
and its `OPTIONS` answers `200` with no CORS headers either (EVIDENCE, “CORS”), so a panel cannot read search
results. Its CDN is CORS-open but serves `application/zip`, and neither the panel nor the editor can unzip an asset
into an image. A static catalogue cannot answer `?q=` (ROADMAP G11). So Route R is required; Route S (a committed
catalogue) is only its source.

## 2. Endpoints

All paths are `GET`, public, `https`, no cookies, no credentials, no custom request headers, no request body.

| Path | Answer | Cap |
| --- | --- | --- |
| `/v1/{provider}/search?q=&<facet>=&page=1` | `{ total, page, assets: [card], generatedAt, facets? }` | JSON ≤ 2 MB |
| `/v1/{provider}/assets/{id}` | `{ id, title, subtitle, tags, image, licence, category, resolution, sourceUrl, generatedAt }` | JSON ≤ 2 MB |
| `/v1/{provider}/assets/{id}/material.jpg` | PNG/JPEG/WebP colour map | ≤ 8 MB (aim ≤ 2 MB), 64–4096 px |
| `/v1/{provider}/assets/{id}/sky.jpg` | LDR equirectangular panorama | ≤ 3 MB, 2:1 ± 2 %, 1024–8192 px wide |
| `/v1/{provider}/health` | `{ ok, provider, catalogue: { count, generatedAt } }` | JSON |

**A card is exactly what a panel can draw, and nothing else** — the editor's field map accepts only `id`, `title`,
`subtitle`, `image`, `tags`, `detailUrl` (`src/plugins/services.ts`), so:

```json
{ "id": "Fabric087", "title": "Fabric 087", "subtitle": "Fabric",
  "image": "https://<relay>/v1/ambientcg/assets/Fabric087/preview.jpg",
  "tags": ["CC0-1.0", "seamless", "1K"] }
```

Category goes in `subtitle`; licence, seamlessness and resolution go in `tags`. There is no other field, and a
descriptor that names one is refused by the editor at install time.

**Headers the relay must send:** `Access-Control-Allow-Origin: *` on every answer (never the CDN's echoed origin —
CAPABILITIES F7), `Cache-Control: public, max-age=86400` on images and `max-age=300` on search/detail,
`Content-Type` per kind, and a `404` with a one-sentence JSON body for a wrong id or path. It must **not** forward
`access-control-allow-credentials`, set cookies, or accept anything but `GET`.

**The editor's side of the budget** (fixed, not ours to raise): 20 s per request, 30 requests/minute per host with a
burst of 5, 4 requests in flight per plugin and 8 in total, 3 same-host redirects, JSON ≤ 2 MB, images ≤ 8 MB,
result pages ≤ 24. The panel asks one page at a time and offers **More results** when the descriptor declares
`search.page`.

## 3. One host or one deployment per store

**Taken: one host, provider in the path.** One bill, one TLS certificate, one privacy sentence, one cache, one place
where CORS and the editor's caps are enforced; each plugin still declares and is approved separately, so consent and
revocation stay per store.

**Measured in FX05 and binding:** the editor binds a panel to a *declared service* and refuses two manifest services on
one host (`src/plugins/manifest.ts`: “Plugin service host … is listed twice; declare one entry per host”). A store
with two slots therefore needs **two host names** for the one deployment — `ambientcg-materials.example.com` and
`ambientcg-skyboxes.example.com` — same code, same wildcard certificate, one approval each. A single host can carry
only one panel, so the generator refuses two kinds on one host by name.

**FX06 made that the routing model.** Because the editor already binds one panel to one host, and one adapter serves
two kinds, `createRelay` keys its providers **by hostname**: each host answers `/v1/search`, `/v1/assets/{id}`,
`/v1/assets/{id}/material.jpg` (or `sky.jpg`) and `/v1/health` for exactly one kind, and `search` carries `kind`. A
path-keyed relay would have served materials to the skyboxes panel.

**FX07 made it a service.** The Worker bundles both catalogues (159 KB gzipped on 2026-12-09, no KV), answers `search` from the
snapshot and everything else live, caps a client at the editor's own **30 a minute** with a `retry-after`, reuses an
answer for five minutes (`x-relay-cache: hit`), serves a **256 px card preview** so a grid is 2–3 MB instead of 34 MB,
and publishes counters on `/health` — requests, searches, details, images, refusals, rate limits, cache hits — and no
path, query or client. A store's “no such asset” is a 404 with a sentence; anything the store failed at is a 502.

**Alternative, recorded:** one deployment per store (for example `ambientcg-materials.example.com` and
`polyhaven-materials.example.com`). It buys independent failure domains and lets a store owner run their own relay;
it costs one bill, one certificate, one privacy statement and one deploy path per store, and the framework's
`provider.json` would gain a `host` rather than share one. Nothing else in the contract changes, which is the point
of writing it down before the first line of code.

## 4. Image rules (measured, not assumed)

| Kind | Source | Transform | Shipped shape |
| --- | --- | --- | --- |
| material | 1K JPG ZIP member `*_Color.jpg` (**1024×1024, 1.44 MB** for Fabric087) | re-encode to JPEG, keep aspect (ambientCG has 2:1 surfaces), cap 1024 px on the long side; ≤ 2 MB | `material.jpg` |
| sky | 1K ZIP member `*_TONEMAPPED.jpg` (**1024×512, 379 KB**, already 2:1 and LDR) | serve as-is if ≤ 3 MB, else re-encode; prefer the **2K** ZIP's tonemapped member (2048×1024) for quality | `sky.jpg` |
| preview | ZIP's `<id>.png` (**512×512 thumbnail**) or a chosen map at 256 px | re-encode | `preview.jpg` |

Two rules the extractor must follow, both from measurement:

1. Match `_Color.` (and `_TONEMAPPED.`), never the bare `<id>.png` — the bare PNG is a 512² thumbnail, not the colour
   map (CAPABILITIES F6).
2. **Never serve `.hdr`, `.exr` or any HDR member.** The sky path decodes through `Image`, the editor's
   `importSkybox` refuses HDR magic bytes by name, and a promise of HDR the pipeline cannot keep is worse than LDR.

No tone-mapping operator is needed for ambientCG (its ZIP is already tonemapped). A store that ships only `.exr`
(Poly Haven as measured) needs a real tone-map **in its adapter**, and that cost belongs to `providers/<id>/`.

## 5. Adapter interface

Every store implements this and nothing else:

```ts
export interface ProviderAdapter {
  id: string;                       // "ambientcg"; used in /v1/{provider}/
  label: string;                    // "ambientCG"
  homepage: string;                 // https://ambientcg.com
  licence: { id: string; url: string; credit: string };   // CC0-1.0 + the credit sentence
  limits: { requestsPerSecond: number; userAgent: string; retries: RetryRule[] };
  kinds: readonly ("material" | "sky")[];
  facets: Readonly<Record<string, readonly { neutral: string; value: string }[]>>;

  search(input: { query: string; facets: Record<string, string>; page: number }):
    Promise<{ assets: RawAsset[]; total: number; facets?: Record<string, Record<string, number>> }>;
  detail(id: string): Promise<RawAsset>;
  mapAsset(raw: RawAsset): ProviderCard;                 // id/title/subtitle/image/tags only
  material(id: string): Promise<NormalisedImage>;        // bytes + format + width + height
  sky(id: string): Promise<NormalisedImage>;
}
```

`RawAsset` is the store's own shape; `mapAsset` is where a store's vocabulary is translated and nowhere else.
`NormalisedImage` is bytes that already obey §4 — the framework only checks them (`magic`, dimensions, size) and
refuses with a sentence.

## 6. `provider.json` and the generator

`providers/<id>/provider.json` declares identity, licence, `source` (label, icon, accent), `kinds`, neutral `facets`
(shared id → this store's values), `sizes`, the relay host/paths and the adapter entry. The generator writes the
package's `plugin.json`, `slots/`, `services/` and `panels/` from it and **refuses at generation time** what the
editor would refuse at install: > 4 filters, > 12 choices, > 24 results, a field outside
`id/title/subtitle/image/tags/detailUrl`, an action outside `importMaterial`/`applyMaterial`/`importSkybox`, a
`settings` block, an `entry`, a `material` tag. Same input must produce byte-identical output (FX05's CI check).

## 7. Catalogue shape and freshness

A scheduled snapshot per provider, served by the relay; detail and downloads resolved **live** and re-resolved on a
403 (ambientCG's CDN URLs carry a per-asset token, measured: `…/Fabric087_PbQRcKaT/…`).

- Snapshot fields: `id`, `title`, `category`, `maps`, `licence`, `previewUrl`, per-resolution download URL **and**
  size, `generatedAt`. Nothing the panel cannot show.
- Size: 2,047 ambientCG materials + 440 HDRIs as records of that shape is well under the 2 MB answer cap, and search
  answers are projected further (only the card fields) so a 24-card page is a few KB.
- Freshness: rebuilt daily at most; `generatedAt` reaches the panel inside a `tags` entry (`snapshot 2026-12-01`),
  because a panel cannot read settings. Search and filters run over the snapshot; a missing or extra asset upstream
  is corrected on the next rebuild, and detail reports the live record.
- Politeness while building: **1 request/second**, `Retry-After` honoured, exponential backoff, a descriptive
  `User-Agent`, and a persistent cache under `.cache/` so a rerun is cheap.

## 8. Stacking: what each store must declare for the shelf

The editor owns the shelf (ROADMAP D1/D16); the framework's job is to make a store *placeable* on it:

- `source: { label, icon, accent }` — drawn on every card and in the rail. The label is the store's, the button's
  label is the editor's (**Get More Materials** / **Get More Skyboxes**).
- `kinds` — which slots this store can fill.
- `facets` — neutral id → this store's values (`category: bricks → Bricks`), so one filter narrows several stores.
- `sizes` — the import sizes the store can serve (`1k`, `2k`), for the 0.4.0 size selector.
- Search answers **may** carry `total` and `facets: { [param]: { [value]: count } }`. A store that omits them still
  works; the rail shows its count only after it answers.
- The **merge is never the store's job.** The host issues one search per installed source (each under that plugin's
  consent, host and 30/min bucket), fuses with reciprocal rank fusion `score = Σ 1/(60 + rank)` over each source's
  own order, guarantees at least one card per answering source on page 1, and routes detail/import back to the card's
  owning plugin. A relay that returned a cross-store score would be lying about relevance and is out of contract.
- A slow, failed or revoked source withholds only its own cards (8 s per-source timeout, Retry on that rail row).

**Current status:** U6/U7 — the broker and neutral facets — are **absent** from the pinned build (CAPABILITIES F9),
so this section is declared now and used in FX13. Nothing in an adapter may work around it.

## 9. Provider admission checklist

A store enters only if all six hold. Apply to ROADMAP §7's table:

1. **Licence permits this access** — CC0 alone is not enough; redistribution, automated download and serving derived
   images must each be allowed.
2. **An API or written permission** exists for the planned access, not a scraper over gallery HTML.
3. **The transport works from a panel** — CORS on the endpoint or a relay we operate.
4. **A rate limit** can be respected (documented, or a polite fixed rate we choose).
5. **Credit fits** — the required sentence can appear in the panel/README.
6. **What may be cached or re-served** is clear, and the snapshot stays inside it.

| Store | Verdict |
| --- | --- |
| ambientCG | **admitted** — CC0 1.0, API v3, no CORS so a relay is used, CDN ZIPs unpacked server-side, credit sentence available |
| Poly Haven | **admitted as the second store (FX12)** — CC0, API and CDN both `Access-Control-Allow-Origin: *` (measured), `.exr`/`.hdr` plus a 21 MB tonemapped JPEG, so its adapter must downscale and tone-map |
| CGBookcase | **blocked** — CC0, but no documented API; needs an agreed access route |
| ShareTextures | **rejected** — “Custom CC0” forbids redistribution in plugins, hotlinking and automated downloads |
| 3DTextures.me | **blocked** — CC0 fine, no API, one download per texture |
| Lazytetures | **unassessed** — URL, licence and access unverified; not a target until established |

## 10. Cost, abuse and what is logged

- **Who pays:** the project owner. One relay on a free/cheap tier; image work is a resize of an image the CDN already
  served, and the CDN's own `Cache-Control: max-age=57600` means an upstream fetch is rare after the first.
- **Abuse limit:** per-IP token bucket that keeps one client under the editor's own 30/min, plus a per-asset transform
  cache so a repeated query is a cache hit. No account, no key, no per-user identity.
- **Privacy, in one sentence for the README and the relay's own page:** *“The relay receives the search text and the
  asset id you open, keeps aggregate counters only, and stores no per-query log.”* Asset bytes are cached; queries
  are not.

## 11. Limits of this contract

- A single host can carry one panel (the measured constraint above), so a two-slot store needs two names — that is a
  cost of the editor's model, recorded rather than hidden, and it is worth an upstream task if a second store makes
  it painful.
- It is a document plus `framework/`'s suite (21 tests, FX05); FX07 is the first deployment.
- The 2K HDRI ZIP's tonemapped member size is unmeasured (FX06 records it); the 1K member is 1024×512, which meets the
  editor's 1024-px minimum exactly and is the reason the 2K path is preferred.
- RRF ordering is stable only for a fixed fixture; live stores reorder between runs, and the plan's acceptance tests
  therefore use recorded fixtures.
- Poly Haven's API listing answered 1,000 HDRIs in one page; whether that is a cap or the real count is FX12's check.
