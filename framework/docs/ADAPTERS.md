# Writing a provider adapter

A store is an adapter. The framework owns the contract, the caps, the relay and the plugin generation; an adapter owns
its store's vocabulary and nothing else. Read [../../docs/FRAMEWORK.md](../../docs/FRAMEWORK.md) for the decisions and
[../../docs/ADDING-A-PROVIDER.md](../../docs/ADDING-A-PROVIDER.md) for the checklist.

## The interface

```ts
import type { ProviderAdapter } from "../src/types.js";

export const ambientcg: ProviderAdapter = {
  id: "ambientcg",
  label: "ambientCG",
  homepage: "https://ambientcg.com",
  licence: { id: "CC0-1.0", url: "https://docs.ambientcg.com/license", credit: "Created using … from ambientCG.com" },
  limits: { requestsPerSecond: 1, userAgent: "PenteractAmbientCG/0.1 (+https://…)", retries: 3 },
  kinds: ["material", "sky"],
  facets: { category: [{ neutral: "bricks", value: "Bricks" }] },

  async search({ kind, query, facets, page }) { /* → { assets, total, facets? } */ },
  async detail(id) { /* → the store's own record */ },
  mapAsset(raw) { /* → id, title, subtitle?, tags?, image?, detailUrl? only */ },
  async material(id) { /* → { bytes, format, width, height } already inside 64–4096 px */ },
  async sky(id) { /* → { bytes, format, width, height } already 2:1, 1024–8192 px wide */ },
  async preview(id) { /* optional: a ≤ 512 KB image a card can draw, or omit it */ },
};
```

`mapAsset` is the only place a store's words become a card: `id`, `title`, `subtitle`, `image`, `tags`, `detailUrl`.
The editor drops anything else, so an adapter that invents a field loses it silently — the contract suite asserts that
an unknown key does not reach a card.

**Every card link points at the relay.** `services.ts` refuses an `image` or `detailUrl` on a host the plugin does not
declare, and drops the whole result — so a card may not point at the store. ambientCG's adapter emits
`/v1/assets/{id}/preview.jpg`, and FX07 serves it (the colour map is 1.4 MB per card, which no grid can afford).

## Worked example: ambientCG (measured 2026-12-01)

| What the store gives | What the adapter does |
| --- | --- |
| `GET ambientcg.com/api/v3/assets?type=material&include=downloads,maps,title` (no CORS) | `search` maps each record to `{ id, title, subtitle: category, tags: maps }`; `total` is the API's `totalResults` (**2,047** materials, **440** HDRIs) |
| `downloads[]` names `1K-JPG`, `2K`, … as **ZIPs** on a CORS-open CDN | `material(id)` downloads the 1K ZIP, extracts `*_Color.jpg` (**1024×1024**), re-encodes if over 2 MB |
| an HDRI ZIP carries `*_TONEMAPPED.jpg` at **2048×1024** (2K, 1.14 MB) and 1024×512 (1K) | `sky(id)` extracts the 2K member — no tone-mapping operator, no `.exr` served, and FX07's target size is met without a resize |
| a material ZIP is 5–10 MB for one 1.44 MB image | the framework reads it by `Range`: the tail, then the directory, then that member — 3 requests, ~1.5 MB (measured) |
| the CDN URL carries a per-asset token and expires | the resolved link is cached for ten minutes; a 401/403/404/410 re-resolves `ambientcg.com/get?file=…` and retries once |
| the API has **no `category` field** (it only filters by it) | a category is the id's longest matching prefix against `/api/v3/categories`, and the builder checks the derived counts against the store's own |

## What the framework gives you

- `createRelay` — `/v1/search`, `/v1/assets/{id}`, `/v1/assets/{id}/material.jpg` or `sky.jpg`,
  `/v1/assets/{id}/preview.png`, `/v1/health`, on **each declared host**, because a provider map is keyed by hostname and
  one host answers exactly one kind (FX06's F14); `Access-Control-Allow-Origin: *`; 2 MB JSON and the image caps
  enforced on the way out; **30 requests a minute per client** with `retry-after` on the 429; a five-minute reuse cache
  with `x-relay-cache: hit`; counters on `/health` and no per-query log; a 404 or 502 with a sentence, never half an
  answer (a store's `ProviderNotFound` is a 404, not a 502).
- `createSnapshotSearch` — search over a built catalogue (`SnapshotRecord[]`), so a panel's query never reaches the
  store: words ANDed against title, id and category; the `category` facet compared exactly (one facet serves both kinds
  because the store calls both of them that); `maps` a membership test over the record's map set; `sort` the store's own
  `latest` (`releasedAt`) or `popular` (`popularity`); otherwise the catalogue's own order.
- `buildCatalogue` — paging to the store's own total, dedupe by id, a per-second limiter, exponential retry, and
  `generatedAt`.
- `captureFixture` — a recorded answer with stable key order, for the contract suite.
- `readImageHeader` / `checkMaterialImage` / `checkSkyImage` — the editor's own rules, mirrored, so a broken image is
  named before it reaches anyone.
- `generatePlugin(provider)` — `plugin.json`, one service, panel and slot per kind, refusing at generation time what
  install would refuse: > 4 filters, > 12 choices, a field outside the card list, an action outside the editor's
  vocabulary, a `settings` block, an `entry`, a `material` tag, a host with a scheme or path, an id that is not
  `vendor.name`, a label over 40 characters, a service purpose over 140 characters (the editor's cap, measured in FX08).

## Tests you get for free

```bash
npx tsc --noEmit -p tsconfig.json     # the interface and the caps are typed
npx vitest run                        # contract, relay, generator, editor acceptance
```

The suite includes: a fake store passing the whole contract; a store whose material endpoint answers with HTML failing
with a named sentence; the generator being deterministic (same provider in, byte-identical files out); and the generated
package being read back by the **editor's own** `parsePluginManifest`, `readPluginServiceDescriptor`,
`readPluginPanelDescriptor` and `readPluginSlotDescriptor`.

## What the framework does not do

- It does not run a store's own JavaScript, proxy a path it was not asked for, or forward the CDN's CORS headers.
- It does not merge stores: `All sources` is the editor's broker (`src/plugins/federation.ts`), and an adapter must not
  try to reproduce it.
- It does not promise HDR: `.hdr`/`.exr` bytes are refused by name, and a sky is an LDR equirectangular image.
