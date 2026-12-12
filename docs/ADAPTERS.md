# Stores this plugin ships

Seven stores live in `providers/`. Six ship — ambientCG, Poly Haven, TextureCan, cgbookcase, 3DTextures.me and Openverse —
and the seventh, Pixabay, is built and packs an archive but has not had one import measured, because it needs a key (PH17). The framework, the relay and the editor are the same for all of them: if a store needs a change outside
its own folder, that is a framework leak and the bug is the leak (ROADMAP G14). FX12 measured it, and the third store added
exactly one additive contract field — see [EVIDENCE.md](EVIDENCE.md). The fourth added none: cgbookcase publishes the same
archive shape TextureCan's `materialArchive` already describes, and the one thing it needs that no store needed before — a
`Referer` on the archive request — lives in its own adapter, because the relay is what sends it. The fifth added none either:
3DTextures.me publishes no archive, so it is the second store to use PH03's `materialMaps` path — one request per map. The
sixth added none: Openverse is a photo library, so it is a plain one-image store with no maps and no size selector. The
seventh added PH15's `key` block, and nothing else; the fact that its importer has not been measured with a key is stated in
its README and in the roadmap, not smoothed over.

| Store | Plugin id | Hosts | Kinds | Search | Import | Licence | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **ambientCG** | `morematerials.ambientcg` | `ambientcg-materials.*`, `ambientcg-skyboxes.*` | material, sky | the store's own `/api/v3/assets` filtered into a bundled snapshot | a 1K ZIP ranged for its `_Color` member; a 2K ZIP ranged for `_TONEMAPPED` | CC0 1.0 | 2,047 materials, 440 HDRIs; tokenised CDN links cached ten minutes |
| **Poly Haven** | `morematerials.polyhaven` | `polyhaven-materials.*` | material | an index over the store's whole catalogue (`/assets?t=textures`, 874 rows on 2026-12-02, cached 10 min) | one CDN file: `diff_png[…].jpg`, or `Diffuse[…].jpg` on older textures (F31), at `1K` or `2K` — 2K only while the listed size fits the storable 2,999,982 B, refused by name otherwise (F30) | CC0 1.0 | textures only — no sky fits the editor (measured: `providers/polyhaven/LICENCE.md`) |
| **TextureCan** | `morematerials.texturecan` | `texturecan-materials.*` | material | the store's own `/search/{query}/{page}/`, and `/category/{name}/{page}/` to browse | one **zip** for the whole set, its URL taken from the detail page (`_color_`, `_normal_opengl_`, `_roughness_`, `_ao_`) — PH10's archive path, at `1K` or `2K` | CC0 1.0 | 650 textures; the first archive store; a 1K archive can exceed the 8 MB cap and is refused by name (F39) |
| **cgbookcase** | `morematerials.cgbookcase` | `cgbookcase-materials.*` | material | the store's keyless `/api/textures` (582 rows, cached 10 min), searched and paged in the adapter — it publishes no search endpoint | one **zip** for the whole set, `_MR_` in its name, entries `{Stem}_{N}K_{Map}.png` (`_BaseColor`, `_Normal`, `_Roughness`, `_AO`); the URL comes from the page's `t=` and the volume host answers only a `Referer: https://www.cgbookcase.com/` | CC0 1.0 | the second archive store; 1K fits, 2K usually does not, and both are refused **by name** over 8,388,608 B (PH12) |
| **Pixabay** | `morematerials.pixabay` | `pixabay-materials.*` | material | the store's `/api/`, one page of **24** in one request (documented range 3–200), `q` from the search box, no facets | the **1280 px** `largeImageURL`, one photo; the card is the **640 px** `webformatURL` | Pixabay Content License (not CC0) | the first **keyed** store: `PIXABAY_API_KEY` in the relay, a 51-character disclosure on consent and `operator's key` on every card; **import not yet measured** (PH17) |
| **Pexels** | `morematerials.pexels` | `pexels-materials.*` | material | the store's `/v1/search`, one page of **24** in one request (documented maximum 80), `query` from the search box, no facets | the **1880 px** `src.large2x`, one photo; the card is the **350 px** `src.medium`; `GET /v1/photos/{id}` opens one photo without a search | Pexels License (not CC0), credited on every card | the second **keyed** store: `PEXELS_API_KEY` in the relay, sent as an `Authorization` header, `operator's key` on every card; the terms pass (no hotlink rule, a cache asked for) but **no key can be issued**, so its import is documented, not measured (PH18) |
| **Openverse** | `morematerials.openverse` | `openverse-materials.*` | material | the store's own `/v1/images/?q=&license=cc0`, 20 rows a page (over 20 is a 401), so one 24-row panel page is two API pages | one **photo**: `/v1/images/{id}/` gives the record, its `url` is on the contributing site (flickr, wikimedia) and is fetched through this relay; the card image is the store's own thumbnail proxy | CC0 1.0 only — `license=cc0` on every search and a per-record refusal for anything else | the first photo store; no maps, no size selector, 240 hits a query (a cap) and 1,000 requests a day anonymously (PH16) |
| **3DTextures.me** | `morematerials.3dtextures` | `3dtextures-materials.*` | material | the store's own WordPress REST (`/posts?search=`, `X-WP-Total`, 24 a page) with its category filter by term id (`/categories`, 12 slugs declared) | **one request per map**, from the post's public Drive folder: `embeddedfolderview` names the entries, then `uc?export=download&id=` per file — `_basecolor`, `_normal`, `_roughness`, `_ambientOcclusion`, and the 2016-era `_COLOR`/`_NORM`/`_ROUGH`/`_OCC` | CC0 1.0 | the first map-only store since Poly Haven and the first whose bytes are a Drive folder; no archive, no size selector, and one 1024×1024 set is ~76 % of the library budget (PH13) |

## The contract, in one paragraph

A store answers `search(input)`, `detail(id)`, `mapAsset(raw)`, `material(id)`, `sky(id)` and optionally `preview(id)`
and — PH03 — `materialMaps` (which extra maps it serves) with `materialMap(id, channel, size)`. The channel names are the
editor's own (`normalMap`, `roughnessMap`, `aoMap`), the relay serves them at `/v1/assets/{id}/map/{channel}` and the
generator writes them as the descriptor's `download.maps`, so a set needs no new vocabulary at any layer. A store that
declares none is unaffected: no `download.maps` is written and the relay answers 404
(`framework/src/types.ts`). It declares its identity, licence, kinds, facets, relay host and panels in `provider.json`.
The framework turns that file into a plugin, the relay serves the panels, the editor draws what the relay returns. Nothing
in `framework/` names a store: `grep -ri "ambientcg\|polyhaven" framework/src` finds nothing but comments about the two
stores in tests.

## What each store costs the framework

| Store | Files added | Framework edits | Editor edits |
| --- | --- | --- | --- |
| ambientCG | `providers/ambientcg/` (adapter, provider.json, fixtures, icon, package entry) | none | none |
| Poly Haven | `providers/polyhaven/` (adapter, provider.json, relay entry, dev shim, icon, package entry, licence, transport notes) | **one move**: the packer left `providers/ambientcg/package.ts` for `framework/tooling/pack.ts`, because a second store would otherwise copy 120 lines of packaging | **one method**: `pluginContributions` in `src/plugins/host.ts` reads `all("panels")` instead of the winner-takes-all `list("panels")`, because both stores name their panel “materials” and the second install hid the first one's button |
| TextureCan | `providers/texturecan/` (adapter, `unzip.ts`, provider.json with `materialArchive`, fixtures, icon, package, relay, licence, README) | **one additive field**: `materialArchive` → `download.archive`; `readZipArchive` gained deflated entries because the real archive is method 8 | **one fix**: the panel's channel boxes also come from `download.archive.maps`, or an archive store offered no maps |
| cgbookcase | `providers/cgbookcase/` (adapter, `entry.ts` over the framework's zip reader, provider.json, fixtures, icon, package, relay, dev shim, licence, README) | **no contract change**; **one move**: the PNG writer four icon files each carried moved to `framework/tooling/png.ts` (byte-identical output, proven by the archive digests) | **one widening**: `readZipArchive` in `src/core/zip.ts` now reads a streamed entry (general-purpose flag bit 3, sizes in a data descriptor), because every entry of this store's archives is written that way and the central directory already carries what the reader needs. `readZip` still refuses it, so packages are unaffected |
| 3DTextures.me | `providers/3dtextures/` (adapter, provider.json with `materialMaps`, fixtures, icon, package, relay, dev shim, licence, README) | **none** — PH03's `materialMaps` path and PH13's Drive download are both inside the adapter | **none**: the panel's channel boxes already come from `download.maps`, so a per-map store needs no editor change |
| Openverse | `providers/openverse/` (adapter, provider.json, fixtures, icon, package, relay, dev shim, licence, README) | **none** — a one-image store is the shape ambientCG started with | **none**: no maps, no sizes, no filters, so the descriptor is a plain download |
| Pixabay | `providers/pixabay/` (adapter, provider.json with a `key` block, fixtures, icon, package, relay, dev shim, licence, README) | **PH15's `key` block**, `framework/src/keys.ts`, and one `keyTag` line in the relay | **none**: the key never leaves the relay |

### Filter values are slugs, labels are prose

The editor accepts only letters, digits, `_`, `.` and `-` in a filter choice **value** (`src/plugins/panels.ts`), so Poly
Haven's categories — `Brick & Block`, `Ground & Terrain` — are declared as `brick-block`, `ground-terrain` with the human
words in `label`. The adapter matches with the same slug (`categoryValue` in `providers/polyhaven/adapter.ts`). A store
whose own category names contain spaces must do this; ambientCG's filters (`Rock`, `Metal`, `latest`) already fit.

### The shared facet a choice names

Two stores can answer one question without sharing a vocabulary. A `provider.json` `facets` entry pairs the shared value
(`neutral: "bricks"`) with the store's own (`value: "Bricks"`, or `"brick-block"`), and the generator writes both onto the
panel choice as `facet` (the filter id — `category`) and `neutral`. The editor's merged shelf (`src/plugins/facets.ts`)
unions those choices, translates a chosen neutral back into each store's own `param`/`value`, and omits the filter for a
store that never declared it, with one sentence in the rail. A facet is only as useful as the counts behind it: an
adapter's `search` returns `facets: { category: { <its own value>: count } }`, counted over the text-matching set and
**before** that facet's own filter, which is what `federatedFacets` reads. Both stores do it — ambientCG in
`framework/src/snapshot.ts`, Poly Haven in `searchCatalogue`. A choice with no `facets` entry still works when the shelf
is scoped to that store; it simply is not offered in the merged picker.

## A keyed store (PH15)

Three stores this survey found are free but want a key, and the editor cannot send one: a service descriptor refuses
`headers` and `credentials` by name, and every panel request is one GET with no body, headers, credentials or referrer. So the
**relay holds the key** (model a). A keyed `provider.json` adds one block:

```json
"key": {
  "env": "PIXABAY_API_KEY",
  "disclosure": "Searches use the relay operator's free Pixabay key.",
  "tag": "operator's key"
}
```

The relay reads the variable in **one** place (`framework/src/keys.ts`, `requireApiKey`) and refuses with a sentence that names
it, before any request, so no quota is spent on a request that cannot work. The generator appends `disclosure` to the service
purpose — the sentence the consent screen shows — and refuses when the pair passes the editor's 140 characters; the relay
draws `tag` on every card, beside the credit. The operator's quota becomes every user's ceiling, which is why a keyed store
must say so. A per-user key would need a declared secret setting in the editor: that ask is F40 in
[CAPABILITIES.md](CAPABILITIES.md). A key never goes in a URL, because a URL reaches a log.

## Adding another store

[ADDING-A-PROVIDER.md](ADDING-A-PROVIDER.md) is the checklist: admission first (a store that fails is recorded, not worked
around), transport measured with `curl -D -`, the bytes found by name and by measured dimensions, then `provider.json`,
`adapter.ts`, fixtures, generate, pack, install, and the merge check.
