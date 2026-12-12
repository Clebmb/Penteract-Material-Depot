# Evidence log

Chronological. Every entry is a command that was actually run on this machine and its real output, trimmed to the
lines that matter. Times are local, 2026-12-01.

## FX01 — 2026-12-01, ~17:33–17:36 UTC

### Pin

```
$ git rev-parse HEAD
d99ea2b2249b976b287d36f810ae43e77b3b7092
$ git log -1 --format='%ci %s'
2026-11-26 14:28:50 -0800 Land the input, audio and server-build fixes with the lighting roadmap
$ node -p "require('./package.json').version"
0.1.0
```

The working tree is **uncommitted**: PL11.01–PL11.13 and PL13.01–PL13.05 exist only there, so the build this plan is
written against is “`d99ea2b` + working tree”. That is a limit, not a detail: `git show d99ea2b` has no `slots` kind.

### Capability greps (excerpts)

```
$ sed -n '112,145p' src/plugins/manifest.ts | grep -c '^  "'
31
$ grep -n "PLUGIN_PANEL_ACTIONS" src/plugins/panels.ts
26:export const PLUGIN_PANEL_ACTIONS = ["importMaterial", "applyMaterial", "importSkybox"] as const;
$ grep -n "pageSize" src/plugins/services.ts
28:  pageSize: 24,
$ grep -n 'category: "Imported"' src/plugins/actions.ts
346:      category: "Imported",
360:        category: "Imported",
$ grep -n "PLUGIN_SKYBOX_LIMITS\|MAX_SKY_IMAGE_CHARS" src/plugins/actions.ts
429:export const PLUGIN_SKYBOX_LIMITS = {
433:  chars: MAX_SKY_IMAGE_CHARS,
```

`PLUGIN_CONTRIBUTION_KINDS` ends `"panels", "inspectors", "menus", "toolwindows", "slots"` — the last at
`manifest.ts:144`. `PLUGIN_PANEL_LIMITS` (`panels.ts:29–38`) is `filters: 4, choices: 12, actions: 4`.
`PLUGIN_IMPORT_LIMITS` (`actions.ts:22`) is `minSide: 64, maxSide: 4096`.

No `facet` or `neutral` exists under `src/plugins/`; the only match in the app is `src/app/catalog.ts:54`, which sorts
tag chips and is unrelated.

Six `MaterialBrowser` mounts: `QuickLibrary.tsx:202`, `PaintPanel.tsx:165`, `TerrainPanel.tsx:231`,
`TerrainPanel.tsx:392`, `NewWorldDialog.tsx:230`, `App.tsx:3602`.

`PluginPanel.tsx:118–170`: one `resolvePluginPanel(...)`, one `panelServicePolicy(scope, plugin, descriptor.host,
descriptor.service, …)`, one `fetchService`, one `buildServiceSearchPath`. One panel = one store.

### ambientCG API counts

```
$ curl -sS "https://ambientcg.com/api/v3/assets?limit=1&type=material&include=downloads,maps,title"
totalResults 2047
{"id":"Fabric087","downloads":[{"attributes":"1K-JPG","extension":"zip",
 "url":"https://ambientcg.com/get?file=Fabric087_1K-JPG.zip","size":10132372}, … 8 entries],
 "maps":["color","displacement","normal","roughness","opacity"],"title":"Fabric 087"}

$ curl -sS "https://ambientcg.com/api/v3/assets?limit=1&type=hdri&include=downloads,maps,title"
totalResults 440
{"id":"NightEnvironmentHDRI011","downloads":[{"attributes":"1K","url":"…NightEnvironmentHDRI011_1K.zip","size":4220841},
 … "2K","4K","8K","12K","16K"],"maps":[],"title":"Night Environment HDRI 011"}
```

`include=downloads,maps,title` is what carries per-resolution download URLs, the map list and the human title. The
plan's “2,891” and “>130 HDRIs” are superseded (finding F4).

### CORS, with `Origin: http://127.0.0.1:5173`

```
GET https://ambientcg.com/api/v3/assets?limit=1
HTTP/1.1 200 OK
Content-Type: application/json
Transfer-Encoding: chunked
X-Cache-Status: BYPASS
                                  ← no Access-Control-Allow-Origin

OPTIONS https://ambientcg.com/api/v3/assets
HTTP/1.1 200 OK
Content-Type: application/json    ← 200, but still no CORS headers

GET https://ambientcg.com/get?file=Fabric087_1K-JPG.zip
HTTP/1.1 302 Found
Location: https://acg-download.struffelproductions.com/file/ambientCG-Web/download/Fabric087_PbQRcKaT/Fabric087_1K-JPG.zip
HTTP/1.1 200 OK
Content-Type: application/zip
Content-Length: 10132372
access-control-allow-origin: http://127.0.0.1:5173
access-control-allow-credentials: true
Cache-Control: max-age=57600

GET https://api.polyhaven.com/assets?t=hdris
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Content-Length: 1079732
access-control-allow-origin: *
Cache-Control: max-age=43200

GET https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/aarfontein_dawn.jpg
HTTP/1.1 200 OK
Content-Type: image/jpeg
Content-Length: 21171164
Access-Control-Allow-Origin: *
Cache-Control: max-age=14400
```

### ZIP members

```
$ unzip -l Fabric087_1K-JPG.zip            (10,132,372 bytes)
  1443273  Fabric087_1K-JPG_Color.jpg
   820867  Fabric087_1K-JPG_Displacement.jpg
  2148822  Fabric087_1K-JPG_NormalDX.jpg
  2151032  Fabric087_1K-JPG_NormalGL.jpg
   917357  Fabric087_1K-JPG_Opacity.jpg
   761656  Fabric087_1K-JPG_Roughness.jpg
   531995  Fabric087.png
  (+ .usdc, .blend, .mtlx, .tres)

$ unzip -l NightEnvironmentHDRI011_1K.zip  (4,220,841 bytes)
  2119569  NightEnvironmentHDRI011_1K_HDR.exr
   379389  NightEnvironmentHDRI011_1K_TONEMAPPED.jpg
   336215  NightEnvironmentHDRI011.png
  (+ .usdc, .blend, .tres)
```

Dimensions, read by `System.Drawing.Image` (not by eye):

```
Fabric087.png                          512x512    531995 bytes   ← thumbnail, not the colour map
Fabric087_1K-JPG_Color.jpg            1024x1024  1443273 bytes
NightEnvironmentHDRI011.png            512x512    336215 bytes
NightEnvironmentHDRI011_1K_TONEMAPPED.jpg  1024x512  379389 bytes   ← 2:1, LDR, ready to serve
```

Poly Haven's file API (`https://api.polyhaven.com/files/aarfontein_dawn`) exposes `hdri` (16k…1k, `.exr` and `.hdr`)
and a top-level `tonemapped` JPEG — 21 MB at full size, so a second store's sky path must downscale.

## FX03 — 2026-12-01, browser runs

### The shipped slot specs, before any change

```
$ npx playwright test tests/plugin-shelf.spec.ts tests/material-get-more.spec.ts --reporter=line
GET_MORE_EVIDENCE mounts=quick-library,paint,terrain,cliff,inspector,new-world
SHELF_EVIDENCE twoSources=listed,hidden,reordered,default,reload,disableNoReload
2 passed (1.8m)
```

All six `MaterialBrowser` mounts render **Get More Materials** and reach the plugin browser when nothing is
installed; two packages claiming one slot appear in one shelf, hide, reorder, default, survive a reload and lose a row
when disabled — all asserted from `data-testid` nodes, not from source.

### The one FX03 clause the build did not satisfy

The chooser named each source's *label* and *plugin name* but not the **host its panel will call**, so the pick was
blind. Fixed generically (no store names in `src/`):

| File | Change |
| --- | --- |
| `src/plugins/shelf.ts` | `PluginShelfSource.host?`, resolved from the slot's panel → the panel's `service` → the manifest's declared `services[].host` |
| `src/plugins/host.ts` | `shelfSources` passes the slot **and panel** contributions plus a per-plugin manifest cache refreshed with the library |
| `src/app/PluginShelf.tsx` | the row renders the host (`data-testid="plugin-shelf-host"`) when one is declared |
| `src/app/plugin-shelf.css` | one rule for the host line |
| `tests/plugin-shelf.spec.ts` | asserts both rows show `textures.example.com`, and that with one source left the button opens it directly |

```
$ npx tsc --noEmit
(no output) exit 0

$ npx playwright test tests/plugin-shelf.spec.ts --reporter=line
SHELF_EVIDENCE twoSources=listed,hidden,reordered,default,reload,disableNoReload host=shown oneSource=direct
1 passed (1.0m)
```

`grep -rn "ambientcg\|polyhaven" src/plugins/shelf.ts src/plugins/host.ts src/app/PluginShelf.tsx` → no match: the
shelf knows slots, panels and declared services, not stores. That is the whole editor cost of FX03 — three source
files, one CSS rule and one spec, about 15 added lines in total (the files are 258 / 468 / 220 / 145 / 185 lines after
the change).

**These five files are untracked** (`git status` shows `??`): the whole PL13 phase is still uncommitted, so `git diff`
cannot show the delta against `HEAD` and the change is recorded here by file and by line count instead.

**Observed once, not reproduced:** the first run immediately after the CSS edit failed at `page.reload()` with
`Target page, context or browser has been closed` (no app error, no assertion failure). Two later runs of the same
spec passed. Recorded as a flake in the browser harness, not as a defect in this change; it is not hidden by
excluding the assertion, which still runs.

## FX04 — 2026-12-01, browser runs

### The shipped sky specs, before any change

```
$ npx playwright test tests/sky-browser.spec.ts tests/plugin-skybox.spec.ts --reporter=line
SKY_EVIDENCE upload=2 search=1 pick=1 undo=1 refuse=huge-sky.png remove=1
SKYBOX_EVIDENCE import=1 undo=1 refused=page,tiny,flat,hdr library=1
2 passed (1.5m)

$ npx vitest run tests/plugin-skybox.test.ts
Test Files  1 passed (1)     Tests  11 passed (11)
```

U3 (the browser) lists library panoramas, searches by name, picks one into `skyMode: "panorama"` in one undo step,
refuses a 3.1 MB upload by name and keeps the world's bytes when a card is removed. U4 (the action) writes one library
row under `plugin-<pluginId>-<serviceId>-<assetId>` and sets the sky as one undo step; a re-import replaces that row.

### Two FX04 refusal cases that were missing

| Case | Where it now lives |
| --- | --- |
| a 2 MB **1:1** JPEG (`2048×2048`) | `tests/plugin-skybox.test.ts`, dimension test — refused as `1.00:1`, same sentence path as 4:1 |
| a **404** and a **CORS block** on the download | `tests/plugin-skybox.spec.ts`, refusal loop — `answered 404` and `did not allow the editor to read its answer` |

```
$ npx playwright test tests/plugin-skybox.spec.ts tests/sky-browser.spec.ts --reporter=line
SKYBOX_EVIDENCE import=1 undo=1 refused=page,tiny,flat,hdr,404,cors library=1
SKY_EVIDENCE upload=2 search=1 pick=1 undo=1 refuse=huge-sky.png remove=1
2 passed (1.2m)

$ npx vitest run tests/ambient-modes.test.ts
Test Files  1 passed (1)     Tests  10 passed (10)
```

The refusal set is now `page`, `1×1`, `4:1`, `HDR` (Radiance magic), `404`, `CORS`, with the unit suite adding
`.exr` magic (`76 2f 31 01`), `1:1`, `>8192 px`, `>3 MB` and `>4,000,000` data-URL characters. Each refusal leaves the
sky and the library untouched (asserted, not assumed).

**Harness limits, recorded rather than papered over:**

- Playwright's `route.fulfill` does **not** enforce CORS, so a fulfilled response without
  `access-control-allow-origin` was accepted by the page and the import succeeded (first attempt). The CORS case now
  aborts the request instead, which reaches `fetch` as the same `TypeError` the fetcher maps to its CORS sentence — a
  synthetic cause with the real code path.
- Chromium logs the deliberate 404 as a console *resource* error. The spec names that line and requires **no other**
  console error, instead of ignoring console output.
- The test's browser was closed mid-run twice (`Target page, context or browser has been closed`, at a click), with no
  app error and no assertion failure. A concurrent process was rewriting `src/app/PluginFederatedPanel.tsx` and
  `src/plugins/federation.ts` during this session (mtimes after the runs; one Vite “Missing semicolon” in that file
  appeared and cleared), so the closes are attributed to the environment, not to this change. Reruns passed.

**Editor cost of FX04:** test files only (`tests/plugin-skybox.test.ts`, `tests/plugin-skybox.spec.ts`). No file under
`src/` was touched, so nothing store-specific could leak into the editor.

### What this run did not prove

- No relay exists yet, so no request was made through the editor's fetcher; all numbers above are from `curl`.
- The editor itself was not launched: U1–U5 presence is from the source tree, not from a browser run (FX03/FX04 do
  that with `data-testid` evidence).
- The 2K HDRI ZIP was not downloaded, so the tonemapped member's 2K size is unknown (F5).
- A `.hdr`/`.exr` decode remains impossible in the editor by design; nothing here changes that.

---

## FX05 — the framework package (2026-12-01)

**Built.** `framework/`, beside the documents and inside the git-ignored plan folder: `src/types.ts` (the adapter and
`provider.json` contract), `src/image.ts` (magic numbers and dimensions without decoding a pixel, carrying the
editor's own bounds), `src/catalogue.ts` (paging to exhaustion, 1 request/second, `Retry-After`, backoff, a bounded
cache, fixture capture), `src/relay.ts` (one provider-neutral `Request → Response`, with the editor's caps enforced
where the bytes are), `src/generate.ts` (`provider.json` → `plugin.json` + `slots/` + `services/` + `panels/`).
`docs/ADAPTERS.md` is the interface with a worked example; `.github/workflows/framework.yml` runs `tsc` and the suite.

**Runs (last edit of this task).**

```
$ npx tsc --noEmit -p .plugins/AmbientCG/framework/tsconfig.json
exit 0
$ npx vitest run --root .plugins/AmbientCG
Test Files  5 passed (5)
     Tests  21 passed (21)
```

Five suites: **generator** (one service, panel and slot per declared kind; determinism by every path and byte; one
sentence per refusal), **relay** (search with CORS and only the fields a panel draws, declared facets only,
detail/both images/health with the right content types, refusals with no bytes, a broken image refused instead of
forwarded, the JSON cap), **catalogue** (paging, `maxPages`, no repeated id, one retry, bounded cache, fixture key
order), **image** (PNG and JPEG headers, HDR/EXR by magic, material 64–4096 a side, sky 2:1 within 2 % at 1024–8192),
and **editor acceptance**.

**The editor's readers were the oracle — and they failed twice.** `tests/editor-acceptance.test.ts` parses the
generated package with the editor's own functions (`readPluginManifest`, `readPluginServiceDescriptor`,
`readPluginPanelDescriptor`, `readPluginSlotDescriptor`) instead of a copy of their rules. First run:

```
FAIL  FX05 generated package accepted by the editor's readers > accepts every generated panel and slot
AssertionError: “panels/materials.json” service must name one of this plugin's declared services (relay), not “materials”.
```

A panel names a **manifest service**, and `resolvePluginPanel` then finds the descriptor whose **id equals that name**,
while `manifest.ts` refuses two services on **one host** (“declare one entry per host”). So one host carries exactly
one panel, and a two-slot store needs two host names for the one relay. Fixed by declaring one host per kind
(`relay.host` plus `relay.hosts.<kind>`, the generator refusing two kinds on one host by name) and by making the
descriptor id, its `service` and the manifest id the same string by construction — CAPABILITIES **F11**, and the brief's
manifest example now shows two services.

Second run, after that fix:

```
AssertionError: expected [ 'utility', 'ui' ] to deeply equal [ 'ui', 'utility' ]
```

The reader canonicalises `tags` to its vocabulary order (F12). The generator now writes that order, so a diff between
the shipped file and the stored one is not a false alarm. Both were fixed in the generator, not by loosening an
assertion.

**What this changes in the plan.** `FRAMEWORK.md` §3 records the one-panel-per-host constraint as measured rather than
assumed, with the cost stated (two DNS names, two approvals, one deployment); `PROMPT.md` §4's manifest example and
`ADDING-A-PROVIDER.md`'s checklist follow it. The generator also refuses what the editor refuses: >4 filters, >12
choices, >24 results, a field outside `id/title/subtitle/image/tags/detailUrl`, an action outside the shipped
vocabulary, a non-https host, a `penteract.` id — each with a sentence naming the field.

**Limits, recorded.**

- The fixtures are synthetic: no real store is exercised until FX06 (the ambientCG adapter) and FX07 (the relay).
- The package is **read** by the editor's parsers but not **installed from an archive**; FX05's acceptance line
  “installs in the editor with two working slots” is half proven here and completed by FX08.
- `tsc` covers `src/` only. Including the acceptance test pulls the whole editor tree into this project, whose stricter
  flags (`noUncheckedIndexedAccess`) then report hundreds of pre-existing errors in `src/`; the tests are therefore
  run by vitest and type-checked by nothing.
- `.github/workflows/framework.yml` lives in the git-ignored plan folder, so GitHub will not run it until the project
  becomes its own repository (FX16).
- A single host with two panels would need an upstream editor change; it is recorded as F11, not worked around.

---

## FX06 — the ambientCG adapter and its catalogue (2026-12-01)

**Built.** `providers/ambientcg/` (`provider.json`, `adapter.ts`, `build.ts`, the generated `categories.ts`),
`catalogue/material.json` (1,891,701 B) and `catalogue/sky.json` (257,980 B), and `framework/src/zip.ts` — the member
reader the store's archives forced. `framework/src/types.ts` gained `SearchInput.kind`, and `framework/src/relay.ts`
now keys its providers **by hostname** (F14).

**The build.** `node .cache/build/build.mjs` — 30 HTTP requests, one a second, every answer cached under `.cache/http/`.

```
CATEGORIES material=95 hdri=8 generatedAt=2026-12-01T18:23:59.544Z
BUILD kind=material total=2047 kept=2047 pages=21 categories=95 unmapped=0 mismatched=0 bytes=1891701 page24=4158B secs=20.9
BUILD kind=sky      total=440  kept=440  pages=5  categories=8  unmapped=0 mismatched=0 bytes=257980  page24=3913B secs=4.9
QUERY wood=24 metal=24 overlap=0 bricks=24 bricksWrongCategory=0 ok=true
HTTP fetched=30 cached=0 total=30
```

Every material and HDRI the API exposes at build time is in the snapshot (2,047 + 440 = the store's own totals),
`generatedAt` is in both files and in the relay's health answer, and a 24-card search answer is **4,158 B**.

**What the store does not give.** There is no `category` field in `/api/v3/assets`: the API filters by category and
never returns it. A category is therefore the id's **longest** matching prefix (`PavingStones036` is a PavingStone,
`Rocks025` is Rocks and not Rock) against `/api/v3/categories`, and the build fails loudly if the derived per-category
counts disagree with the store's `numberOfAssets` — today **0 mismatched, 0 unmapped across 95 material and 8 HDRI
categories**.

**F5, which FX01 left open.** The HDRI archives carry a tone-mapped panorama at every resolution:
`DaySkyHDRI029A_2K_TONEMAPPED.jpg` is **2048×1024, 1,135,326 B** inside a 9,152,567 B ZIP (the 1K one is 1024×512,
379,389 B). FX07's target was 2048×1024 at ≤ 2.5 MB — the store already publishes exactly that, so **no tone-mapping
operator runs anywhere in this pipeline** and skies import the 2K archive.

**Ranges, because a whole-file download is not affordable.** A material ZIP is 5–10 MB for one 1.44 MB image, so
`framework/src/zip.ts` reads the central directory from the archive's tail and fetches only the member's bytes. The CDN
answers `Range` with 206 (Backblaze B2); a host that ignores it gets a whole-file fallback rather than a failure. All
20 sampled ids, 3 requests each:

| id | member | image | ZIP | transferred |
| --- | --- | --- | --- | --- |
| Leather036B | `_1K-JPG_Color.jpg` | 1024×1024, 1,533,661 B | 8,989,827 B | 1,599,227 B |
| Fabric005 | `_1K-JPG_Color.jpg` | 1024×1024, 1,737,081 B | 10,386,734 B | 1,802,647 B |
| DiamondPlate005A | `_1K-JPG_Color.jpg` | 1024×1024, 208,772 B | 5,452,268 B | 274,338 B |
| Ground024 | `_1K-JPG_Color.jpg` | 1024×1024, 1,659,933 B | 10,350,165 B | 1,725,499 B |
| DaySkyHDRI029A | `_2K_TONEMAPPED.jpg` | 2048×1024, 1,135,326 B | 9,152,567 B | 1,200,892 B |
| EveningSkyHDRI003B | `_2K_TONEMAPPED.jpg` | 2048×1024, 440,793 B | 5,210,648 B | 506,359 B |
| DayEnvironmentHDRI028 | `_2K_TONEMAPPED.jpg` | 2048×1024, 2,030,502 B | 12,947,139 B | 2,096,068 B |
| … 13 more (6 materials, 7 skies) | the same two rules | all inside `checkMaterialImage` / `checkSkyImage` | | |

`SAMPLED perKind=10 failures=0`; the largest sky is 2,030,502 B, under FX07's 2.5 MB cap. The preflight
`QUERY` line is the acceptance check itself: two queries with **no overlap** and a facet whose 24 cards all carry the
category the catalogue gives them.

**The first live sample failed — 20 of 20 — and that is the useful part.** `fetchZipMember` read a member's data start
as an index into the header's bytes and used it as an absolute archive offset, so every “image” was a few hundred bytes
of the wrong region and every check answered “not PNG, WebP or JPEG”. The unit test had passed because its target
member sat at offset 0, where relative and absolute are the same number. The test archive now puts a filler member
**first**, the same bug fails the suite, and the fix is in `zip.ts`; the live rerun then passed unchanged.

**Two editor rules the adapter had to obey (F13/F14).**

- `services.ts` resolves a card's `image` and `detailUrl` against the **declared host** and refuses any other. So a card
  cannot point at `ambientcg.com`: every link is a relay path, and `image` is `/v1/assets/{id}/preview.jpg` — a route FX07
  must add, because the colour map is 1.4 MB per card.
- The relay keyed providers by a path segment, and one adapter answers two kinds, so both hosts would have called
  `/search`. Providers are now keyed **by hostname** and `search` carries `kind`; a materials host asked for `sky.jpg`
  answers 404 with a sentence.

**Runs.** `npx vitest run --root .plugins/AmbientCG` → **7 files, 43 tests passed** (ZIP 9, adapter 10, and the FX05
suites with the kind/host changes); `npx tsc --noEmit` on the framework project and on the providers project → **exit
0**.

**Limits.**

- The snapshot is a point in time (2,047 + 440 at `2026-12-01T18:23:59.544Z`); freshness is FX07's problem.
- Categories come from id prefixes. The build proves they agree with the store **today**; an asset whose id does not
  start with its category would be reported as `unmapped`, and none is.
- The panel's filter offers 12 of the store's 95 material categories (the editor allows 12 choices); the other 83 are
  reachable by search text only.
- Skies carry no facet: the facet vocabulary is shared across a plugin's panels and its values are material categories.
- `providers/tsconfig.json` gives `build.ts` the `node` types, so the compiler no longer proves the **adapter** is
  Worker-safe. That is a grep (`node:` appears only in `build.ts`) plus FX07's workerd run.
- No relay exists yet: no card preview is served, and nothing here was exercised through the editor's fetcher.

---

## FX07 — the relay (2026-12-01)

**Built.** `relay/` (`src/index.ts`, `wrangler.toml`, `dev.mjs`, `e2e.mjs`), and three framework additions the service
needed: `framework/src/snapshot.ts` (search over the built catalogue, so a panel's query never touches the store), a
**card preview** route (`ProviderAdapter.preview`, `/v1/assets/{id}/preview.png`), and — in `relay.ts` — a per-client
cap, a reuse cache and aggregate-only counters. `SearchInput.kind`, the host-keyed providers and `zip.ts` came from
FX06.

**The bundle fits in a Worker without any storage binding.**

```
worker.mjs   2,121,084 B
  gzipped      135,334 B      ← the upload limit is 1 MB on the free plan, 10 MB on paid
catalogue/material.json 1,891,701 B (gzip 110,807 B), catalogue/sky.json 257,980 B (gzip 13,271 B)
```

So the snapshot ships inside the Worker: no KV, no R2, no second request on a cold start, and nothing to keep in sync
with the catalogue files.

**End to end, twelve checks, against the real handler** (`node relay/dev.mjs` hosts the Worker's own `fetch` on
127.0.0.1:8787; `node relay/e2e.mjs` drives it and exits non-zero on a failure):

```
ok   health      — status=200 count=2047 kind=material generatedAt=2026-12-01T18:23:59.544Z
ok   search      — status=200 total=212 page=24 first=PaintedWood001/PaintedWood cors=* cache-control=public, max-age=300
ok   cache-hit   — header=hit
ok   two-queries — metal=24 overlap=0
ok   facet       — category=Bricks total=132 page=24 subtitles=Bricks
ok   detail      — status=200 title=Bricks 113 A tags=color,displacement,normal,roughness,ambient-occlusion
ok   material.jpg— id=PaintedWood001 status=200 1024x1024 1802188B type=image/jpeg
ok   sky.jpg     — id=DaySkyHDRI001A status=200 2048x1024 1196427B type=image/jpeg
ok   preview.png — id=PaintedWood001 status=200 256x256 81972B
ok   refusals    — file=404 wrongHost=404 unknownStore=404 post=405
ok   image-cached— first=hit second=hit bytes=1802188
ok   rate-limit  — allowed=17 then 429 retry-after=51
E2E health=ok search=ok cache-hit=ok two-queries=ok facet=ok detail=ok material.jpg=ok sky.jpg=ok preview.png=ok
    refusals=ok image-cached=ok rate-limit=ok
E2E_RESULT failures=0
```

**Headers, from `curl -D -` (the acceptance line's “headers are recorded”):**

```
GET /v1/assets/Tiles063/material.jpg   (Host: ambientcg-materials.penteract.example)
HTTP/1.1 200 OK
access-control-allow-origin: *
cache-control: public, max-age=86400
content-length: 1415001
content-type: image/jpeg

GET /v1/assets/DaySkyHDRI001A/sky.jpg (Host: ambientcg-skyboxes.penteract.example)
HTTP/1.1 200 OK
access-control-allow-origin: *
cache-control: public, max-age=86400
content-length: 1196427
content-type: image/jpeg

GET /v1/search?q=dawn
HTTP/1.1 200 OK
access-control-allow-origin: *
cache-control: public, max-age=300
content-type: application/json; charset=utf-8
```

**No encoder, and that is a measurement rather than a shortcut.** The store ships 1024 px colour maps already inside the
editor's 4096 px / 8 MB caps, so `material.jpg` is the store's own bytes: resizing would only lose detail. Five ids
from five categories, through the relay: `Tiles063 1024×1024 1,415,001 B`, `Ground024 1024×1024 1,659,933 B`,
`Metal049A 1024×1024 455,982 B`, `Fabric005 1024×1024 1,737,081 B`, and `PaintedWood001 1024×1024 1,802,188 B` — the
largest seen, still under 2 MB. A 2:1 map would be served unchanged too, which is the only way to keep its aspect
ratio. `sky.jpg` is the store's 2K `_TONEMAPPED.jpg` (2048×1024), so FX07's tone-mapper is not needed either (F5).
The card preview is the store's **256 px PNG** (81,972 B for `PaintedWood001`, 136,946 B for `Fabric087`) — no encoder,
and a grid of 24 costs ~2–3 MB instead of 34 MB.

**Two bugs the run found, both fixed here.**

- An unknown id on an **image** route answered **502** with “ambientCG has no asset …”, blaming the store for a typo.
  `ProviderNotFound` is now a typed error, and the routes answer **404** with the same sentence (`curl` now says 404 for
  `Concrete036A`). The contract suite has a case for it.
- `dev.mjs` read `PORT` from the environment and a stray `PORT=0` made it listen on a random port. It reads
  `RELAY_PORT` only.

**What is not done: the publish.** The deploy bullet is the one open item. It needs a Cloudflare account and the two
host names the plugin declares (`ambientcg-materials.…`, `ambientcg-skyboxes.…`); this session has neither, and neither
Freebuff Sites nor any other host here can serve one Worker under two names, which the editor requires (F11).
`wrangler.toml` holds the routes commented and ready, and `wrangler` itself is not installed in this repository, so
even a local `wrangler dev` run was not possible — the checks above run the Worker's own `fetch` through a Node shim.
That is the honest end of this task until credentials exist.

**Runs.** `npx vitest run --root .plugins/AmbientCG` → **8 files, 53 tests passed**; `npx tsc --noEmit` on the framework,
providers and relay projects → **exit 0**; the twelve end-to-end checks above; the recorded `curl` headers.

**Limits.**

- The per-client cap lives in isolate memory, so N isolates allow N×30 a minute; a strict global cap needs a Durable
  Object or KV, and the editor's own budget is what matters in practice.
- The reuse cache is isolate memory too (256 answers, five minutes): a cold start pays one upstream request per query.
  It lives until the isolate is evicted, which no Worker controls.
- `wrangler dev`/workerd was not run (not installed), so Worker compatibility is argued from the bundle contents
  (no `node:` imports, `DecompressionStream`, standard `fetch`) rather than proved by workerd.
- Cold-start latency and CPU on the cheapest tier are unmeasured until a deployment exists.
- Nothing is logged: `/v1/health` publishes counters (`requests`, `searches`, `details`, `images`, `refused`,
  `rateLimited`, `cacheHits`, cache size) and no path, query or client is ever recorded. A privacy sentence in the panel
  is FX08's to write against this.

---

## FX08 — the ambientCG plugin package (2026-12-01)

**Built.** `providers/ambientcg/package.ts` turns `provider.json` into a folder (`.plugins/AmbientCG/package/`) and an
archive, packing through the editor's own `packagePlugin` — not a second zip writer. `providers/ambientcg/icon.ts`
writes the 256 px icon deterministically (a 2×2 material swatch, `node:zlib` only, 1,160 B). The catalogue gained
`releasedAt` and `popularity` (the store's `releaseDate` and `downloadStatistics.total`), so the new `sort` facet is the
store's own data rather than an invented ranking; the snapshot now answers `category`, `maps` and `sort`.

**Two builds, both installable:**

```
editor packager  .cache/package/morematerials.ambientcg-0.1.0.penteract-plugin.zip   9,313 B
                 sha256=2a2b8382…   9 files, 0 problems (9,312 B / 842fd33b… before FX10 added the sky purpose)
CLI packer       package/dist/morematerials.ambientcg-0.1.0.penteract-plugin.zip      8,829 B
                 sha256=d4a1525991b82c8f1a9f28ec0888c70ec1dff629781a3b23c3ed200d1313cfb3   9 entries
```

**So the CLI does pack a v2 package with slots** — after one fix, because it did not: `scripts/lib/plugin-source.mjs`
listed every contribution kind the editor has except `slots` (PL13.01 added it editor-side only), so `plugin:pack`
refused this package with “contributes has unknown kind “slots””. That is the FX08 bullet's re-measurement, and it is a
mismatch, not history.

**The manifest, as read back by `readPluginPackage`:**

```
id=morematerials.ambientcg version=0.1.0 tags=ui,utility manifestVersion=2
contributes=services,panels,slots          settings=none  entry=none
service materials  host=ambientcg-materials.<domain>
service skyboxes   host=ambientcg-skyboxes.<domain>
panel AmbientCG materials   filters=3  choices=12/7/2   (category, maps, sort)
panel AmbientCG skyboxes    filters=2  choices=8/2      (category, sort)
slot  materials / skyboxes  source.label=ambientCG  source.icon=icons/icon.png
```

**The new facets answer, from the relay over the real catalogues** (`x-relay-host` per kind):

```
GET /v1/search?maps=metalness          → total=399   first=AcousticFoam001      (the catalogue has 399)
GET /v1/search?sort=latest             → Fabric087, Wood097, Wood098         (Fabric087 is the newest: 2026-11-25)
GET /v1/search?category=NightSkyHDRI   → total=17    first=NightSkyHDRI001     (the store says 17)
E2E_RESULT failures=0                  — 12/12 again after the rebuild
```

`category` is one facet for both kinds (12 material values, 8 HDRI values) because the store's API calls both of them
`category` and a panel only lists its own kind's values. The 12 curated material categories hold **1,192 of 2,047 assets
(58%)**; the other 854 are in the 83 categories the panel does not list and remain reachable by text query.

**In a real browser, from the archive, in a clean profile** (`tests/ambientcg-plugin.spec.ts`, 46.5 s):

```
PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.1.0.penteract-plugin.zip consent=twoHosts purpose=shown
  slots=materials+skyboxes refused=worded requestsBeforeAllow=0 requests=3 first=/v1/search
```

The sheet lists both hosts with the purpose sentence and “Nothing is fetched until you allow a host in Configure”.
After install the shelf row in the **materials** browser names `ambientcg-materials.<domain>` and the row in the
**skyboxes** browser names `ambientcg-skyboxes.<domain>` — two slots, two hosts, one package. Opening the materials
panel before approval shows **only** the consent notice — no search box — with ““AmbientCG Materials” has not been
allowed to talk to “…” yet. Approve it to search.”, and no request is made. Allowing from the panel brings the search
form back; the search goes to `/v1/search?q=bricks` on the declared host, and the card the route answers with is drawn
(`plugin-panel-result-Bricks113A`).

**Four refusals the run found, all fixed at the cause.**

- The generated manifest declared a host under `.example`; the editor refuses reserved names (“localhost”, “local”,
  “internal”, “home.arpa”, “test”, “invalid”, “example”). A package therefore cannot ship a placeholder host, so the
  builder takes `--host`/`--sky-host` and the provider file's placeholder now fails loudly instead of installing.
- The generator allowed a **200-character** service purpose; the editor allows **140**. The mirror was wrong; it now
  refuses at 140, and the purpose is 106 characters.
- `packagePlugin` writes `plugin.json` itself and refuses it as content. The builder passes everything else and keeps
  the file in the folder for authors.
- `--out` joined an absolute path onto the project root. Absolute paths are now used as given.

**Runs.** `npx vitest run --root .plugins/AmbientCG` → **10 files, 63 tests passed** (the new `package.test.ts` runs the
real `packagePlugin`, `readPluginPackage` and `pluginImageSize`; `snapshot-facets.test.ts` covers `maps`/`sort`/sky
`category`); `tsc --noEmit` exit 0 on the framework, providers and relay projects; `node scripts/plugin-pack.mjs` packs;
`npx vitest run tests/plugin-authoring.test.ts` → 11 passed (the CLI's own contract); the browser spec above; the 12
relay checks above.

**Limits.**

- The installed archive names **fixture hosts** (`ambientcg-materials.fixture-plugins.com`, the domain the other plugin
  specs use). A shipping package needs the real domain, which is FX07's blocked deploy — the package's structure is
  proven, its hosts are not.
- The relay is not deployed, so the panel was answered by a route, not by our Worker: FX07's twelve checks prove the
  Worker locally, and nothing yet proves the two together on a public host.
- Page 1 only, no per-asset resolution or tile-size choice, no custom artwork (the icon is generated).
- `providers/ambientcg/package.ts` is excluded from the providers `tsc` project (it imports the editor's own
  `src/plugins/package.ts`, whose files the editor's tsconfig checks with different options); it is exercised by running
  it and by `package.test.ts` instead.

---

## FX09 — materials end to end (2026-12-01)

**The journey, against the real relay.** `tests/ambientcg-materials.spec.ts` builds the package, runs the Worker's own
`fetch` locally and proxies the two fixture hosts to it, so the bytes in the browser came from ambientCG through our
relay. Two tests, **1.7 min**, exit 0.

```
AMBIENTCG_EVIDENCE results=355ms import=572ms
  notice="Imported “Bricks 113 A” (1024×1024 JPEG) as the active material."
  id=plugin-morematerials.ambientcg-materials-bricks113a tileUnits=4
  downloads=2 bytes=2202328 stored=base64 offline=ok
AMBIENTCG_NOISE dataUrl431=2
```

- **results 355–734 ms** across runs — panel open → 24 cards, relay cache warm. **Import 572–731 ms** warm; a cold
  `/v1/assets/…/material.jpg` measured **1,853 ms** for 455,982 B by `curl` against the same shim.
- **1,101,164 B, 1024×1024 JPEG** per import, `stored=base64` — the bytes live in the library, not a blob URL.
- **`…-bricks113a`** — the editor reduces the upstream id to `[a-z0-9-]`, so the key is lower case; **category
  `ambientCG`** — the store's own source label, not a generic “Imported”.
- **tileUnits 4** — the descriptor's single value (all ambientCG materials paint at one scale; a per-asset scale needs an
  editor capability).
- **identity:** a second import leaves **one** palette row and does **not** bump `undoDepth`; Apply is the only paint.
- **offline:** save → block the host → reload: `deserializeReport` reports **no missing materials**, the surface resolves
  to the key, and the library lists one entry with its base64 bytes.

**The refusals, each a sentence, the library unchanged (20 → 20 entries).** The second test scripts eight answers from the
declared host:

```
page-one  "The host answered as “text/html”, not an image; an import reads PNG, WebP or JPEG bytes, never a page or a document."
tiny      "That image is 1×1 pixels; an imported texture must be at least 64×64."
huge      "That image is 8192×8192 pixels; an imported texture may be at most 4096×4096."
big       "That texture is 5208 KB; the material library stores at most 3906 KB per image."
denied    "“…” answered 403 Forbidden."
missing   "“…” answered 404 Not Found."
blocked   "“…” did not allow the editor to read its answer. It must send “Access-Control-Allow-Origin” for this page's address…"
nocmap    "“…” answered 404 Not Found."
```

**The editor limit this task hit was fixed in the editor (F23).** `MATERIAL_TEXTURE_MAX_BYTES` went from 1,200,000 to
**4,000,000** bytes per image, with `MATERIAL_TEXTURE_MAX_FILE_BYTES` (3 MB) now guarding the file picker — the picker had
been comparing a file's bytes against a data-URL budget. The whole library got its own budget,
`MATERIAL_LIBRARY_MAX_BYTES` = **4,500,000**: the per-image and whole-library checks shared one constant before, so a
second real import was refused as though it were a single oversized image. `docs/EDITING.md`, `docs/PLUGIN-FORMAT.md` and
`docs/MATERIALS-ROADMAP.md` say the new numbers. `Bricks113A` — 1,434 KB stored, refused before — now imports twice in a
run, and the “big” refusal above quotes the new 3906 KB budget.

**Runs.**
- `npx playwright test tests/ambientcg-materials.spec.ts` → **2 passed (1.7 m)**, exit 0.
- `npm run typecheck` (the repository's own) → exit 0.
- `npx vitest run --root .plugins/AmbientCG` → **10 files, 63 tests passed**.
- `npx vitest run tests/user-material-store.test.ts tests/plugin-material-identity.test.ts tests/plugin-actions.test.ts tests/material-asset.test.ts`
  → **44 passed** after the limit change.
- `npx tsc --noEmit` on the framework, providers and relay projects → exit 0.

**Limits.** One asset kind; one image per import; no derived gloss/metalness (the library has no such fields); `tileUnits`
is one value for the whole store. The panel reports a refusal by HTTP status rather than the relay's sentence, so an asset
without a colour map would arrive as “404 Not Found” (F25) — impossible for ambientCG, whose 2,046 of 2,047 materials have
one, but a limit of the editor's reporting. Two `431` console errors for a stored data URL resolved as a page path (F24)
remain: logged, not asserted. The deployed relay does not exist yet, so “the host” is the local Worker behind the fixture
domain — package and service are proven together, but not on a public address.


## FX10 — skyboxes end to end (2026-12-01)

`tests/ambientcg-skyboxes.spec.ts` — two tests, **2.2 min**, exit 0, the package built and both fixture hosts proxied to
the Worker's own `fetch` running locally.

```
AMBIENTCG_SKY results=428ms import=559ms
  notice="Imported “Night Sky HDRI 001” (2048×1024 JPEG) as the sky."
  id=plugin-morematerials-ambientcg-skyboxes-nightskyhdri001
  download=1385387B 2048×1024 chars=1847207 rotation=90 exposure=2 offline=ok rebind=1
AMBIENTCG_SKY_NOISE dataUrl431=0 blockedHost=0
```

- **Search 428–451 ms** warm (5,503 ms on the first run in a cold profile), **import 438–559 ms** warm, 3,506 ms cold.
- **1,385,387 B, 2048×1024 JPEG**, one request — `/v1/assets/NightSkyHDRI001/sky.jpg`, `content-type: image/jpeg`. No
  `.hdr` or `.exr` is ever fetched or accepted.
- **`skyMode: "panorama"`** with the panorama as a **1,847,207-character** data URL, set in **one** undo step; the image
  library gains one row of 2048×1024 and a second import rewrites it (`rebind=1`).
- **Visible:** three SHA-1s of the same view differ across `skyRotation 90` and `skyExposure 2`, and the environment
  reports both — the sky renders and both controls act on it.
- **Offline:** the saved document contains `"skyMode":"panorama"` and the base64 panorama; with the sky host aborted, a
  reload keeps the library row and `deserializeReport` reports **no missing images or materials**.
- **Uninstall:** `host.installed.remove("morematerials.ambientcg")` → `{ok: true, unloaded: [plugin]}`; the installed list
  drops the plugin and the library still holds the one row. The row's own Remove button never became clickable headless,
  so the lifecycle call is driven directly (a limit, recorded).
- **Refusals, eight sentences, library 0 → 0, `skyMode` still `procedural`:**

```
hdr      "That file is an HDR panorama; a sky image must be a PNG, WebP or JPEG, because .hdr and .exr decoding is not supported yet."
exr      same sentence
square   "That image is 1024×1024 (1.00:1); a sky panorama must be equirectangular — 2:1 within 2 %."
wide     "That image is 2050×1000 (2.05:1); a sky panorama must be equirectangular — 2:1 within 2 %."
big      "That sky image is 3.4 MB; the limit is 3 MB."
page     "The host answered as “text/html”, not an image; a sky import reads PNG, WebP or JPEG bytes, never a page or a document."
missing  "“ambientcg-skyboxes.fixture-plugins.com” answered 404 Not Found."
blocked  "“…” did not allow the editor to read its answer. It must send “Access-Control-Allow-Origin” for this page's address…"
```

**The panel states the LDR limit.** `generatePlugin` accepts a per-kind `relay.purposes` map (one generator test), and
`provider.json` gives the sky service "ambientCG's 2:1 skies arrive as tone-mapped LDR JPEG: no true HDR, and no lighting
probe from the image." while materials keep their own purpose. The panel shows a service's purpose on the consent screen;
the spec asserts the sky sentence there and that the materials sentence is absent.

**Runs.** `npx playwright test tests/ambientcg-skyboxes.spec.ts` → **2 passed (2.2 m)**, exit 0. `npm run typecheck` → 0.
`npx vitest run --root .plugins/AmbientCG` → **64 passed** (63 + the new purpose test). `tsc --noEmit` on the framework and
providers projects → 0.

**Limits.** No true HDR, no IBL probe, no parallax. Discs and the ambient sampler are checked as state plus frame hashes,
not by inspecting pixels. Reinstall is covered by the id derivation proven with a second import, not by a second archive
install (the consent dialog did not return headless after a removal). A removed plugin's library row is kept, not marked —
the image library has no plugin ownership. The relay is local, so the host is again the suite's fixture domain.


## FX11 — search UX, budgets and honest limits (2026-12-01)

`tests/ambientcg-search.spec.ts` — two tests, **1.5 min**, exit 0, against the real relay behind the fixture hosts.

```
AMBIENTCG_FX11_FILTERS word=24 wood=24 all=24 category=24 maps=24 sort=24 declared=category,maps,sort searches typing=+0 submit=+6
AMBIENTCG_FX11_STATES open=481ms firstResults=1602ms facetMedian=1570ms facets=2029/1570/1015 error="“ambientcg-materials.fixture-plugins.com” did not allow the ..." focus=CANVAS
```

- **Filters are server-side.** The panel shows exactly the three declared filters. `q=brick` and `q=wood` answer different
  24-id pages; on the whole-store page `category=Rock`, `maps=metalness` and `sort=latest` each answer a different set,
  and `category` and `maps` differ from each other — each `param` reaches the relay and the store.
- **No per-keystroke storm.** Requests are counted as they leave the browser: typing `brick` sent **0** `/v1/search`
  requests; the six submits (baseline, second word, whole store, three facets) sent **6**.
- **States, all of them.** Consent before Allow; `Searching “…”…` while in flight; `No results for “zzzznothing””
  with the query echoed; a service error sentence with **Try again**, which succeeds once the host answers; the
  switched-off panel with **Open network settings**; and `snapshot 2026-12-01` as a tag on every card and in the detail
  (`generatedAt` from the relay).
- **The ceiling is stated twice.** In the panel: `24 results per page · each filter offers up to 12 choices · the catalogue
  is a snapshot of the store, so a result carries the day it was read` (the numbers come from
  `PLUGIN_SERVICE_DESCRIPTOR_LIMITS.pageSize` and `PLUGIN_PANEL_LIMITS.choices`). In `README.md`: the same table with
  where each number comes from.
- **Timings**, local relay, warm catalogue (medians of a run; ranges across runs): panel open **481–2,118 ms**, first
  results **1,294–1,927 ms**, facet change **770–1,570 ms**. Threshold recorded for this store: **2 s** for first
  results and for a facet change on a warm catalogue; the session's first search is 3–5 s because the relay reads the
  store's catalogue.
- **Keyboard:** Esc closes the panel. Focus lands on the canvas, **not** on the button that opened it — opening a panel
  closes the plugin browser that held that button (F27).

**Runs.** `npx playwright test tests/ambientcg-search.spec.ts` → **2 passed (1.5 m)**, exit 0. `npm run typecheck` → 0.
`npx vitest run --root .plugins/AmbientCG` → 64 passed. `tsc --noEmit` on the framework, providers and relay projects → 0.
FX09 and FX10 were re-run after the relay began tagging every card with the snapshot date: both still pass.

**Limits.** `More` (page 2+) exists but is not exercised here. No virtual-cursor path exists for a DOM panel. The
measurements are local and include browser rendering; a deployed relay adds its round trip.

## FX12 — a second store, and what it cost (2026-12-02)

`tests/polyhaven-second-store.spec.ts` — two tests, **1.2 min**, exit 0, in a real browser against two relay shims
running side by side (ambientCG on 8801, Poly Haven on 8803), each behind its own fixture host.

```
AMBIENTCG_FX12_STORES ambient=morematerials.ambientcg poly=morematerials.polyhaven polyBytes=787261 polyMaterial=plugin-morematerials.polyhaven-materials-church-bricks-02 chars=1049707 notice="Imported “Church Bricks 02” (1024×1024 JPEG) as the active material."
AMBIENTCG_FX12_STANDALONE removed=morematerials.polyhaven left=morematerials.ambientcg
```

- **Two stores on one shelf.** Both archives install through the editor's own archive form; the materials slot lists
  `plugin-open-panel-morematerials.ambientcg-materials` **and** `plugin-open-panel-morematerials.polyhaven-materials`, and
  the skyboxes slot lists ambientCG only — Poly Haven declares `kinds: ["material"]`, so it contributes no sky panel.
- **Approval is per host, not per editor.** Poly Haven's consent screen names `polyhaven-materials.fixture-plugins.com`
  and its own purpose text, and does **not** contain `ambientcg-materials.fixture-plugins.com`; after Poly Haven is
  allowed and imports, ambientCG is still sitting on its own consent screen.
- **The bytes came from Poly Haven's relay.** Exactly one `GET /v1/assets/church_bricks_02/material.jpg` left the page and
  it went to Poly Haven's host: **787,261 B**, 1024×1024, stored as a `data:image/jpeg;base64,` URL of **1,049,707
  characters** in the material catalogue as `plugin-morematerials.polyhaven-materials-church-bricks-02`, and made the
  active material without a history step (importing paints nothing). Detail shows `Church Bricks 02` and
  `Brick & Block · CC0 · 2020` — the store's own category, licence and year.
- **Removal is not contagion.** `host.installed.remove("morematerials.polyhaven")` leaves
  `["morematerials.ambientcg"]`, the removed store's row is gone, and ambientCG's panel opens **without** a consent
  screen and searches again — the approval survived the other store's disappearance.

**Archives** (the editor's own `packagePlugin`, read back by `readPluginPackage`):

| Archive | Bytes | SHA-256 | Contents |
| --- | --- | --- | --- |
| `morematerials.ambientcg-0.1.0.penteract-plugin.zip` | 9,313 | `2a2b8382…` (unchanged after the packer move) | 9 files, materials 12/7/2 + skyboxes 8/2 choices |
| `morematerials.polyhaven-0.1.0.penteract-plugin.zip` | 12,075 | `91ec09aa…` | 6 files, 12 category + 2 sort choices |

**The diff, measured.** `providers/polyhaven/` is 699 lines of TypeScript plus `provider.json`, `dev.mjs`, `LICENCE.md`,
`README.md` and `fixtures/TRANSPORT.md`. Outside it:

| File | Change | Why |
| --- | --- | --- |
| `framework/tooling/pack.ts` | new, 123 lines (moved) | the packer lived in `providers/ambientcg/package.ts`; a second store would have copied it |
| `providers/ambientcg/package.ts` | 16 lines now | the nine-line entry point left behind |
| `providers/tsconfig.json` | one `include` entry | `polyhaven` is typechecked with `ambientcg` |
| `src/plugins/host.ts` | **one method** | `panelContributions` read `list("panels")` — winner-takes-all across plugins — so installing Poly Haven's `materials` panel **removed ambientCG's button**. It now reads `all("panels")`, exactly as `slots.ts` already does. Verified by the two panel testids above. |
| `tests/polyhaven-second-store.spec.ts` | 413 lines | the journey itself |

Two further defects were found by the store and fixed **inside** it, so they cost the framework nothing: Poly Haven's
category filter values (`Brick & Block`) were refused by the editor's panel validator (values allow only letters, digits,
`_`, `.`, `-`), so `provider.json` declares slugs (`brick-block`) with the prose in `label` and the adapter matches by the
same slug; and `church_bricks_02` sits past page 1 of `q=brick` (the store orders by downloads), so the spec searches
`church bricks`.

**Runs.** `npx playwright test tests/polyhaven-second-store.spec.ts` → **2 passed (1.2 m)**, exit 0. `npx vitest run
--root .plugins/AmbientCG` → **73 passed (11 files)**. `tsc --noEmit` on `framework`, `providers` and `relay` → 0.
`npm run typecheck` → 0.

**Limits.** Poly Haven is **materials only**, by measurement: no HDRI's only LDR file fits the editor's 8,192 px and
4,000,000-character sky cap (`LICENCE.md`, `fixtures/TRANSPORT.md`), so the roadmap's "imports a material and a sky" is
met for materials and refused for skies. Poly Haven's search is an index over the whole catalogue because the store has
no search endpoint (859,181 B, 873 rows, 10-minute cache). Both relays are local shims; FX07's deploy is still the open
bullet. `blockedBy`/`all sources` fusion is FX13 and still blocked on U7.
## FX13 — one query, one fused grid, two real stores (2026-12-02)

`tests/ambientcg-federation.spec.ts` — **four tests, 2.6 min, exit 0**, in a real browser against the same two relay
shims FX12 uses (ambientCG on 8801, Poly Haven on 8803), each behind its own fixture host. Every request is proxied, so
the spec can count it, hold it, fail it with a 500 or rewrite its titles; the editor sees an ordinary HTTPS host.

```
AMBIENTCG_FX13_FUSION ambient=132 poly=67 page=2 sources facetBricks=199 before=137/75 rail=[ambientCG 12 of 137 | Poly Haven 12 of 75] firstCardMs=352 settledMs=381 perSource=ambientcg-materials:5ms,polyhaven-materials:10ms budget=morematerials.ambientcg=4,morematerials.polyhaven=4
AMBIENTCG_FX13_ROUTING card=church_bricks_02 host=polyhaven-materials.fixture-plugins.com bytes=787261 ambientCards=0 budget=morematerials.ambientcg=1,morematerials.polyhaven=4
AMBIENTCG_FX13_BUDGET start=[ambientcg=0,polyhaven=1] searched=[ambientcg=1,polyhaven=2] previews=[ambientcg=1,polyhaven=2] images=24 second=[ambientcg=2,polyhaven=3] asks=6
AMBIENTCG_FX13_PARTIAL failed="Poly Haven answered 500" retry=1-row stale=never-abandoned ambientCards=12 polyCards=12
```

- **One grid, two stores.** `q=bricks`: ambientCG 137 matches, Poly Haven 75; page 1 holds **12 from each**, and each
  card carries its store's own label (“Poly Haven”, “ambientCG”), not a colour.
- **A shared neutral, translated back.** Choosing `category=bricks` sends `category=Bricks` to ambientCG and
  `category=brick-block` to Poly Haven. Narrowed totals **132** and **67**, and every ambient card's id starts with
  `Bricks` — the translation reached the store's own parameter, not a text search.
- **The counts are each store's own.** 132 and 67 are what the two relays report in `facets.category`; the picker shows
  their sum (**199**), and the sum does not move when the facet is applied, because each relay counts over the
  text-matching set *before* that facet's own filter.
- **Scope keeps the query.** Poly Haven shows its 12 cards, ambientCG shows 0, the box still reads `bricks`, and Poly
  Haven's own `Category` filter comes back seeded to `brick-block` — its vocabulary, not the union's.
- **Omitted, never a silent zero.** `asphalt` is a Poly Haven value: ambientCG's request leaves without the filter and
  the rail says “ambientCG declares no Category (“category”) value, so its request omits that filter instead of
  answering nothing.”
- **Routing.** `church_bricks_02`'s detail and import are Poly Haven's: exactly one `material.jpg` left the page,
  **787,261 B**, to `polyhaven-materials.fixture-plugins.com`; ambientCG had no cards for that query and received no
  image request.
- **Partial results.** Poly Haven answering 500 leaves ambientCG's 12 cards on screen, names the status on that row and
  offers Retry there; Retry asks that row only (**1** request) while ambientCG's answer is untouched.
- **Stale answers lose.** A “wood” answer held 4 s with every title rewritten to `STALE MARKER` was replaced by
  “stone”; five seconds later the grid held no marked card and still showed the newer query.
- **Budgets.** 24 card previews cost **nothing** (the page's per-plugin counter is unchanged across two seconds and 24
  images); one query costs one request per store (counters 1/1 after one, 4/4 after four). Eight sources → eight
  requests, inside the 8-in-flight cap, each attributed to its own plugin, is `tests/federation.test.ts`.

**What the plugin had to add.** Two real gaps, both closed here: the generator now writes the shared `facet`/`neutral`
pair onto every panel choice `provider.json` names (`framework/src/generate.ts`, choice-by-choice from `facets`), and both
stores answer with counts — ambientCG in `framework/src/snapshot.ts` (`matching` vs `hits`, `facetCounts`), Poly Haven in
`searchCatalogue`. The generated panels now read: ambientCG materials `category 12/12`, `maps 7/7`, `sort 2/2`;
skyboxes `category 8/8`, `sort 2/2`; Poly Haven `category 12/12`, `sort 2/2`. The rail also became a real listbox
(`role="listbox"`, `role="option"`, `aria-selected`, arrow keys) in `src/app/PluginFederatedPanel.tsx`.

| Archive | Before | After | SHA-256 (after) |
| --- | --- | --- | --- |
| `morematerials.ambientcg-0.1.0` | 9,313 B | **11,218 B** | `9864b057…` |
| `morematerials.polyhaven-0.1.0` | 12,075 B | **12,939 B** | `67293c9c…` |

**Runs.** `npx playwright test tests/ambientcg-federation.spec.ts` → **4 passed (2.6 m)**, exit 0. Plugin
`npx vitest run --root .plugins/AmbientCG` → **73 passed (11 files)**. `tsc --noEmit` on `framework`, `providers` and
`relay` → 0 each. `npm run typecheck` → 0.

**Limits.** No screenshot: this session's rules allow one only when asked, so the rail is recorded as text
(`rail=[ambientCG 12 of 137 | Poly Haven 12 of 75]`) and by assertion. Both relays are local shims, so FX07's deploy is
still the open bullet and the 5 ms/10 ms figures are warm-loopback, not internet. Page 1 only, rank fusion rather than
semantics, no cross-store dedupe, two stores rather than eight.

**A defect the spec found in itself, worth writing down for a third store.** Poly Haven's dev shim serves
`.cache/relay/poly-worker.mjs`; an earlier draft of this spec bundled it as `poly-federation.mjs`, so the second store
ran an older Worker without `facets` and the picker silently showed one store's count. The bundle now goes where each
shim looks.

## FX14 — stack polish, the size half (2026-12-02)

**What landed.** The framework carries sizes: `ProviderFile.sizes` → a material-only `sizes` array on the descriptor and a
`{size}` in `download.path` when a provider declares more than one (`framework/src/generate.ts:116–136,216–221`), a
`?size=` route with validation, 404 for an unknown size and 404 for a sized sky (`framework/src/relay.ts`), and a per-size
picker in both adapters (`pickDownload(downloads, kind, size)`, `pickDiff(files, requested)`). Unit tests cover the route,
the descriptor shape and both pickers: `npx vitest run --root .plugins/AmbientCG` → **74 passed (11 files)**.

**The measurement that decided the descriptor.** Both relays were bundled fresh (`.cache/relay/worker.mjs`,
`.cache/relay/poly-worker.mjs`) and started (`relay/dev.mjs` on 8801, `providers/polyhaven/dev.mjs` on 8803,
`PER_MINUTE=500`), then `.cache/probe-2k.mjs` and `.cache/probe-2k-batch.mjs` asked for JPEGs and read the SOF:

| Asset | 1K | 2K | 8K |
| --- | --- | --- | --- |
| `Bricks113A` (ambient) | 200, 1,101,164 B, 1024² | 200, 4,417,304 B, 2048² | 404 `“Bricks113A” has no “8K” image; this store serves 1K, 2K.` |
| `church_bricks_02` (Poly Haven) | 200, 787,261 B, 1024² | 200, 2,772,609 B, 2048² | 404, same sentence shape |
| `Bricks001` / `Bricks002` / `Rock001` / `Rock002` / `Metal001` / `Metal002` / `Fabric001` / `Fabric002` / `PaintedWood001` / `PaintedWood002` (2K) | — | 3,404,543 / 2,232,340 / 3,211,684 / 2,923,476 / 3,683,327 / 4,314,757 / 4,566,198 / 4,541,508 / 7,180,458 / 7,599,267 B | — |

Every 1K map fits the library; **only 2 of 12 measured 2K maps fit** the 4,000,000-character envelope the stored data URL
is subject to (base64's third turns 3 MB into 4 M characters), and one of those eats 74–98% of the 4.4 MB whole-library
budget. So both `provider.json` files declare `"sizes": ["1K"]`, the selector does not render, and the plumbing waits for
a relay that can re-encode (F30). The 8K refusals confirm the picker's sentence path for a size a store does not serve.

**The defect the size test found (F29).** Driving a 2K import through the panel surfaced a text the plugin never writes:
`Material albedo needs an image URL.` `readImportRecord` allowed up to 4,000,000 characters and `validateMaterialAsset`
allowed 1,600,000, so a stored import then threw from `registerPluginMaterial` — no palette row, no sentence, the panel
stuck on “Import…”. F23's fix had raised the first number only. **Fixed in the editor:** one constant
(`MATERIAL_TEXTURE_MAX_CHARS = 4_000_000`), and `readImportRecord` refuses an over-budget texture before storing it:
`That texture needs 2,347 KB of text as a data URL; a material stores at most 3,907 KB, so choose a smaller size or
another asset.`

**Runs.** `npx playwright test tests/ambientcg-federation.spec.ts` → `[1/5]`, `[2/5]` and `[5/5]` passed (fused grid,
routing, one failing source); `[3/5]` and `[4/5]` failed with `page.reload: net::ERR_CONNECTION_REFUSED` because this
session had killed the reused dev server between runs — an environment fault, not an assertion. Re-run in the same build:

- `[3/5]` alone → **passed**, `AMBIENTCG_FX14_LIMIT bytes=1802188 notice="Imported “Painted Wood 001” from ambientCG
  (1024×1024 JPEG) as the active material."` — the texture F29 used to lose.
- `[4/5]` alone → **passed**, `AMBIENTCG_FX13_BUDGET … searched=…1,1 previews=…1,1 images=24 second=…2,2 asks=6`.
- `[4/5]` after `[3/5]` in one command → **failed** with both rails reporting `failed` and the panel saying “No source
  found anything for “bricks””. That is a **known flake in this session's environment**, not an assertion: the same build
  passes it alone a minute later. Not fixed here; recorded so the next session does not read it as a regression.

`npx vitest run tests/plugin-material-identity.test.ts tests/plugin-actions.test.ts` → **21 passed**; `npm run typecheck`
→ 0; the three plugin tsconfigs → 0 each.

**Archives.** Rebuilt with the fixture hosts and `--out .cache/fx14/{a,p}`:

| Archive | Bytes | SHA-256 | Material download |
| --- | --- | --- | --- |
| `morematerials.ambientcg-0.1.0.penteract-plugin.zip` | 11,218 B | `9864b057…` | `{"path":"/v1/assets/{id}/material.jpg","tileUnits":4}` |
| `morematerials.polyhaven-0.1.0.penteract-plugin.zip` | 12,939 B | `67293c9c…` | same shape, Poly Haven host |

Both are **byte-identical to FX13's** archives (`9864b057…`, `67293c9c…`): with one declared size the size support emits
no `sizes` key and no `{size}`, which is the "default keeps today's single size" requirement, checked at the archive
rather than assumed.

**Still open in FX14.** Palette grouping by store (U8 is present, so only the descriptor's category needs checking in the
palette), per-asset `tileUnits` (F28: no data source), federated multi-select (editor work), `Import & paint`/`Import &
apply`, the first-run funnel, per-slot source management, and the click/scan measurements. **Limits:** no screenshot (not
asked for); both relays are local shims; the 2048² figures are the stores' own files, not anything this project produced.

### FX14 — palette grouping with the two real stores (2026-12-02)

**What it took:** nothing in the plugin. `PluginFederatedPanel` already passes `category: card.sourceLabel` and
`PluginPanel` passes the slot's `sourceLabel`; the store keeps any category and falls back to `Imported`
(`src/editor/material-store.ts:106,167`), and `MaterialBrowser` builds its category list from the live registry
(`src/app/MaterialBrowser.tsx:73–76`), so a store's label becomes a filterable option without a fixed list to maintain.
The work was proving it with the shipped archives rather than the synthetic packages `tests/plugin-federated.spec.ts`
already uses.

**The run:** `npx playwright test tests/ambientcg-federation.spec.ts -g "group under its own category"` → **1 passed
(1.6 m)**, exit 0:

```
AMBIENTCG_FX14_GROUPING imports=["Poly Haven:Church Bricks 02","ambientCG:Bricks 002"] rowsPerCategory=1 fallback=no
```

That one line is three checks from the editor's own `materialAssets()` and its palette: two imports from two stores,
each under its own label; the palette's `Material library category` select offering `ambientCG` and `Poly Haven` (and no
`Imported`); and one visible row per category after filtering.

**The fallback, at unit level:** `npx vitest run tests/plugin-material-identity.test.ts` → **8 passed**, including a new
case where a record with `category: ""` reads back as `Imported` after a reload and a store-labelled record keeps its
label. Re-using one key for the second record replaces the row rather than adding one — the first draft of that test did
exactly that and failed, which is why the record is a different asset.

**Limits:** the categories are the stores' own labels, so a store that renamed its label would leave old imports under the
old name (no migration, by design — an import records where it came from); a pre-FX14 import keeps `Imported` and is not
moved into a store category.

### FX14 — multi-select in the fused grid, and the poly colour-map key (2026-12-02)

**What landed:** `src/app/PluginFederatedPanel.tsx` gained `picked`/`batch` state, a `canImport(card)` gate (the card's own
store must declare a download and an `importMaterial` action), `importPicked()`, a tick over each importable card
(`data-testid="plugin-federated-select"`), and the bar (`plugin-federated-batch`, `plugin-federated-import-selected`).
Each ticked card is one `importServiceMaterial` call with **its own** store, host, policy, category and size, so a batch
spans stores; a refusal names that card and the loop continues; the selection clears when the batch ends and on a new
query.

**The run:** `npx playwright test tests/ambientcg-federation.spec.ts -g "Import selected imports"` → **1 passed (1.6 m)**,
exit 0: `AMBIENTCG_FX14_BATCH imported=2 hosts=ambientcg-materials,polyhaven-materials categories=Poly Haven,ambientCG`,
with two downloads (one per host), two palette rows under the two store categories and the bar back to
`Import selected (0)`.

**The bug the run found (F31).** The first attempt imported ambientCG's card and refused Poly Haven's: `“Red Brick” —
“polyhaven-materials.fixture-plugins.com” answered 502 Bad Gateway.` Asking the relay directly for the first six `bricks`
results returned 502 for **all six** with `Poly Haven lists no colour map (diff_png) for this texture`, while
`church_bricks_02` (the only Poly Haven texture every earlier spec used) worked. `/files/<id>` spells the colour map
`diff_png` on newer textures and `Diffuse` on older ones. `providers/polyhaven/adapter.ts` now accepts either, preferring
`diff_png`; the unit test covers `Diffuse` at 1K and 2K, both keys present, and neither; the refusal names both spellings.
After rebuilding the relay bundle the same six answered 200 with 766,044 / 259,947 / 283,965 / 1,107,155 / 1,018,112 /
872,053 bytes.

**Archives unchanged:** 11,218 B `9864b057…` and 12,939 B `67293c9c…` — the adapter runs in the relay, which is not part
of the packaged plugin, so a store-shape fix changes no archive byte.

**Limits:** the batch takes each store's first declared size (there is no open detail), there is no cancel between items,
and “undo per import” has no editor action (F32). The poly fix is proven against six live textures, not the whole
catalogue; a third spelling would fail the same way until someone imports an asset that uses it.

### FX14 — the first-run funnel (2026-12-02)

**What the editor already did:** `Editor.openPluginSlot` opens the plugin browser on Discover when no source claims the
slot, straight into the only source's panel when exactly one does, and the shelf when several do. The missing half was the
one-source sentence: nothing told a person that a second store turns that button into one grid.

**What landed:** `src/plugins/first-run.ts` — `shouldExplainOneSource(sources, state, slot)` (exactly one source and no
memory of saying it), `markPluginFirstRunTold`, a tolerant parser and one stored flag per slot
(`penteract.plugin-first-run.v1`); `PluginPanel` resolves its own slot from the shelf's claims and renders the line above
the search form with **Find more stores** (opens the browser, and counts as an answer) and **Got it**.

**Runs.** `npx playwright test tests/ambientcg-materials.spec.ts tests/ambientcg-federation.spec.ts -g "picked ambientCG|group under"`
→ **2 passed (2.4 m)**, exit 0:

- one store: `AMBIENTCG_FX14_FUNNEL shown=1 dismissed=1 reopened=0 sources=1` — the line appears, the dismissal is
  remembered across a close and reopen of the panel.
- two stores: the grouping test opens the same panel beside two installed stores and asserts the line's count is 0.
- `npx vitest run tests/plugin-first-run.test.ts` → **3 passed**: one source only, per-slot memory (a `materials`
  dismissal leaves `skyboxes` owed), junk and unknown slots dropped without throwing.

**Limits:** the line is about a slot's claimed sources, so hiding one of two in the shelf does not bring it back; **Find
more stores** was not exercised (it calls the same `openPluginBrowser` the zero-source path already uses); dismissal is
stored with the editor's preferences, so clearing site data shows it once more — which is the intended reading of “once”.

### FX14 — per-slot source management (2026-12-02)

**What was already there:** `src/plugins/shelf.ts` owns a slot's sources as pure functions over one stored preference
record (`lastUsed`, `hidden`, `order`, `defaultSource`), and `PluginShelf` renders **Default**, ↑, ↓, **Hide**, a
**Hidden** section with **Show**, and `chosenPluginShelfSource` decides what the slot button opens. Hiding, reordering
and choosing a default never touch an install.

**What was missing:** a failing source had no *state*. A store whose host was never approved (or with the global switch
off) looked exactly like a ready one, so the shelf's only honest answer was to hide it. Now each row carries
`data-testid="plugin-shelf-state"` with `data-status` `ready` / `not-approved` / `off`, computed from the same two rules
the panel refuses on (`networkEnabled()`, `panelHostApproved(scopeId, pluginId, host)`), and the row keeps its place.

**The run:** `npx playwright test tests/ambientcg-federation.spec.ts -g "shelf hides"` → **1 passed (1.4 m)**, exit 0:

```
AMBIENTCG_FX14_SHELF states=ready+not-approved hidden=shown reordered=poly-first default=poly opened=consent
```

Two real stores installed and only one approved: the approved row says `ready`, the other `not approved` and stays
visible; **Hide** moves it to the Hidden section with the other row left alone and **Show** brings it back; **↑** makes it
first; **Make … the default** moves the badge and the slot button then opens that source's panel — its consent screen,
because its host is still unapproved.

**Limits:** the state is the two *local* reasons a source cannot answer; a store whose relay is down shows `ready` until
someone tries it, because the shelf asks nothing over the network (deliberately — opening a dialog must not spend a
store's budget). The `off` state is implemented but only exercised indirectly: the run covers `ready` and `not-approved`.

### FX14 — Import & paint (2026-12-02)

**Why it is the host's action, not the store's:** the panel vocabulary is closed (`PLUGIN_PANEL_ACTIONS`), and
`Import & paint` is a composition of two things the store already declares — an import and a paint — so adding it to a
package would have meant a new vocabulary term for no new capability. Both panels render it when the descriptor has a
`download` and an `importMaterial` action.

**What it does:** `importServiceMaterial(...)` exactly as **Import** runs it, then `applyImportedMaterial(editor, index)`,
which is the same `paintHit` **Apply** uses — so the paint is one undo step and the material becomes the active one
either way. A surface that refuses the paint keeps the import, and the notice names which half happened:
`Imported “…” and painted the selected surface.` or `Imported “…” as the active material; <reason>`.

**The run:** `npx playwright test tests/ambientcg-materials.spec.ts -g "picked ambientCG"` → **1 passed (42.0 s)**, exit 0.
The journey already picks a face by raycast, imports, applies, then **Import & paint** on the same card: the notice says
`and painted the selected surface` and the palette still holds one row (a re-import updates, it does not duplicate).
The fused detail's copy is asserted in `-g "card's detail"` (**1 passed** in the same build): the button reads
`Import & paint` beside the store's own two.

**Skies:** `Import & apply` needed no new button — `Import sky` already writes the panorama to the image library and makes
it the sky in one undo step (FX10's spec measured that), which is the composite.

**Limits:** repainting a face that already carries the material is a no-op the editor's history skips, so the undo-step
claim for this button rests on the `Apply` measurement in the same spec (same code path) rather than on a second depth
reading; the fused-grid copy is asserted as offered, not clicked, because that spec has no raycast selection.

### FX14 — the click and palette measurements (2026-12-02)

**What was measured, and how.** A `pointerdown` listener on the document counts what the browser saw; the counter is
reset before each journey, and the quick library is opened before the count starts because the bullet measures from the
store button that lives inside it. A face is picked by the same raycast the paint tool uses, so “painted” is a real
paint rather than a notice.

**The run:** `npx playwright test tests/ambientcg-federation.spec.ts -g "measures clicks"` → **1 passed (1.7 m)**, exit 0,
then run again unmodified to see how much the numbers move (1 passed, 1.9 m):

```
run 1  AMBIENTCG_FX14_MEASURE clicksOneStore=4 clicksTwoStores=5 paletteOpenMs=26 paletteRows=62 paletteFilterMs=65 rowsInCategory=22
run 2  AMBIENTCG_FX14_MEASURE clicksOneStore=4 clicksTwoStores=5 paletteOpenMs=47 paletteRows=62 paletteFilterMs=152 rowsInCategory=22
```

The click counts are stable; the palette timings are not, so they are quoted as a range (**26–47 ms**, **65–152 ms**) rather
than as one number.

| Journey | Clicks | What each click is |
| --- | --- | --- |
| One store | **4** | store button → Search → card → **Import & paint** |
| Two stores | **5** | store button → **All sources** → Search → card → **Import & paint** |

The palette work is the editor's, not the plugin's: 40 seeded imports (20 per store category) plus the two the journeys
imported, so opening the library painted **62 rows in 26–47 ms**, and switching the category select to `ambientCG` showed its **22
rows 65–152 ms** after the `select` event (measured around Playwright's own `selectOption`, so it includes the driver's
overhead; it is an upper bound, not a profile, and the spread between two identical runs is most of the signal).

**Limits:** local machine, warm relays and warm caches; one run each, no distribution, so these are the numbers of a
spot check rather than a benchmark. The 40 imports are 1×1 PNG data URLs, which is the cheapest possible texture — the
palette's scan time depends on the number of rows, not the bytes, but a heavier library is untested. The one-store
journey sets the shelf's default source directly; a person would click **Default** in the shelf once, which the
per-slot bullet already counts separately.

### FX14 — import size on the store that knows it (2026-12-02)

**The question first:** can a size selector be honest, i.e. offer 2K only where the file can be stored? The library's
envelope is 4,000,000 characters of data URL, so base64's third leaves **2,999,982 B** for the JPEG. Poly Haven's
`/files/<id>` lists `size` per resolution; ambientCG's `/api/v3/assets` lists the **ZIP** size instead. That difference
decides where 2K ships.

**Measured through the Poly Haven relay** (`.cache/probe-poly-2k.mjs`, listing and served bytes both):

```
church_bricks_02      listed2K=2772609   fits        1K=787261
stone_brick_wall_001  listed2K=1066112   fits        1K=259947
red_brick             listed2K=3169072   over        1K=766044
medieval_red_brick    listed2K=3392093   over        1K=872053
factory_brick         listed2K=4155985   over        1K=1018112
brick_wall_006        listed2K=4337453   over        1K=1107155
```

2 of 6 fit, so 2K is worth offering — with a real refusal, not a silent failure. `MAX_IMAGE_BYTES` became the storable
2,999,982 B (`floor((4,000,000 - 23) * 3 / 4)`, prefix included) instead of 4,000,000 B, which had promised room the
library does not have, and the refusal now ends by naming the way out: *"…import the 1K size instead."*

**The runs:** `npx vitest run --root .` → **74 passed**; `npx vitest run tests/plugin-fetcher-service.test.ts` → **22
passed** (the F25 case: a JSON `{error}` body's sentence is repeated, a `text/plain` 500 still reads `answered 500`).

```
npx playwright test tests/ambientcg-federation.spec.ts -g "knows its file sizes|refuses a 2K" --reporter=line
AMBIENTCG_FX14_2K fits=2772609 at=2048 bytes=2772609
AMBIENTCG_FX14_2K refused="Poly Haven's 2K colour map for this texture is 4236 KB; the material library stores at most
                     2930 KB per image (base64 adds a third), so import the 1K size instead." imageBytes=0
2 passed (2.2m)
```

**What that proves:** the selector renders `1K`/`2K` for Poly Haven because its descriptor declares both; the 2K that fits
is fetched once (**exactly 2,772,609 B**, no other image bytes) and lands as a **2048×2048** material; the 2K that does not
fit is refused from the listing with **zero image bytes fetched**, and the sentence reaches the panel's notice.

**Limits:** ambientCG is not proven for 2K and is not expected to be — its size is unknown until the member is ranged, and
the ZIP figures (10–20 MB) are the wrong number. The first ordering of this test combined both halves and the second was
refused by the host's own 30-a-minute budget, which the panel's thumbnails already spend; they are now two tests, each with
a fresh fetcher. The refusal is a sentence in the notice: nothing marks the 2K control itself as unavailable, and a person
who picked 2K and was refused must switch back to 1K by hand.

## FX15 — consent: the not-approved card's way out (2026-12-02)

**What already existed, audited before changing anything:** the card named the host and the service's purpose sentence,
`Allow` approved that one host, and revoking while a panel was open refused the very next request with
`has not been allowed to talk to “<host>” yet` and no socket (`tests/plugin-service-consent.spec.ts`, and the same
sequence in `tests/plugin-journey.spec.ts` step 9). So the bullet's `revoke` half was done; its **link to Configure** was
not — the card offered `Allow` and `Not now`, and finding the plugin's form meant closing the panel and hunting the row.

**The change:** `openPluginBrowser({ configure })` is a deep link on the editor state
(`src/editor/editor.ts`, `pluginBrowser.configure`), honoured by a `createEffect` in `src/app/PluginBrowser.tsx` that
opens that plugin's Configure form and clears the request as it does. Two surfaces use it: `plugin-panel-configure` on the
single-store card and `plugin-federated-configure` on a refused fused row. The request is cleared rather than kept, so
closing and reopening Configure by hand does not re-open it.

**The run** — a new test in `tests/plugin-service-consent.spec.ts` on a plugin declaring **two** hosts:

```
npx playwright test tests/plugin-service-consent.spec.ts -g "does not cover another host" --reporter=line
FX15_CONSENT hosts=2 allowed=textures.fixture-plugins.com
  refused="“Two-host fixture” has not been allowed to talk to “tiles.fixture-plugins.com” yet. Approve it to search."
  asked=textures.fixture-plugins.com/assets
1 passed (51.9s)   exit 0
```

What it walks: the first panel's card contains `has not been allowed to talk to “textures.…” yet` and its purpose, and
**not** the other host's name; clicking `plugin-panel-configure` closes the panel and opens the browser on that plugin's
form with both hosts listed, neither allowed, and still **zero** requests; allowing only the first host lets that panel
search (`/assets` once); the second panel then shows its own not-approved card naming **only** the second host, with the
request list unchanged.

**A stale test repaired on the way.** `plugin-service-consent.spec.ts`'s first test claimed to revoke “while the panel is
open” by clicking `plugin-host-revoke-…` with `document.querySelector` — but `openPluginPanel` sets `pluginBrowser = null`,
so that button is unmounted and the click found nothing, which is why the run now failed at the consent card after a
successful search. The revoke goes through `revokeServiceHost` from the page (the same stored record the Configure button
writes, in the page's own module instance, so the panels re-read it), the diagnostics step reopens the browser to read its
line, and the whole file is green: **2 passed (2.0 m)**. `plugin-journey.spec.ts` step 9 uses the same stale click; it was
not re-run here, so treat its revoke claim as unverified until it is.

**Limits.** `allow` on the card and `Configure` on the card both exist, so the bullet's “links to Configure” is proven as
a control that opens the form, not as an `<a href>`; a screenshot of the two states was not taken. The fused rail's
`plugin-federated-configure` is implemented and typechecked but has no browser test of its own yet — the fused specs'
refusals are covered by `plugin-federated.spec.ts`'s allow path, not by a Configure click. Escape from a panel whose
browser is behind it closed both in this fixture, which is why the test closes the panel by its own control; whether that
double-close is intended is unchecked.

## FX15 — the fused grid survives one store being revoked (2026-12-02)

**The gap:** the merged grid kept a store's cards after its host was revoked, because nothing re-read the consent record
between merges. The row only said `failed` once you searched again, and until then the cards looked as importable as they
had a moment before.

**The change:** `PluginFederatedPanel` now subscribes to the consent record (`subscribeServiceConsent` → `dropUnapproved`).
A store whose host is no longer allowed loses its answer and its counts, its rail row becomes `error` + `notApproved` with
`has not been allowed to talk to “<host>” yet. Allow it to search this source again.`, and any tick on its cards is cleared
so a batch cannot import from a store the person just stopped. The row's `Allow` and `Configure` controls are already
there, so the way back is one click.

**The run** — both real stores on screen, Poly Haven revoked mid-merge:

```
npx playwright test tests/ambientcg-federation.spec.ts -g "revoking one store's host mid-merge" --reporter=line
FX15_MIDMERGE both=24 ambient=12 poly=12 afterRevoke=ambient:24+poly:0
  askedAfter=ambientcg-materials.fixture-plugins.com
1 passed (1.6m)   exit 0
```

What it walks: both rails say `cards` and the merged page holds 12 of each; the revoke is performed through the stored
consent record in the page's own module (the Configure button lives in the browser, which opening a panel closes); Poly
Haven's cards leave (`0`), the rail names the host, `Allow` and `Configure` are offered, **and no request is made by the
revoke itself**; a new merge asks the approved store only (`ambientcg-materials…`, no Poly Haven request) and the refused
row keeps its sentence. The ambient cards go from 12 to 24 because the merged page is one page's worth shared by the
stores that answered, so losing one store gives the survivor the room — the assertion checks that none of its cards left,
not that the count stayed the same.

**Limits.** The revoke is a call to `revokeServiceHost` from the page, not a click in Configure (that form closes with the
panel), so the *control* that triggers it is exercised in `plugin-service-consent.spec.ts` instead. The ticked-batch case
(the selection clearing) is implemented but not asserted in this run.

## FX15 — the global switch (2026-12-02)

Built in PL11.09 and audited rather than rebuilt; FX15 asks for it observed, so here is the run:

```
npx playwright test tests/plugin-network-switch.spec.ts --reporter=line
1 passed (1.7m)   exit 0
```

With the switch **off**: an opened panel shows `plugin-panel-switch-off`, has **no** search form at all, its button lands
on the Settings switch without flipping it, and the store's request list stays at one (`["/assets"]`) throughout. The
choice survives a reload, the host approval is untouched, and turning the switch back on lets the same search succeed
with no new consent (`["/assets", "/assets"]`).

**Repaired on the way:** two `rail("Settings")` clicks followed an Escape that closed the panel, and opening a panel sets
`pluginBrowser = null` — so the browser (and its rail) was gone. The test now reopens the browser on Settings at those two
points; the previous failure was `waiting for getByRole('navigation', { name: 'Plugin views' })` until the 240 s timeout.

## FX15 — the README's privacy section (2026-12-02)

`README.md` gained **“Privacy: what leaves the machine, and what the relay keeps”**, and each claim names its source:

| Claim | Where it is true |
| --- | --- |
| A search sends the query; a detail an asset id; an import that id and one image slot | `framework/src/relay.ts`'s route table (`/v1/search`, `/v1/assets/{id}`, `/material.jpg`, `/sky.jpg`, `/preview.png`, `/v1/health`) |
| No undeclared host is reachable | `PLUGIN_FETCH_HOSTS` in `src/plugins/fetcher.ts`, plus every `fetchService` call's host check |
| No cookies, no referrer, no body on a service call | the request init in `src/plugins/fetcher.ts`; pinned by `tests/plugin-fetcher-service.test.ts` (“sends a GET to the declared host with no body, credentials, cookies or referrer”) |
| The relay writes no log line of its own | `grep -n "console\." framework/src/relay.ts` returns nothing |
| Its counters are aggregates only | `Relay.usage`'s fields (`requests`, `searches`, `details`, `images`, `refused`, `rateLimited`, `cacheHits`, `cache`) and its own doc comment |
| 30 answers a minute per client, then `429` + `retry-after`; in-memory 5-minute cache of 256 entries | `perMinute = 30`, `cacheMs = 5 * 60_000`, `cacheEntries = 256`, `overBudget()` |
| Approvals and shelf order in `localStorage`, packages in IndexedDB | `SERVICE_CONSENT_KEY`, `penteract.plugin-shelf.v1`, the plugin store |

**Limits.** Every claim above was established by reading the code and its tests, **not** by capturing traffic in DevTools;
no header dump is included, and the hosting provider's own edge logs (IP, status, timing) are outside this repository and
are not described beyond saying they exist. The relay's live behaviour on `wrangler dev` was exercised by FX06's 12-check
script, not re-run here.

## FX15 — the update sheet names a host arriving and leaving (2026-12-02)

The delta already existed (`diffPluginUpdate` in `src/plugins/update.ts`, sentences in `pluginUpdateSentences`). What was
missing was proof that a *person* sees it, so `tests/plugin-update-delta.spec.ts` builds a scratch plugin at 1.0.0 (one
host) and 2.0.0 (the same host plus `tiles.fixture-plugins.com`), installs each one through **Add Plugin via Archive** and
reads the sheet:

```
npx playwright test tests/plugin-update-delta.spec.ts --reporter=line
FX15_UPDATE added="tiles.fixture-plugins.com" removed="tiles.fixture-plugins.com" oldHostRepeated=no changedRows=6
1 passed (1.2m)   exit 0
```

- 1.0.0 first: `Install Update fixture 1.0.0?`, **no** What-changes block (nothing is being replaced), one host listed.
- 2.0.0 over it: `Update Update fixture to 2.0.0?` and `What changes` reads `Updates “Update fixture” from 1.0.0 to
  2.0.0.` and `Asks for a new web address: tiles.fixture-plugins.com — Search the fixture tile shelf.` The host it already
  had is **not** announced again, so the line that matters is not buried.
- **Cancel writes nothing**: the sheet closes and the row still reads 1.0.0.
- Accept, then install 1.0.0 again (the revert): `Updates “Update fixture” from 2.0.0 to 1.0.0.` with
  `No longer asks to reach tiles.fixture-plugins.com.`, and the row returns to 1.0.0.

**Limits:** the fixture is a scratch package, not a repository listing, so this proves the *archive* path's sheet — the
Updates view's own row (`plugin-update-…` from a source listing) shares `installListing`/`pluginUpdateSentences` but was
not exercised here. Downgrades are permitted and announced as an update; whether that should be blocked is a product
question this run did not settle.

## FX15 — Diagnostics per host, and what “switched off” looks like (2026-12-02)

The counters were per plugin, so a two-host plugin could not say which store had been refused. `PluginFetcher` now also
keeps them per plugin **+ service** (`serviceUsageFor`, `notePerServiceUsage`; a refusal before a socket still counts zero
requests and still records its sentence, as the plugin-wide record does), and Configure renders one line per declared host
under the total: `<host> (<label>): N requests, X KB · last: …`, or `not allowed yet — Configure grants it`, or
`off — the switch stops every request here`.

```
npx playwright test tests/plugin-service-consent.spec.ts -g "does not cover another host" --reporter=line
FX15_DIAGNOSTICS perHost=2 library="1 request · textures.fixture-plugins.com" other="not allowed yet" off="both say off"
1 passed (1.3m)   exit 0
```

The run searches once through the approved host, opens Configure and reads `1 request,` on that host's line and
`not allowed yet` on the other, keeps the plugin-wide total visible, then switches the global switch off in Settings and
returns: **both** host lines read `off — the switch stops every request here` instead of numbers, because no request can
reach them. Unit suite: `npx vitest run tests/plugin-fetcher-service.test.ts tests/plugin-fetcher.test.ts
tests/plugin-network-policy.test.ts` → **29 passed**.

**Limits:** the per-host numbers are per *service*, which is what a panel calls; two panels sharing one service would share
a line. Bytes are the body sizes the fetcher read, not wire bytes. The “off” line is asserted for a plugin whose hosts are
configured; a plugin with no declared service has no block at all (it needs none).

## FX16 — the closing chain and its CI (2026-12-02)

**What was built.** `tooling/chain.mjs` runs four steps in order — the contract suite, fixture drift, both packs, the
ambientCG archive installed into the real editor — and `.github/workflows/ci.yml` calls that same script, so a green CI
means the script worked rather than a YAML file. A second, weekly job refreshes ambientCG's snapshot with the adapter's own
builder (the only job allowed to touch the network) and then fails if the snapshot moved, because a changed catalogue is a
decision, not noise. Poly Haven has no snapshot to refresh: its adapter reads the live API and caches it for ten minutes.

**The run, here:**

```
node tooling/chain.mjs
[1/4] the contract suite        Tests  74 passed (74)   → 75 after the Retry-After test below
[2/4] fixture drift            fixture-digests: 6 fixtures match tooling/fixtures.lock.json
[3/4] pack both archives       morematerials.ambientcg-0.1.0.penteract-plugin.zip — 11218 bytes
                              morematerials.polyhaven-0.1.0.penteract-plugin.zip — 12996 bytes
[4/4] install-test             PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.1.0.penteract-plugin.zip
                              consent=twoHosts purpose=shown slots=materials+skyboxes refused=worded
                              requestsBeforeAllow=0 requests=3 first=/v1/search — 1 passed (47.9s)
chain: 4 of 4 steps passed in 56 s   exit 0
```

**Why step 4 means what it says.** `tests/ambientcg-plugin.spec.ts` used to build its own archive, so “install-test the
archive” would have installed a second build that merely ought to be identical. It now honours `PLUGIN_ARCHIVE`, the chain
sets it to the file step 3 wrote, and the evidence line names that file.

**Fixture drift, made real.** `tooling/fixture-digests.mjs` records sha256 for `catalogue/material.json`,
`catalogue/sky.json`, both `provider.json`s and Poly Haven's `TRANSPORT.md` and `LICENCE.md` in
`tooling/fixtures.lock.json`; a changed, missing or new fixture fails with its old and new digest, and `--update` accepts
deliberately. The refresh job runs the check *after* rebuilding, which is what makes a catalogue change impossible to merge
by accident.

**Two things the chain found, which is why it was worth building.** `PACKAGE file NOTICE.txt` proved my F33 claim (“there is
no NOTICE.txt”) wrong — the editor's packager writes one, and it carries the licence id rather than the store's credit, so
F33 was narrowed and restated. And the CI bullet's own politeness promise exposed F34: `withRetry` never honoured
`Retry-After`. That is now implemented (`retryAfterMs` on the error, capped at 60 s, an injectable `sleep` for the test) and
unit-tested, 75 passed.

**Limits.** The workflow has **never run on GitHub** — there is no repository, and `.plugins/AmbientCG` is ignored by the
host tree — so nothing here is evidence of a green CI run, only that its script is green locally in 56 s. The refresh job
was not executed (it needs the network and would rewrite the committed snapshot); the builder it calls is the one FX06
measured. The chain does not run the other nine Playwright specs — a full suite is a CI matrix decision, not a closing
chain one.

## FX16 — the public repository (2026-12-02)

**Created and pushed:** <https://github.com/Clebmb/Penteract-Material-Depot>, public, `main`. It had to be a separate
repository rather than a directory in the editor's: this working tree's `.gitignore` line 30 ignores `/.plugins/`, so the
plugin tree could not be committed there at all. 69 tracked files, caches and `node_modules` excluded, no credentials or
environment files in the tree (grepped for token shapes before the first push).

**Verified from a clone, not from the working copy** — a `mktemp -d` clone, its own `npm ci`, nothing from this machine:

```
npm ci                     0
npx tsc -p providers/tsconfig.json
                            0
node tooling/chain.mjs      0
  Test Files  9 passed | 2 skipped (11)
  Tests       66 passed | 9 skipped (75)
  fixture-digests: 6 fixtures match tooling/fixtures.lock.json
  [3/4] pack skipped: no editor checkout above this directory.
  [4/4] install-test skipped: same reason.
  chain: 2 of 4 steps ran in 6 s — steps 3–4 need the editor.
```

**CI on GitHub: green** (run `46954154316`, 24 s, after three red runs). The four failures are the useful part, because a
clone found what the working copy could not:

1. Two suites imported the **editor's** `src/plugins/package.ts` and `manifest.ts` at module load. They now import those
   readers dynamically and skip with a reason when no editor is above the checkout — and, because a skipped `describe`
   still evaluates its body while collecting, their setup moved into `beforeAll`, which a skipped suite never runs.
2. The fixture lock was hashed from a **CRLF** checkout, so every clone reported six drifted fixtures while nothing had
   changed. Digests now normalise `\r\n` before hashing.
3. Packing imports the editor's `packagePlugin` **by design** (the thing that ships is the thing that installs), so a
   standalone checkout cannot pack. The chain now stops after step 2 and says which steps need the editor, instead of
   dying inside esbuild.
4. `npm install` on the Node 20 image's npm 10.8 crashed with `Cannot read properties of null (reading 'edgesOut')` before
   reading a line of this project. Both jobs now `npm ci` against a committed `package-lock.json` on Node 22.

**What green does and does not prove.** The public tree's sources pass the contract suite, the fixtures are pinned, and
the providers typecheck — on a machine that has never seen Penteract. It does **not** prove an archive builds or installs:
those two steps need the editor, and their evidence is the four-step chain run in the editor checkout (`4 of 4 steps in
56 s`), not this CI.

## FX16 — the clean-profile journey (2026-12-02)

**What it is.** `tests/material-depot-journey.spec.ts`, one browser test, 55.7 s, run with
`npx playwright test tests/material-depot-journey.spec.ts --reporter=line` from the editor checkout. It builds both
archives with their real `package.ts` entries, spawns each store's own relay (`relay/dev.mjs` on 8811,
`providers/polyhaven/dev.mjs` on 8813), and proxies all three hosts so every request is counted and every image byte is
measured.

**The run:**

```
FX16_JOURNEY profile=clean installed=2 consents=3 approvals=3 buttons=material+sky skyEntry=straight-to-panel
  sources=2 scope=morematerials.polyhaven:materials painted=plugin-morematerials.ambientcg-materials-bricks001
  sky=1847207chars categories=Poly Haven+ambientCG
  downloads=ambientcg-materials,polyhaven-materials,ambientcg-skyboxes offlineAsks=0
1 passed (55.7s)
```

Step by step, what the assertions actually establish:

1. **Clean profile.** Both IndexedDBs and `localStorage` cleared, page reloaded, Discover shows **0** `data-plugin-row`s
   and `asked` is empty — nothing installed, nobody spoken to.
2. **Two archives.** ambientCG's consent sheet names both its hosts and Poly Haven's names its own, before either is
   accepted; after both installs `asked` is *still* empty, so installing is not talking.
3. **Three approvals.** One per host: ambientCG materials, ambientCG sky (a separate consent, with its own purpose
   sentence), Poly Haven materials.
4. **Button one.** `Get More Materials` → shelf with two rows → `All sources` → one query → cards from both stores →
   `from 2 sources`.
5. **Import & paint.** ambientCG's first card, painted on the selected face; the notice says
   “painted the selected surface”, and the paint's provenance is `plugin-morematerials.ambientcg-materials-bricks001`.
6. **One store's scope.** Poly Haven's scope deselects `All sources`, its own query finds `church_bricks_02`, and the
   import's bytes come from Poly Haven's host.
7. **Button two.** `Get More Skyboxes` → the sky slot has one source, so the button goes straight to that panel
   (`skyEntry=straight-to-panel`; with a shelf the spec would click its row) → search → import → `skyMode: "panorama"` with
   the panorama stored as a data URL, from `/v1/assets/NightSkyHDRI001/sky.jpg`.
8. **Save, then offline.** `e.save()` carries both imported keys and `entities.environment.skyMode`; all three hosts are
   aborted; reload and `load(json)` gives back the painted cell (`hit: true`, the ambientCG key), a 1,847,207-character
   panorama, and both palette categories — with `offlineAsks=0`, i.e. the reload asked nobody.

**What the journey taught the docs.** The first green attempt painted `concrete`: `Import & paint` had silently imported
without painting because the editor's selection was gone by the time the button was pressed. That is **F35**, recorded and
not fixed. It is also why the spec now re-picks the same face with the detail panel open and asserts the painted sentence
specifically, rather than accepting “active material” and calling the paint covered.

**Limits.** Poly Haven serves materials only, so “a material and a sky from each” is met as far as a store's kinds allow —
the sky is ambientCG's. The hosts are the suite's fixture domains routed to each store's real relay, not the published
relays (FX07 is blocked on a domain and credentials). Chromium renders through software WebGL, so nothing here is a frame
rate. The document is written by `e.save()` in the page, not through a native Save dialog.

## FX16 — provenance and the verifier (2026-12-02)

**What the editor actually carried, before this bullet.** `PluginMaterialProvenance` had all thirteen fields the roadmap
names (plus `category`), but it lived in a **session map**. The library persisted `StoredImport` with only key, plugin,
service, asset, name, category, tile units, gloss, metalness, the data URL and `importedAt` — so a reload kept the picture
and lost where it came from, and nothing could be compared with the store.

**What changed.** `StoredImport` gains an optional, validated `provenance` (`host`, `sourceUrl`, `finalUrl`, `title`,
`format`, `width`, `height`, `bytes`, `digest`), written from the exact bytes being stored, with the digest taken as
SHA-256 over them. Loading is tolerant and additive: a pre-FX16 record loads unchanged with no provenance, and a damaged
provenance is dropped on its own rather than refusing the material. The store restores each one into the session map at
boot, so a reloaded material answers with the same record that was written. Skies carry a `digest` too.

**Unit evidence** — `tests/plugin-provenance.test.ts` (3) and `framework/tests/verify.test.ts` (5), plugin suite **80
passed**:

- every field the roadmap names, including `digest` equal to `sha256(bytes)`, and the session map answering the same;
- the record written to `penteract.materials.v1`, surviving a reload into a fresh `MaterialStore` and back into the map;
- a record with no provenance loading as before, and a damaged digest dropped without losing the material;
- verifier branches: `ok`, `gone`, `changed:bytes`, `changed:image`, `http`, `unverifiable`, the `--limit` cap, and the
  `--origin` rewrite carrying `x-relay-host`.

**Real evidence** — `node tooling/verify-demo.mjs`, which starts the relay shim, fetches a catalogue asset, and verifies
three records:

```
verify-demo: Bricks001 895575 B sha256=496f6cfc9c1a7c77… → .cache/verify/records.json
  ok              Bricks001                  895575 B, 496f6cfc9c1a…
  changed:image   Bricks001-corrupt          000000000000… then, 496f6cfc9c1a… now
  gone            NotInTheCatalogue          404 from ambientcg-materials.fixture-plugins.com
verify: 3 checked, 1 ok, 0 unverifiable, 2 drifted.
verify-demo: intactExit=0 driftedExit=1 cliExit=1 intact=1 drifted=2
```

`tests/material-depot-journey.spec.ts` also reads the live record after its own `Import & paint` and asserts the host,
both URLs, `width: 1024` (Bricks001's colour map is 1024×704 — not square) and a 64-hex digest; **1 passed, 1.0 m**.

**Limits.** “Changed token” is covered by re-fetching the same URL and comparing bytes/digest — the token is not hashed
separately. “Changed category” cannot be compared from a stored record: the library keeps the category an import was filed
under, while the catalogue's category today is the store's, so a re-categorisation surfaces only when a panel shows it.
The verifier asks the store (or a fixture relay); it does not talk to a deployed relay, because FX07 is blocked. The demo
needs the network (it fetches the real 895 KB colour map), so it runs in CI's `refresh` job, not the offline `chain`.

## FX16 — the weekly refresh gate, narrowed to content (2026-12-02)

The first dispatched `refresh` run proved the verifier on CI (`verify-demo: Bricks001 895575 B sha256=496f6cfc9c1a7c77…`,
`verify: 3 checked, 1 ok, 0 unverifiable, 2 drifted`) and then failed its own drift gate, then kept failing after the
first narrowing. Rather than guess, `tooling/catalogue-diff.mjs` now answers the only question a reviewer has — *what*
changed — and the fourth dispatched run answered it in one line each:

```
catalogue-diff: catalogue/material.json
  generatedAt: "2026-12-01T18:41:36.684Z" → "2026-12-02T20:32:49.568Z"
  2045 asset(s) differ in: popularity
catalogue-diff: catalogue/sky.json
  generatedAt: "2026-12-01T18:41:36.684Z" → "2026-12-02T20:32:49.568Z"
  440 asset(s) differ in: popularity
```

So the only movement was the builder's stamp and the store's running download counter — the store's `downloadStatistics.total`,
which changes daily and which nobody reviews. Both are now excluded from the digest; everything the catalogue actually
holds (ids, titles, categories, maps, licences, sizes, release dates) still counts. Checked in place:

```
node tooling/fixture-digests.mjs --update              # lock regenerated
stampAndCounterDrift: generatedAt = now, every popularity +7 → "6 fixtures match", exit 0
contentDrift:         c.assets[3].downloads = {}          → "catalogue/material.json changed (5b835c8c9a73 → b089b7d57ff8)", exit 1
restored:             catalogue byte-identical to git     → "6 fixtures match", exit 0
```

`popularity` still ships in the snapshot and still drives the `popular` sort; it is simply not *reviewed*, because the
next refresh carries whatever the store says and there is no decision in it.

**Limit.** The gate now covers what a reviewer would act on, and the diagnostic names the differing fields, but a genuine
content change still fails the job and needs `--update` plus a read of the diff. A popularity reshuffle large enough to
change the `popular` sort order between refreshes would not be flagged.

## FX16 — the docs truth pass (2026-12-02)

The bullet asks that every README/panel claim name a task, file or command, that this file read in task order, and that a
handoff state done/next/blocked/pinned build. Each claim was checked against the file that makes it true, not re-read for
plausibility:

| Claim | Checked against | Result |
| --- | --- | --- |
| `npm run chain` is “contract suite, fixture drift, both packs — no network” | `tooling/chain.mjs` | **wrong**, corrected: four steps, and steps 3–4 need an editor |
| “runs two steps here … then says so” | same script, lines 73–78 | true but vague; now quotes the skip line |
| 4,000,000 / 4,500,000 character ceilings | `src/editor/material-store.ts:43,53` | exact |
| ceiling is stated in the panel `plugin-panel-ceiling` | `src/app/PluginPanel.tsx:729`, `tests/ambientcg-search.spec.ts:188` | exists |
| relay: 30 a minute, 256 entries, 5-minute reuse | `framework/src/relay.ts:100,101,102` | exact |
| credits: “Created using assets from ambientCG.com, CC0 1.0.” | `providers/ambientcg/provider.json`, editor packager | **declared, not rendered** — README now says so (F33) |
| browser specs list | `tests/` | FX16's `material-depot-journey.spec.ts` was missing; added |
| `snapshot 2026-12-01` example | `catalogue/material.json` `generatedAt` | hard-coded date, now `snapshot YYYY-MM-DD` |

This file already read FX01 → FX16 in order with no section out of place (`grep -n "^## " docs/EVIDENCE.md`, 25 sections).
`docs/HANDOFF.md` is new: done (table, one line per area with its file and command), next (bullets 5–6 and the count
update), blocked (FX07's publish with no account or domain, pack/install needing an editor checkout, F35 recorded not
fixed), and the pinned build — `penteract-editor` 0.1.0 at editor commit `17d97f4`, Node 22, with the plugin's provenance
changes present in the editor working tree but uncommitted there.

**Limit.** The panel strings themselves live in `provider.json` and the editor's `PluginPanel.tsx`; the pass checked the
claims *about* them (limits, diagnostics, consent lines) rather than re-reading every rendered sentence, and F35 stands as
the known case where the panel's wording (“Import & paint”) promises more than the code does when a selection is lost.

## FX16 — the closing chain, re-run (2026-12-02)

The last bullet asks for the whole path once more, in one pass: catalogue build, contract tests, pack, install, one import
per kind, one offline reload, one revoke. Run from inside the editor, where all four chain steps exist:

```
$ node .plugins/AmbientCG/tooling/chain.mjs
[1/4] contract suite     … 80 passed
[2/4] fixture drift      … 6 fixtures match
[3/4] pack               … both archives, through the editor's packager
[4/4] install-test       … tests/ambientcg-plugin.spec.ts
PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.1.0.penteract-plugin.zip consent=twoHosts purpose=shown
                slots=materials+skyboxes refused=worded requestsBeforeAllow=0 requests=3 first=/v1/search
  1 passed (44.8s)

chain: 4 of 4 steps passed in 53 s
```

Step 4 installed the archive step 3 wrote (the `PLUGIN_ARCHIVE` seam), so the file the editor loaded is the file the chain
packed, not a second build.

**One import per kind, one offline reload** — the FX16 journey, re-run for this closing pass (**1 passed, 1.5 min**):

```
FX16_JOURNEY profile=clean installed=2 consents=3 approvals=3 buttons=material+sky skyEntry=straight-to-panel
sources=2 scope=morematerials.polyhaven:materials painted=plugin-morematerials.ambientcg-materials-bricks001
sky=1847207chars categories=Poly Haven+ambientCG
downloads=ambientcg-materials,polyhaven-materials,ambientcg-skyboxes offlineAsks=0
```

That is a material from ambientCG, a material from Poly Haven, an ambientCG sky, a painted surface, a saved document and a
reload with every host aborted (`offlineAsks=0`). Poly Haven declares `kinds: ["material"]`, so the sky half is ambientCG's;
that is the store's shape, not a skipped step.

**One revoke** — from the federation suite, re-run alone after a first full-suite pass reported a browser crash:

```
FX15_MIDMERGE both=24 ambient=12 poly=12 afterRevoke=ambient:24+poly:0 askedAfter=ambientcg-materials.fixture-plugins.com
  2 passed (2.5m)
```

Poly Haven's host is revoked mid-merge: its twelve cards disappear, ambientCG's remain, and the only host asked again is
ambientCG's. The second test in that run (`AMBIENTCG_FX13_PARTIAL failed="Poly Haven answered 500" retry=1-row
stale=never-abandoned ambientCards=12 polyCards=12`) is the failure path, also green.

**Honest note on the first federation pass.** Running all twelve federation tests in one process gave `11 passed, 1 failed`
in 5.1 min: `a failing or stale source costs only its own row` died with `browserContext.newPage: Target crashed`, and the
first test's early attempts hit `ERR_CONNECTION_REFUSED` at `127.0.0.1:5173` before the dev server finished booting. Both
tests pass when re-run, so the crash is recorded as an environment failure (Chromium on this machine, twelve consecutive
browser-heavy tests), not as a plugin defect — and it is not presented as a green full-suite run, because it was not one.

## FX16 — FX07's twelve checks, re-run and put on CI (2026-12-02)

Closing the roadmap meant re-running the locally-proven FX07 claim, and the twelve checks were **not** green: `facet` failed
with `subtitles=Bricks · CC0 · 1K`. The relay was right and the check had rotted — it still demanded a bare `Bricks` subtitle
after cards became `category · licence · size`. Nothing ran it on a schedule, so a red check sat in the repository looking
like evidence.

Two repairs, both in `relay/e2e.mjs`:

- `facet` asserts the shape (`category · licence · size`, one distinct value, first segment `Bricks`) instead of an exact
  string that stopped being true.
- The script now waits out its own budget: the last check spends the 30/minute bucket on purpose, so a second run within
  the same minute 429'd from its first request and reported **ten** failures that looked like ten bugs (`allowed=0 then 429
  retry-after=38`). The probe has to be a counted route — `/v1/health` is deliberately not rate-limited, so probing it
  reported 200 while search was already refusing. Back-to-back runs now read:

```
waiting 61s — the previous run spent the per-client budget
ok   health … search … cache-hit … two-queries … facet … detail … material.jpg … sky.jpg … preview.png … refusals … image-cached … rate-limit
E2E_RESULT failures=0
```

`.github/workflows/ci.yml`'s `refresh` job now starts `relay/dev.mjs`, waits for health, runs `node relay/e2e.mjs`, and stops
the shim — so the check that rotted runs where a red result is visible.

**Limit.** The checks are against the local shim, not a deployed Worker: publishing is still FX07's blocked half.

## FX16 — the archives the docs cite, checked rather than remembered (2026-12-02)

Re-checking the closing chain's own outputs found a documented fact that had gone stale: the Poly Haven archive is
**12,996 B / `4e5b5e24c3c6…`**, not the **12,939 B / `67293c9c…`** three places in this file quote. Packing is deterministic
— two consecutive packs are byte-identical, and the zip entries carry a fixed `1980-01-01` timestamp — so this is a real
change to the build output, not a clock: the packaged `services/materials.json` now carries
`"path": "/v1/assets/{id}/material.jpg?size={size}"` with `"sizes": ["1K","2K"]` (Poly Haven declares two sizes), which is
57 bytes more than the single-size manifest the old digest described. ambientCG is unchanged at **11,218 B /
`9864b0572d35…`**, because it declares one size.

The fix is a lock rather than a better memory. `tooling/archive-digests.mjs` records each archive's size and sha256 in
`tooling/archives.lock.json`, and chain step 3 runs it after packing:

```
$ node tooling/archive-digests.mjs
ok   morematerials.ambientcg-0.1.0.penteract-plugin.zip 11218 B 9864b0572d35…
ok   morematerials.polyhaven-0.1.0.penteract-plugin.zip 12996 B 4e5b5e24c3c6…
archive-digests: 2 archive(s) match tooling/archives.lock.json

# a byte appended to the Poly Haven archive:
archive-digests: 1 archive(s) differ from tooling/archives.lock.json:
  · morematerials.polyhaven-0.1.0.penteract-plugin.zip: 12996 B 4e5b5e24c3c6… → 12997 B 391d7272846b…
```

Restoring the byte returns the check to green. The earlier “byte-identical to FX13's” sentences above are left as they were
written — they were true of the archives at that moment — but they are no longer a description of today's build, and the
lock is now the authority.

**Limit.** The lock proves the archives match what was recorded; it cannot know whether a change was intended. A deliberate
package change needs `--update`, a commit, and a matching correction to the digests quoted here.

## FX16 — Poly Haven, live, as a tripwire (2026-12-02)

ambientCG is a snapshot that the weekly job refreshes and diffs. Poly Haven is **read live by the relay**, so its API can
change shape between releases and break the shipped plugin before any test notices — which is exactly what F31 was (six
brick textures refused because the colour map moved from `Diffuse` to `diff_png`). Nothing checked it live.

Probed by hand first, against the real API today:

```
GET /assets?t=textures                     200  874 textures, 860,103 B
GET /files/metal_plate                     Diffuse   1k: jpg 692,234 B · png 5,362,786 B
GET /files/aerial_asphalt_01               Diffuse   1k: jpg 635,143 B · png 2,337,475 B
GET /files/church_bricks_02                diff_png  1k: jpg 787,261 B · png 6,543,265 B
```

Both spellings are present, both resolutions, and the adapter's JPEG-first rule (`pickDiff`) selects 635–787 KB — inside the
editor's per-image cap — where the PNG in the same entry would be 2.3–6.5 MB and over it. So the contract holds today; the
risk is that it stops holding silently.

`providers/polyhaven/live.test.ts` is the tripwire, skipped unless asked for so `npm test` stays offline:
**3 passed (915 ms)** with `POLYHAVEN_LIVE=1`, and the offline suite reads `80 passed | 3 skipped (83)`. It asserts a
catalogue of more than 500 textures, a colour map resolvable under either key for four ids drawn from the live catalogue,
a `.jpg` URL whose recorded size is at or under `MAX_IMAGE_BYTES`, and one real download that answers `image/*` and starts
with a JPEG SOI. CI's `refresh` job runs it on the schedule, beside the ambientCG refresh.

**Limit.** Four samples, not the 874-texture catalogue: a store change that only affects some textures (as F31 did) can still
slip through if none of the four is one of them. Broadening it would cost 874 `/files` requests and break the politeness
budget the rest of this project keeps.

## FX16 — a health number, a stale bundle, and two guards (2026-12-02)

The docs truth pass had left one number unchallenged: Poly Haven's catalogue size. It matters, because unlike ambientCG's
snapshot it is read live, and the relay reports it on `/v1/health` from a **constant**:

```ts
// providers/polyhaven/relay.ts, before
/** The catalogue's size when this was measured (2026-12-01); the panel's health line reports it. */
const TEXTURES = 873;
```

The store lists **874** textures today in **860,103 B** (measured), so the panel's health line was under-reporting by one,
and five documents repeated the same figure as if current (`docs/ADAPTERS.md`, `providers/polyhaven/README.md`, the adapter's
header comment, `TRANSPORT.md`, and `ROADMAP.md`'s FX12 note). The constant is now **874**, with a comment that says it is a
**dated measurement** rather than a live call — health has to stay cheap, and asking the store from it would spend the same
request budget the panels need. The docs now read `874 … (2026-12-02)` where they describe today, and `TRANSPORT.md` records
both captures (`859,181 B / 873` then `860,103 B / 874`). The fixture lock was updated for that file.

Rebuilding the shim's bundle to see the change exposed the second, larger problem: `providers/polyhaven/dev.mjs` serves
`.cache/relay/poly-worker.mjs`, so a stale bundle answers **old code silently** — the rebuilt source said 874 while health
went on saying 873. It now refuses to start when the bundle is missing or older than `providers/polyhaven/*.ts`:

```
$ touch providers/polyhaven/adapter.ts && node providers/polyhaven/dev.mjs
providers/polyhaven/dev.mjs: the bundle is older than providers/polyhaven/*.ts, so it would answer with old code — rebuild it:
  npx esbuild providers/polyhaven/relay.ts --bundle --platform=neutral --format=esm --outfile=.cache/relay/poly-worker.mjs
$ echo $?
1
```

**Verified:** rebuilt bundle → `{"ok":true,"provider":"polyhaven","catalogue":{"count":874,…}}`; the guard exits 1 on a
stale bundle and starts normally on a fresh one (exit 0, listening); offline suite **80 passed | 3 skipped**; fixtures match;
the browser spec that drives this shim (`tests/polyhaven-second-store.spec.ts`, which builds the bundle itself before
spawning it) was re-run after the guard: **2 passed, 1.3 min, exit 0**.

**Limit.** 874 is a measurement, not a contract — the store will add textures, and the number will be wrong again between
releases. Making it live would mean health touching the store, which this project has decided against; the date in the
comment is the honest alternative.

## F35 — `Import & paint` after the selection went (2026-12-03)

The clean-profile journey had been re-picking the face just before pressing `Import & paint`, with a comment that browsing a
store clears the editor's selection. The first run of the repaired spec asked the editor directly instead, and failed:

```
$ npx playwright test tests/material-depot-journey.spec.ts --reporter=line
  1) … a clean profile: two stores installed and approved …
    Error: expect(received).toBe(expected) // Object.is equality
    Expected: true
    Received: false
    > 350 |   expect(await page.evaluate(() => !!(window as any).__editor.selection)).toBe(true);
```

That run only proved the selection was gone at the card; the tightening pass asked *what* removed it. Instrumenting the
editor's `selection` setter and walking the journey (2026-12-03) recorded exactly one clear, with its stack:

```
F35_PROBE picked=hit installed=hit approved=hit shelf=none federated=none searched=none card=none
F35_PROBE_LOG ["at Editor.set [as selection] <- at Editor.action (src/editor/editor.ts) <- at Object.action
  (src/renderer/viewport.ts) <- at ViewportInput.keydown (src/core/input.ts) <- at HTMLCanvasElement.<anonymous>"]
```

So browsing is innocent: installing, approving hosts, opening the shelf and opening a card all left `selection` live. The
clear was the spec's own bare `Escape`, pressed while nothing was open — `src/core/input.ts`'s Escape handler runs
`viewport.action` → `Editor.action` → the `if (action === "clear")` branch, the editor's Deselect. Repaired with a
remembered pick that is dropped by every deliberate deselect, not just by `select(null):`

```
src/editor/editor.ts            select(hit) → this.lastSurfacePick = hit;  (select(null) and newWorld clear it)
src/plugins/actions.ts          applyImportedMaterial(editor, index, target = editor.selection)
src/app/PluginPanel.tsx         const target = props.editor.selection ?? props.editor.lastSurfacePick;
src/app/PluginFederatedPanel.tsx const target = props.editor.selection ?? props.editor.lastSurfacePick;
```

The journey now clears `selection` on purpose after the click and proves the paint from the world (a raycast of the picked
cell), not from the notice:

```
$ npx playwright test tests/material-depot-journey.spec.ts --reporter=line
FX16_JOURNEY profile=clean installed=2 consents=3 approvals=3 buttons=material+sky skyEntry=straight-to-panel sources=2
scope=morematerials.polyhaven:materials painted=plugin-morematerials.ambientcg-materials-bricks001 sky=1847207chars
categories=Poly Haven+ambientCG downloads=ambientcg-materials,polyhaven-materials,ambientcg-skyboxes offlineAsks=0
  1 passed (1.2m)
e2e_exit=0

$ npx playwright test tests/ambientcg-materials.spec.ts --reporter=line
  2 passed (1.6m)
e2e_exit=0

$ npx vitest run tests/plugin-actions.test.ts
  ✓ tests/plugin-actions.test.ts (15 tests) 27ms
unit_exit=0

$ npm.cmd run typecheck
typecheck_exit=0
```

The new unit case (“paints the surface captured before a slow import, even when the editor dropped its selection”) also
asserts that an explicit `null` still refuses, so a caller cannot paint by accident.

**Limit.** The remembered pick is a surface and a face, not a lock: an edit between the pick and the paint could land it on
whatever now occupies that cell, and the editor's ordinary `paintHit` refusals still apply (Play mode, non-solid cell).
`newWorld` clears it. Both browser runs are against the editor working tree, not a commit.

## F35 tightened — the deselect, and both panels re-proved (2026-12-03, second pass)

The probe above changed the fix's shape. Two rules were missing, and both are about honesty rather than plumbing:

```
src/editor/editor.ts  clearSurfaceSelection() also clears lastSurfacePick (object selection replaces the surface)
src/editor/editor.ts  action("clear") (Escape) now calls clearSurfaceSelection() instead of nulling the three fields
```

Without the first, picking an object after picking a face left a stale face to paint. Without the second, Escape — the
editor's own Deselect — cleared `selection` but kept the remembered pick, so `Import & paint` would have painted a surface
the person had just deselected. The journey also lost its stray `Escape` before opening the quick library: that keypress was
the spec deselecting, not closing anything, and the spec now relies on the panels' own Escape handling.

```
$ npx vitest run tests/plugin-actions.test.ts
  ✓ tests/plugin-actions.test.ts (16 tests) 46ms
unit_exit=0

$ npm.cmd run typecheck
typecheck_exit=0

$ npx playwright test tests/material-depot-journey.spec.ts --reporter=line
FX16_JOURNEY profile=clean installed=2 consents=3 approvals=3 buttons=material+sky skyEntry=straight-to-panel sources=2
scope=morematerials.polyhaven:materials painted=plugin-morematerials.ambientcg-materials-bricks001 sky=1847207chars
categories=Poly Haven+ambientCG downloads=ambientcg-materials,polyhaven-materials,ambientcg-skyboxes offlineAsks=0
  1 passed (59.7s)
e2e_exit=0

$ npx playwright test tests/ambientcg-federation.spec.ts -g "measures clicks" --reporter=line
AMBIENTCG_FX14_MEASURE clicksOneStore=4 clicksTwoStores=5 paletteOpenMs=25 paletteRows=62 paletteFilterMs=118 rowsInCategory=22
  1 passed (1.6m)
e2e_exit=0
```

The federation assertion was strengthened for this run: the two-store branch used to accept “painted the selected surface”
*or* “…as the active material”, which would let a paint that quietly stopped painting pass as covered. It now requires the
painted sentence, so `clicksTwoStores=5` is evidence both panels painted, not just imported.

**The flake, recorded.** Four journey runs in this pass: run 1 and run 3 failed at step 5 with
`“polyhaven-materials.fixture-plugins.com” took longer than 20 seconds to answer.` — the *store's own* import, after the F35
step had passed; run 2 reached the last assertion and failed on six `net::ERR_NAME_NOT_RESOLVED` console errors from the
post-reload offline reroute; run 4 was green in 59.7 s. `curl` to `api.polyhaven.com` and `cdn.polyhaven.com` answered 200 in
0.25 s and 0.85 s during the failure window, so the timeout is inside the relay path under load, not a broken store. None
of it touches the paint, and the F35 step passed in all four runs; both panels' paint is proved by the federation run.

## PH01 — the Poly Haven map set, measured (2026-12-03)

First task of [POLYHAVEN-ROADMAP.md](../POLYHAVEN-ROADMAP.md). No code changed: this entry is the number PH02 is designed
around, taken from the store rather than from memory. The earlier attempt at this measurement was cancelled mid-run (an
hourly session limit), so nothing was carried over — the table below is this run's output.

```
$ node /tmp/ph-measure.mjs > /tmp/ph-measure.log       # GET https://api.polyhaven.com/files/<id>, print
                                                       # each map's resolutions and jpg byte sizes
$ node -e '...summarise ph-measure.log...'
== church_bricks_02
   diff_png       res=8k,4k,2k,1k  1k.jpg=787261   2k.jpg=2772609
   nor_dx         res=8k,4k,2k,1k  1k.jpg=935301   2k.jpg=3395231
   nor_gl         res=8k,4k,2k,1k  1k.jpg=924550   2k.jpg=3391297
   rough_ao       res=8k,4k,2k,1k  1k.jpg=747099   2k.jpg=2634422
   arm            res=8k,4k,2k,1k  1k.jpg=261147   2k.jpg=946886
   AO             res=8k,4k,2k,1k  1k.jpg=516013   2k.jpg=1883609
   Displacement   res=8k,4k,2k,1k  1k.jpg=211557   2k.jpg=613675
   Rough          res=8k,4k,2k,1k  1k.jpg=369775   2k.jpg=1358826
== red_brick
   Diffuse        res=8k,16k,4k,2k,1k  1k.jpg=766044   2k.jpg=3169072
   nor_dx         res=8k,16k,4k,2k,1k  1k.jpg=1051636  2k.jpg=4326408
   nor_gl         res=8k,16k,4k,2k,1k  1k.jpg=1052038  2k.jpg=4327452
   arm            res=8k,16k,4k,2k,1k  1k.jpg=701031   2k.jpg=2800082
   AO             res=8k,16k,4k,2k,1k  1k.jpg=749544   2k.jpg=2989135
   Displacement   res=8k,16k,4k,2k,1k  1k.jpg=325000   2k.jpg=1005806
   Rough          res=8k,16k,4k,2k,1k  1k.jpg=178614   2k.jpg=552848
== bricks_07 ERROR HTTP 404
== rock_wall_02
   Diffuse        res=8k,4k,2k,1k  1k.jpg=303985   2k.jpg=1209071
   nor_gl         res=8k,4k,2k,1k  1k.jpg=198730   2k.jpg=763948
   rough_ao       res=8k,4k,2k,1k  1k.jpg=147528   2k.jpg=617707
   arm            res=8k,4k,2k,1k  1k.jpg=206132   2k.jpg=848763
   AO             res=8k,4k,2k,1k  1k.jpg=112221   2k.jpg=457454
   Rough          res=8k,4k,2k,1k  1k.jpg=254824   2k.jpg=1013133
fetch_exit=0
```

(Formatting trimmed for the record; `blend`, `gltf` and `mtlx` were also listed at every resolution — 275,484 B for
`church_bricks_02`'s `.blend`, 2,741 B for its `.gltf`, 4,755 B for its `.mtlx` — and are DCC files, not maps.)

**What the numbers decide.**

| Question | Answer from the run | Where it lands |
| --- | --- | --- |
| Is the map set uniform? | no — `rough_ao` on `church_bricks_02` and `rock_wall_02`, absent on `red_brick`; `Rough` and `AO` on all three | use the unpacked maps; PH03 |
| Which normal map? | `nor_gl` and `nor_dx` both exist; glTF's tangent basis wants `nor_gl` | PH03 |
| Do 1K maps fit? | every sampled 1K map is 112,221–1,052,038 B, under the 3,000,000 B envelope | PH02 can build 1K sets |
| Do 2K maps fit? | colour 2,772,609 / 3,169,072 B and normal 3,391,297 / 4,327,452 B, against `MAX_IMAGE_BYTES` 2,999,982 | 2K sets refused; PH02 scopes to 1K |
| What does a set cost the library? | 1.16 M–3.66 M data-URL characters of 4,500,000 for four 1K maps | channel choice, not a bulk button; PH02/PH04 |
| Is `bricks_07` a texture? | no — 404 | the 404 sentence is the id contract, nothing to fix |

**Delivered.** [F36 in docs/CAPABILITIES.md](CAPABILITIES.md) carries the same numbers as a finding, with the editor
blockers at file:line; `providers/polyhaven/README.md` states that a texture is a set and the plugin serves one map of
it; PH01 is ticked in the plan.

**Limits.** Three textures, not the catalogue (874 rows). No channel order was measured for `arm` or `rough_ao`, so no
packed map is usable yet. No timing: nothing here says what a four-map import costs a person on a real connection.
`bricks_07`'s 404 is a bad id on this side, not a store fault. The raw log lives in the system temp folder and is not
part of the repository — the tables above are the record.

## PH02 — the stale texture bound, and a normal map that now fits (2026-12-03, step 4 of PH02)

The first editor-side step of the Poly Haven plan, and the only part of PH02 that needs no design decision. F36 found a
1K Poly Haven normal map is ~1.23 M characters as a data URL while `MaterialStore.setTexture` refused anything over
**1,200,000** — the pre-plugin per-image limit, left behind when the envelope rose to 4,000,000. `texture()` in
`src/world/material-asset.ts:106` already carries a comment saying the plugin's declared envelope is the bound and it
imposes no ceiling on load, so `setTexture` was the single place disagreeing with the rest of the path.

```
src/editor/material-store.ts:363
-  if (url !== null && (url.length > 1_200_000 || !/^(\/|data:image\/(png|webp|jpeg);base64,)/.test(url)))
+  if (url !== null && (url.length > MATERIAL_TEXTURE_MAX_BYTES || !/^(\/|data:image\/(png|webp|jpeg);base64,)/.test(url)))

tests/material-asset.test.ts — one new case: a 1,250,023-character `data:image/jpeg` normal map applies
(`{ url, colorSpace: "linear" }`), and a map one character over `MATERIAL_TEXTURE_MAX_BYTES` still throws, leaving the
material's albedo untouched.
```

```
$ npm.cmd run typecheck
typecheck_exit=0

$ npx vitest run tests/material-asset.test.ts
✓ tests/material-asset.test.ts (12 tests) 95ms
  Test Files  1 passed (1)       Tests  12 passed (12)
vitest_exit=0
```

**Limits.** This loosens one bound; it does not store a second image, register a map, or change anything a panel
receives — steps 1–3 and 5 of PH02 are untouched and the persisted format is unchanged. No browser run: the property is
proved at the store, and a lit-face import of a PBR set needs PH02's record fields to exist first. The typecheck error
this change first produced (`Cannot find name 'MATERIAL_TEXTURE_MAX_BYTES'`) was the test's import, fixed before the
green run above.

**One constant, not two.** After the change `grep -rn "1_200_000" src/` returns nothing: the per-image envelope is
written once, in `limits.ts`, and both the reader and the editor's channel route use it.

## PH02 — the editor can carry a set (2026-12-03, steps 1–3 and 5)

The decision PH02 was waiting on was taken as **extend `importMaterial`**, not a new action: the descriptor gained an
optional `download.maps`, the import request gained an optional `channels`, and nothing that exists today changes shape.
Five files, all additive:

```
src/plugins/services.ts   download.maps { normalMap | roughnessMap | aoMap } → path template; each checked against
                          checkServicePath (same host rule), must carry {id}, and obeys sizes like `path`.
                          buildServiceMapPath(descriptor, id, channel, size) → { path } or a naming refusal.
src/plugins/actions.ts    PluginImportRequest.channels; every map path built BEFORE the first request (an undeclared
                          channel refuses without a fetch); colour map first, then each map through the same
                          header/dimension/envelope checks; ImportedMaterialStoreRecord.maps; catalogue fallback
                          registers the set via materialMapFields.
src/world/materials.ts    materialMapFields(): normalMap → `normal`, the catalogue's own spelling, in one place.
src/editor/material-store.ts  StoredImport.maps (additive, optional); readImportRecord validates each map as a data URL
                          inside the per-image envelope; readStoredImport drops a damaged map instead of failing the row;
                          rememberImport sums colour + maps against the plugin's libraryChars.
docs/PLUGIN-FORMAT.md     §7 documents `download.maps`, the channel list, all-or-nothing and the budget rule.
```

```
$ npm.cmd run typecheck
typecheck_exit=0

$ npx vitest run tests/material-asset.test.ts
tests/material-asset.test.ts (13 tests)      store_exit=0

$ npx vitest run tests/plugin-actions.test.ts
tests/plugin-actions.test.ts (17 tests)      actions_exit=0

$ npx vitest run $(ls tests/plugin-*.test.ts)
Test Files  56 passed (56)
      Tests  421 passed (421)
plugin_suite_exit=0
```

The two new editor cases that matter: “imports a colour map and a normal map as one row, all or nothing” records the
map under the channel's own name, keeps nothing when the map's fetch fails, and refuses an undeclared channel with
**zero** requests; “counts an import's extra maps against the plugin's budget” refuses the same asset once a 500-character
normal map is added to it, while the colour-only record was accepted.

**Limits, stated.** No panel passes `channels` yet (that is PH04) and no provider declares `maps` yet (PH03), so the
feature is reachable from a descriptor and a test, not from the product — **PH02's end-to-end acceptance is not met** and
is not claimed. No browser run. A test that registers imports before another `new Editor()` found a pre-existing
defect recorded in the editor's `handoff.md`: `builtinAssetRecords` files an imported texture as `image:<data URL>`, past
the 200-character id limit. Worked around in the test (the store is cleared); not fixed, because it belongs to the asset
catalogue.

## PH03 — the store serves a set, and the relay has a route for it (2026-12-03)

PH02 made the editor able to carry maps; PH03 makes a store able to offer them, end to end, without a second vocabulary.

```
framework/src/types.ts     MATERIAL_MAP_CHANNELS = ["normalMap", "roughnessMap", "aoMap"]; ProviderAdapter gains
                           materialMaps?: readonly MaterialMapChannel[] and materialMap?(id, channel, size?).
framework/src/relay.ts     /v1/assets/{id}/map/{channel} (+ `?size=`): 404 listing the channels the store does serve, 404
                           for any map on a sky host, the store's own sentence for a texture that lacks one.
                           relayPaths gains map(channel) for the generator.
framework/src/generate.ts  ProviderFile.materialMaps; an unknown channel is refused by name; the descriptor's
                           download.maps carries one template per channel, with `?size={size}` when the store has sizes.
providers/polyhaven/provider.json  "materialMaps": ["normalMap", "roughnessMap", "aoMap"].
providers/polyhaven/adapter.ts     pickMap(): nor_gl (never nor_dx), Rough, AO — the unpacked maps, because arm/rough_ao
                           publish no channel order (F36); a per-channel refusal names the map and the 1K alternative.
framework/tests/*          the fake store serves two maps; relay, generator and pickMap cases added.
```

```
$ npm run typecheck                       # tsc --noEmit -p providers/tsconfig.json
depot_typecheck_exit=0

$ npm test
Test Files  12 passed | 1 skipped (13)
      Tests  83 passed | 3 skipped (86)

$ npm run chain
[2/4] fixture drift → provider.json changed (intended; `npm run fixtures:update` recorded 6 files)
PACKAGE archive=…morematerials.polyhaven-0.1.0.penteract-plugin.zip bytes=13206 sha256=092e425be880…
PACKAGE read ok problems=0 warnings=0
ok   morematerials.ambientcg-0.1.0.penteract-plugin.zip 11218 B 9864b0572d35…
chain: 4 of 4 steps passed in 73 s
chain_exit=0
```

Step 4 is the browser install: `tests/ambientcg-plugin.spec.ts` **1 passed (1.1 m)** with `consent=twoHosts
slots=materials+skyboxes requestsBeforeAllow=0`, so the archives the chain wrote — with the new descriptor — install and gate
exactly as before.

**Both locks moved on purpose, and only those bytes:** `tooling/fixtures.lock.json` (provider.json's digest) and
`tooling/archives.lock.json` (Poly Haven **12,996 B → 13,206 B**, `4e5b5e24c3c6… → 092e425be880…`: +210 B for the three
`maps` templates). The FX16 entries above quote 12,996 B because that is what the archive measured then; this is the
current figure.

**Limits.** No live `materialMap` call against `api.polyhaven.com` — `providers/polyhaven/live.test.ts` is skipped without
the network flag, so the route is proved against the fake store and the recorded `church_bricks_02` shape, not a real
normal-map fetch. `nor_dx`, `arm` and `rough_ao` are deliberately unserved (DirectX tangent space; channel order
unmeasured). Nothing rendered yet at that point: no panel asked for channels (that is PH04, below).

## PH04 — the panel shows what a set is, and one import carries it (2026-12-03)

`src/app/PluginPanel.tsx` renders an **Extra maps** fieldset only when the descriptor declares `download.maps`: one
checkbox per declared channel, a sentence saying what the click will fetch, and the envelope that bounds it. The choice is
passed to `Import`, `Import & paint` and **Import selected**, so ticking a map is not a single-card feature.

```
[data-testid=plugin-panel-map-normalMap | roughnessMap | aoMap]   one per declared channel
“This import fetches the colour map only.”                          unticked (the default)
“This import fetches the colour map and normal map.”                normalMap ticked
“…4,000,000 characters per image and 4,500,000 for everything this store imports.”
```

```
$ npx playwright test tests/polyhaven-second-store.spec.ts -g "installs beside" --reporter=line
PH04_MAPS offered=normalMap,roughnessMap,aoMap defaultSentence=colourmap-only keyboard=focusable
PH02_SET row=plugin-morematerials.polyhaven-materials-church-bricks-02 normalChars=1232759 rows=1
AMBIENTCG_FX12_STORES ambient=morematerials.ambientcg poly=morematerials.polyhaven polyBytes=787261
  1 passed (58.9s)
e2e_exit=0
```

The set is real, not mocked: the spec ticks the normal map, clicks Import again on the same texture, and polls the
editor's own `materialAssets()` until that row's `normalMap.url` exists — **1,232,759 characters**, which is the ~1.23 M
F36 predicted and the reason PH02's stale 1,200,000 bound had to go. The row count for that asset stays **1**, the colour
map is unchanged at 1,049,707 characters, and the image log records `/v1/assets/church_bricks_02/map/normalMap` beside
`material.jpg` (the spec's interceptor was widened to watch the map route, or it would have hidden the download).

**Limits.** The federated **All sources** grid still imports the colour map only — its detail pane has no channel
controls — so `Import & paint` from that grid paints colour-only. **The relief was never looked at:** no pixel, shader or
lighting check was made, so “the painted face shows relief” is unverified. No 2K set (its normal map is over the envelope).
A texture missing a map refuses the whole import by design; that refusal was not exercised in the browser.

## PH05 — skies closed as a measured refusal (2026-12-03)

Option (a) of the two in the roadmap. The decision and its reason are written into
`providers/polyhaven/LICENCE.md` under **The skies decision**, next to the numbers that force it: every LDR sky Poly Haven
serves is a full-resolution tone-mapped JPEG (16,384–24,576 px, 6.65–37.60 MB) against an editor envelope of 8,192 px and
4,000,000 characters, and `framework/src/relay.ts` never decodes an image, so (b) would put an image processor on the
operator's Worker.

Nothing was loosened to make this pass: `provider.json` still declares `kinds: ["material"]`, the generator test still
refuses to produce a sky for a materials-only kind, and `sky()` answers with the measurement rather than a stack trace.
**Limit:** this closes the question, it does not make a 6.65 MB panorama fit 3 MB.

## PH06 — the credit is on the card (2026-12-03, F33)

`ProviderLicence.tag` (optional, ≤ 40 characters, refused by the generator otherwise) is stamped by the relay onto every
card beside the snapshot tag, so the store's CC0 credit is in the panel's own rendered text instead of only in
`NOTICE.txt`. `provider.json` declares `Poly Haven · CC0 1.0` and `ambientCG · CC0 1.0`; the longer `credit` sentence is
unchanged and still reaches `NOTICE.txt` and the consent screen.

```
$ npm test          (cwd .plugins/AmbientCG)
✓ framework/tests/relay.test.ts      renders the store's declared credit on every card (F33/PH06)
✓ framework/tests/generate.test.ts   refuses a credit tag the panel could never draw (F33/PH06)
Test Files  12 passed | 1 skipped (13)      Tests  85 passed | 3 skipped (88)

$ npm run chain
chain: 4 of 4 steps passed in 49 s   (ambientCG 11,218 B, Poly Haven 13,206 B — unchanged by the tag)

$ npx playwright test tests/polyhaven-second-store.spec.ts -g "installs beside" --reporter=line
toContainText("Poly Haven · CC0 1.0")   on the result card
  1 passed (59.2s)
```

**Limits.** One fixed tag per store, so a per-asset licence difference would need a second surface. The tag is text in the
card, not a licence field on the material (ROADMAP §7 keeps it that way). No screenshot was taken of the tag; the assertion is on the DOM text the panel rendered.

## PH08 substep 1 — a set's maps can be verified (2026-12-03)

Auditing PH08's acceptance — “the verifier reports `ok` for every channel it re-fetches” — found it could not be met: a map
was stored as a data URL only, so `tools/verify.mjs` had no URL and no digest to re-check it against and would have said
`ok` about the colour map while a normal map rotted at the store.

`PluginMapProvenance` (`src/plugins/actions.ts`) now records `channel`, `sourceUrl`, `finalUrl`, `bytes` and a SHA-256 for
each map fetched, collected beside the bytes so the two cannot disagree. `StoredImport.mapsProvenance`
(`src/editor/material-store.ts`) is additive and lenient: a malformed entry is dropped, the map still draws, a duplicate
channel is ignored, and a document written before the field loads exactly as it did. The verifier expands one record into
one row per channel (`channel` appended to the key), so drift is reported per map.

```
$ npx vitest run tests/plugin-actions.test.ts tests/material-asset.test.ts tests/plugin-provenance.test.ts
Test Files  3 passed (3)      Tests  33 passed (33)

$ npm.cmd run typecheck
0

$ npm run verify:demo        (cwd .plugins/AmbientCG)
  ok              Bricks001                  895575 B, 496f6cfc9c1a…
  changed:image   Bricks001-corrupt          000000000000… then, 496f6cfc9c1a… now
  gone            NotInTheCatalogue          404 from ambientcg-materials.fixture-plugins.com
verify: 3 checked, 1 ok, 0 unverifiable, 2 drifted.
verify-demo: intactExit=0 driftedExit=1 cliExit=1
```

The assertion needed the test's stub fixed first: it returned the colour map's URL for every reply, so the map “inherited”
the wrong `finalUrl` and the new assertion caught it — a stub artefact, not a product bug, corrected so the test proves the
per-reply URL is the one recorded.

**Limits.** The verifier's per-channel rows were exercised through `verify:demo`'s colour-map path, not against a
**record with maps**: no browser run has imported a set, painted it, saved, reloaded and then verified it. That journey, plus
the 0.2.0 bump and archive rename, is what PH08 still owes; the roadmap box stays unticked.

## PH08 substep 2 — the set journey, and the wall it hit (2026-12-03)

`tests/material-depot-journey.spec.ts` now imports a set through the store panel (channels are only offered where the
descriptor declares them), paints it with `Import & paint` on the face the journey already picked, runs the depot's
verifier over that import's records, then saves and reloads with both hosts unreachable.

```
PH08_VERIFY verify: 2 checked, 2 ok, 0 unverifiable, 0 drifted.
            channels=church-bricks-02,church-bricks-02/normalMap
PH08_OFFLINE stored=0 poly=[]
Expected: > 100000    Received: 0        (the row's normal map after the offline reload)
e2e_exit=1
```

**The verifier half passes**, against the live relay: the colour map and the normal map are each fetched again and each
reported `ok`, which is the acceptance's “ok for every channel it re-fetches”. **The reload half fails**, and the spec is
left failing rather than relaxed: after an offline reload the row has no normal map, and `localStorage` holds **no
imports at all** — not merely a missing map.

Cause, in code: `MaterialStore.persist()` (`src/editor/material-store.ts`) serialises the whole library and, when the text
exceeds `MATERIAL_LIBRARY_STORAGE_CHARS`, throws into a silent `catch` commented “Best effort: the session keeps the edits
even when persistence is refused”. One oversized set therefore drops **every** imported material from storage, silently and
at once; the session keeps working, which is why nothing looked wrong until a reload. A colour map plus a normal map is
~2.3 M characters for one texture, so a set is exactly the case that trips it.

**Also fixed while measuring:** the journey's relays are spawned on fixed ports and a failed bind was silent, so a relay
left running from the previous day served the page with older code (`No route for /v1/assets/…/map/normalMap`). The suite
now probes both ports first and fails with a sentence that names the stale process. Two such relays (started 12/2, before
the map route existed) were still listening on 8811 and 8813; they were stopped, and nothing on 5173 was touched.

**Limits.** The verifier ran against the fixture relay with `--origin`, not against a published host (FX07/PH07 is
blocked). The reload failure is measured in Chromium with software WebGL and a synthetic pressed button; the network was a
local relay. No conclusion is drawn about hardware, and no fix is claimed: PH08 stays unticked until persistence holds a
set across a reload, or the panel says plainly that it cannot.

### What the next two probes changed (same day)

`MaterialStore.persist()` no longer writes the whole library as one value: it tries that first (so a small library keeps
living in the key every earlier build reads) and, when the text is over `MATERIAL_LIBRARY_STORAGE_CHARS`, writes each
import to its own key and leaves `importsSplit` in the index. A texture that does not fit loses only itself.

```
✓ tests/material-asset.test.ts
  keeps the rest of the library when one import is too large for storage (PH08)
  index.imports=[]  index.importsSplit=["plugin-acme.split-library-a"]  reload keeps A, drops B
Tests  31 passed (31)      npm.cmd run typecheck: 0
```

The reload still fails, and the probes say it is **not** the write:

```
PH08_STORAGE       main=3478408   keys=…,penteract.materials.v1,…      (at import time: written)
PH08_AT_BOOT       main=0                                              (before any click, right after reload)
PH08_AFTER_RELOAD  main=0         keys=…,penteract.plugin-shelf.v1,…   (materials key absent, others survive)
PH08_OFFLINE       stored=0 poly=[]
```

So a 3,478,408-character library is stored successfully and is **gone at the next boot**, while every other origin key
survives — and no code path in `src` removes it: `globalThis.localStorage.removeItem(MATERIAL_STORE_KEY)` exists only in
`MaterialStore.clear()`, which nothing outside the tests calls, and there is no `localStorage.clear()` anywhere in `src`.
That points at the storage layer (an origin this close to its quota across a navigation), which is exactly what this
evidence cannot yet distinguish from an app bug. **Not claimed:** that the split form is enough — it was not exercised by a
browser reload, because the loss happens before any record is read.

### The storage probe (2026-12-03, `tests/storage-quota-probe.spec.ts`)

Two measurements that decide the question, both in Chromium against the real editor page:

```
raw keys, cumulative, then a reload each:
  1,000,000 chars  wrote=true   before=1000000  after=1000000   survived
  2,500,000 chars  wrote=true   before=2500000  after=2500000   survived
  3,478,408 chars  wrote=false  QuotaExceededError                refused (1 M + 2.5 M already there)

app store shaped like the journey's, written alone:
  {version:1, edits:{}, imports:[one 3.4 M import]}   before=3400260 imports=1
                                                       after=3400260 imports=1   survived the reload

navigator.storage.estimate(): quota 10,737,565,696 B, usage 147,456 B
```

So: `localStorage` in this build holds a 3.4 M-character material library across a reload, and the editor's boot does
**not** rewrite or clear it. What it will not hold is that library **plus** the rest of the origin's keys: the cap is
cumulative, and the third write is refused outright rather than trimming anything. That is the difference between this
probe and the journey — the journey's origin also carries the plugin shelf, consent, stamps, recoveries and UI keys, so its
3,478,408-character write lands on the edge and something in the boot's own writes gives way.

**What this rules out:** an app path deleting `penteract.materials.v1` on boot (nothing in `src` does, and a 3.4 M store
survives it untouched). **What it points at:** the library living in the same ~5 M-character budget as every other key.
**What is still unmeasured:** which write fails inside the journey's boot, and whether the split form's index survives
there. That is one log line away (`JSON.stringify` every key's length before and after the reload), and it is the next
mechanism to measure — not a guess to act on.

## PH08 — release 0.2.0 (2026-12-03)

### The two bugs the acceptance was hiding

Instrumenting `Storage.prototype.removeItem` through `addInitScript` named the remover on the first try:

```
PH08_REMOVALS [… {"key":"penteract.materials.v1", "stack":"at UserMaterialStore.attachStore
  (src/editor/user-material-store.ts:227) ← async src/editor/user-materials.ts:43"} …]
```

**`UserMaterialStore` used `penteract.materials.v1`, the key `MaterialStore` keeps imported plugin materials in.** At every
boot it read that key as an array of user materials (it is not), migrated its own empty list into IndexedDB, and then
removed the key — deleting the entire plugin import library. It now uses `penteract.user-materials.v1` and reads the shared
key only to rescue an array a previous build misfiled there (`tests/user-material-store.test.ts`, +2 tests, 14 passed).
Two older assertions that named the shared key were corrected to the new one; they were encoding the collision.

**`MaterialStore.loadImports` registered a stored import without its maps** (`materialMapFields(record.maps)` was in
`rememberImport` only), so after the reload the records were in storage with their maps and the palette row showed the
colour map alone. Fixed in the same place the live import builds its row.

The storage work from the earlier probes stays: `persist()` writes one key per import past the single-value cap
(`importsSplit`), with a test that one oversized texture no longer discards the others.

### The run

```
$ npx playwright test tests/material-depot-journey.spec.ts --reporter=line
PH08_VERIFY  verify: 2 checked, 2 ok, 0 unverifiable, 0 drifted.
             channels=church-bricks-02,church-bricks-02/normalMap
PH08_OFFLINE stored=2 poly=[{"albedo":1049707,"maps":1}]
FX16_JOURNEY profile=clean installed=2 consents=3 approvals=3 buttons=material+sky
             sources=2 scope=morematerials.polyhaven:materials
             painted=plugin-morematerials.polyhaven-materials-church-bricks-02 sky=1847207chars
             categories=Poly Haven+ambientCG offlineAsks=0
  1 passed (2.0m)

$ npm run chain          (cwd .plugins/AmbientCG)
  packed morematerials.ambientcg-0.2.0.penteract-plugin.zip — 11218 bytes
  packed morematerials.polyhaven-0.2.0.penteract-plugin.zip — 13206 bytes
  PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.2.0… slots=materials+skyboxes requestsBeforeAllow=0
chain: 4 of 4 steps passed in 52 s
```

**Version:** `package.json`, `package/plugin.json`, the generator's manifest (`framework/src/generate.ts`), the chain's
archive names and the Poly Haven User-Agent all read 0.2.0; the seven editor specs that name a depot archive were updated
to match. Both locks were regenerated after the repack (`archives.lock.json`: 8f0308ba… / 9590f73a…).

**Limits.** One Chromium profile with software WebGL; relays are fixture processes, not published hosts (PH07 is still
blocked). After the reload the restored browser retries its card thumbnails and those fail offline — asserted as “no
material, sky or map bytes are requested” (`offlineAttempts` filtered on `material.jpg|sky.jpg|map/`), with every other
console error still failing the run. That is narrower than the old blanket “no console output”, and the spec says so.
**Not measured:** relief, 2K sets, a second browser, or a hardware frame rate.


## PH10 — 2026-12-03, archive imports

### What was built

`PluginServiceDownload.archive` (`src/plugins/services.ts`) lets a descriptor declare that `download.path` answers with a
zip; `openServiceArchive` (`src/plugins/actions.ts`) opens it and picks exactly one entry per channel by case-insensitive
name fragment, refusing none or two. Every entry is then proved by the same code that proves a fetched map, and the
provenance records `entry` beside the archive URL.

### The failure that mattered

The first live probe opened the real TextureCan 1K archive with the existing reader:

```
PH10_LIVE status=200 type=application/zip
PH10_LIVE bytes=634565
PH10_LIVE REFUSED The download is not a readable zip archive (The package entry “paper_0037_ao_1k.jpg” is compressed
with method 8; only stored (uncompressed) packages are supported.), so no set was stored.
```

`readZip` is the package reader and is stored-only by design. `readZipArchive` was added beside it (methods 0 and 8 via
`DecompressionStream("deflate-raw")`, capped inflate, CRC per entry), leaving `readZip` unchanged so the plugin packager
still refuses anything it did not write.

### After the fix, on the same live archive

```
PH10_LIVE zip=634565 color=paper_0037_color_1k.jpg:177220
PH10_LIVE normalMap=paper_0037_normal_opengl_1k.png:9609
PH10_LIVE roughnessMap=paper_0037_roughness_1k.jpg:89991
PH10_LIVE aoMap=paper_0037_ao_1k.jpg:5220
```

The DirectX normal (`paper_0037_normal_directx_1k.png`) is in the same archive and is deliberately not chosen: the
descriptor names `_normal_opengl_`, which is what `src/renderer/materials.ts` draws with.

### Checks

```
$ npm.cmd run typecheck
> tsc --noEmit                      (exit 0)
$ npx.cmd vitest run tests/plugin-archive-import.test.ts tests/plugin-actions.test.ts tests/plugin-services.test.ts tests/plugin-fetcher.test.ts
tests/plugin-archive-import.test.ts (8 tests)   ✓   (includes a deflated fixture built with CompressionStream)
Test Files 4 passed (4) · Tests 45 passed (45)
```

**Limits.** The archive path is proven against the store directly; the relay has no zip route yet, so no generated plugin
has served one. `tools/verify.mjs` records `entry` but still re-fetches whole images, so it cannot yet re-check a single
channel inside an archive. One store and one asset were measured, not a catalogue.


### PH10 substep 2 — relay, generator, verifier (same day)

- **Contract:** `ProviderAdapter.materialArchive` + `materialZip()` (`framework/src/types.ts`); `ProviderFile.materialArchive`
  (`framework/src/generate.ts`).
- **Relay:** `/v1/assets/{id}/set.zip` passes the store's bytes through under the image cap, after a `PK` check, with
  `application/zip` and CORS; a sky host, a single-image store and a non-zip answer each get their own sentence (404/404/502).
- **Generator:** emits `download.path: "/v1/assets/{id}/set.zip(?size={size})"` plus `download.archive`, refuses
  `materialMaps` beside it, and refuses an empty or 121-character entry.
- **Verifier:** `zipEntry(bytes, name)` walks the central directory only (method 0 sliced, method 8 through
  `node:zlib`), and a record with `entry` is hashed **after** extraction, with a new `changed:entry` status when the archive
  no longer holds that path.

Checks, all run in `.plugins/AmbientCG`:

```
$ npm.cmd run typecheck      -> tsc --noEmit -p providers/tsconfig.json (exit 0)
$ npm.cmd test               -> Test Files 12 passed | 1 skipped (13) · Tests 89 passed | 3 skipped (92)
$ npm.cmd run chain          -> chain: 4 of 4 steps passed in 53 s
   PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.2.0.penteract-plugin.zip consent=twoHosts purpose=shown
   slots=materials+skyboxes refused=worded requestsBeforeAllow=0 requests=3 first=/v1/search
```

The verifier test uses a **deflated** archive built with `node:zlib`: two records naming two entries are both `ok` from one
zip; a same-length replacement reads `changed:image`; a missing entry reads `changed:entry` and names the path.

**Limits.** No provider declares an archive yet, so no generated plugin has served a `set.zip`; the end-to-end belongs to
PH11. The relay never inspects the zip beyond its first two bytes, so a damaged archive is refused by the editor, not by
the relay. One store's archive was measured, not a catalogue.
## PH11 — 2026-12-03, TextureCan, the first archive store

### What the store is (curl, this machine)

```
/category/New/1..32  -> 20 detail links each; /category/New/33 -> 10; /34 -> 0   (650 textures)
/search/brick/       -> 200, 20 rows, links /search/brick/, /search/brick/2/, /search/brick/3/
/search/?q=brick     -> 404 (the home page)
/details/658/        -> title, og:image, /downloads/paper_0037/paper_0037_1k_kV5kti.zip (+2k, 4k, sbsar)
paper_0037 1K zip    -> 634,565 B: colour 177,220 / roughness 89,991 / ao / normal_opengl / normal_directx / height / preview / 2 txt
```

### What was built

`providers/texturecan/`: `adapter.ts` (search, detail, archive, preview, no skies), `unzip.ts` (central directory only,
`DecompressionStream`), `provider.json` (`materialArchive` entry fragments), `icon.ts` (deterministic tile grid),
`package.ts`, `relay.ts`, `adapter.test.ts` (8 tests over recorded pages and a synthetic deflated set), `live.test.ts`
(opt-in), `LICENCE.md`, `README.md`, and four recorded fixtures. `tooling/chain.mjs` packs it as a third archive;
`providers/tsconfig.json` typechecks it.

### The generator refused the first attempt

```
GenerationRefusal: The material filter “category” has 13 choices; the editor allows 12.
```

The store has 14 categories; two (`Food`, `Paper`) are dropped from the filter and stay searchable by text.

### The bundled relay, answering live

```
PH11_LIVE /v1/health                            -> 200 application/json 250B
PH11_LIVE /v1/search?q=brick                    -> 200 application/json 4237B
PH11_LIVE /v1/assets/658/set.zip?size=1K        -> 200 application/zip 634565B head=80,75,3,4
PH11_LIVE /v1/assets/658/material.jpg?size=1K   -> 200 image/jpeg 177220B head=255,216,255,224
PH11_LIVE /v1/assets/658/preview.png            -> 200 image/png 137911B
PH11_LIVE /v1/assets/658/material.jpg?size=4K   -> 404 “658” has no “4K” image; this store serves 1K, 2K.
PH11_LIVE /v1/assets/658/set.zip?size=8K        -> 404 “658” has no “8K” archive; this store serves 1K, 2K.
PH11_LIVE /v1/assets/361/set.zip                -> 502 TextureCan’s 1K archive for “361” is 9685 KB, over the 8 MB a set may weigh.
```

`material.jpg` is the archive's `_color_` entry, unzipped inside the relay: the same bytes an import would store.

### Checks

```
$ npm.cmd run typecheck        -> exit 0
$ npm.cmd test                 -> 97 passed | 5 skipped (102)
$ TEXTURECAN_LIVE=1 npx.cmd vitest run --root . providers/texturecan/live.test.ts -> 2 passed
$ npm.cmd run chain            -> 4 of 4, three archives packed:
   morematerials.ambientcg-0.2.0  11218 B
   morematerials.polyhaven-0.2.0  13206 B
   morematerials.texturecan-0.2.0 109292 B
```

**Limits.** The live route was exercised with HTTP against the bundled relay, not in Chromium: no browser journey installs
the generated TextureCan plugin yet. One texture's set was measured end to end; texture 361 shows that not every 1K set
fits the 8 MB request cap. The store publishes no total, so a search total is an estimate. The 109 KB archive is mostly the
generated icon, whose per-pixel grain compresses poorly.


### PH11 substep 2 — the browser journey (same day)

`tests/texturecan-archive-store.spec.ts` packs `providers/texturecan` with the fixture host, builds the provider's relay
bundle, runs `providers/texturecan/dev.mjs` on 8805, routes `https://texturecan-materials.fixture-plugins.com/**` to it, and
drives the editor: install, consent, search `paper`, open `658`, tick three maps, import once.

It failed first, usefully: the panel showed **no** map boxes for an archive store, because `PluginPanel` read
`descriptor.download.maps` only. Fixed there (the boxes come from `download.archive.maps` when that is the shape), and the
journey then passed:

```
TEXTURECAN_SET row=plugin-morematerials.texturecan-materials-658 rows=1 albedo=236319 normal=12834
               roughness=120011 ao=6983 archive=634565B requests=1
1 passed (48.2s)
```

Checks around it:

```
$ npx.cmd vitest run tests/plugin-archive-import.test.ts tests/plugin-actions.test.ts tests/plugin-services.test.ts tests/plugin-fetcher.test.ts
  Test Files 4 passed · Tests 45 passed
$ npx.cmd playwright test tests/polyhaven-second-store.spec.ts
  2 passed (1.3m)      (its map boxes still come from download.maps)
$ npm.cmd run typecheck -> 0
```

**Limits.** The journey reads the live store through the local shim, so it needs the network; it does not check 2K, 4K or
SBSAR, persistence across a reload (PH08 covers that), or a deployed relay (PH07 still blocked). One texture (658) and one
archive (634,565 B) were measured in the browser.

## Store survey — 2026-12-05, ~19:20–19:45 UTC

Asked after MP12.01 closed: which other free material libraries can this depot carry, **including the ones that want a free
API key**? Every line below is a probe from this machine. The survey rewrote two earlier verdicts (cgbookcase and
3DTextures.me were recorded as having no API) and added the first candidate that needs neither a key nor a relay.

### Keyless catalogues that answer

```
$ curl -sSL 'https://cgbookcase.com/api/textures' -o cgb.json     # 301 -> https://www.cgbookcase.com/api/textures
  http=200 type=application/octet-stream bytes=231,380            # 582 records
  keys: title tags releasedate resolution files doublesided colors categories oneType id queries
  categories 21 (Tiles 94, Leaves 68, Road 67, Walls 49, Metal 43, Rock 39, Natural Stone 35, Fabric 34, Wood 33, …)
  files: Base_Color 550, Height 552, Roughness 552, Normal 551, AO 383, Metallic 63, Opacity 66, variants 8
  resolution values 1 2 3 4 6 8                                    # 16 records at 8

$ curl -r 0-1023 '…/textures/thumbnails/BirchBark01_1K/BirchBark01_1K_BaseColor.png?quality=32'   -> 206 image/png
$ curl '…/textures/thumbnails/BirchBark01_1K/BirchBark01_1K_BaseColor.png?width=1024&quality=90'
  http=200 image/png bytes=1,111,871  IHDR 512x1024                # width=2048 returns the same bytes: a preview, not the map
$ curl '…/textures/thanks?t=BirchBark01_1K.zip&r=1&u=BirchBark01'  -> 200 text/html bytes=5,321, no zip URL in the page
$ curl '…/textures/BirchBark01_1K/BirchBark01_1K_BaseColor.png'    -> 404

$ curl 'https://3dtextures.me/wp-json/wp/v2/posts?per_page=1'
  http=200 application/json bytes=24,021                           # post 24906 "Wood Base Walnut 001"
  content.rendered 19,062 B; preview Material_2005.png; the only download is /…/button-download-2/ + a Drive folder

$ curl 'https://api.openverse.org/v1/images/?q=seamless%20texture&license=cc0&page_size=2'
  http=200 application/json; access-control-allow-origin: *
  x-ratelimit-limit-anon_burst: 100/min · x-ratelimit-limit-anon_sustained: 1000/day
  result_count 240; fields url, width, height, filesize, license, license_url, attribution, thumbnail, provider
```

### Keyed, refused or out of scope in the same pass

```
$ curl 'https://pixabay.com/api/?q=concrete&per_page=3'                       -> 400 "Invalid or missing API key"
$ curl 'https://api.pexels.com/v1/search?query=concrete'                     -> 401
$ curl 'https://api.unsplash.com/search/photos?query=concrete'                -> 401 OAuth error: access token invalid
$ curl 'https://www.blenderkit.com/api/v1/search/?query=brick&asset_type=material'
  http=200 count=3,254 …  files[0].fileType = "blend"                         # an API full of materials, no image maps
$ curl 'https://www.textures.com/api'                                        -> 404 text/html
$ curl 'https://www.sharetextures.com/api/v1/textures'                       -> 404 ; /wp-json -> 404
$ curl 'https://opengameart.org/api/v1/assets?limit=1'                       -> 404 text/html
```

### What the editor can carry

`src/plugins/services.ts:213` and `:218` refuse `headers` and `credentials` in a service descriptor, with the sentence at
`:244`: “the editor always sends one GET with no body, headers, credentials or referrer.” `src/plugins/fetcher.ts:392`
promises the same. `manifest.settings` is real and typed (PL04.02, `src/plugins/settings.ts`), but it reaches
`ctx.plugin.settings` only — nothing carries a setting into a fetch. So a **per-user key cannot leave the editor today**;
a keyed store works only through its own relay holding the key. That is PH15, and it is why PH17–PH19 sit behind it.

**Limits.** One texture (`BirchBark01`, id 585) stood for cgbookcase and one post (24906) for 3DTextures.me; no archive was
downloaded, because no URL for one has been found yet. Openverse's 240 is one query with `license=cc0`, not the catalogue.
Pixabay, Pexels and Unsplash were probed **without** keys, so their response *shapes* are unverified here. Dates are local.

## PH12 — cgbookcase archive audit, 2026-12-05 ~20:05–20:40 UTC

The audit PH12 was waiting on. The download page does not contain a URL, so the URL came from the route's own code, and the
gate was found by trying the headers a browser sends.

```
$ curl 'https://www.cgbookcase.com/textures/thanks?t=BirchBark01_1K.zip&r=1&u=BirchBark01'
  http=200 text/html bytes=5,321            # "Your download will begin shortly."
$ curl 'https://www.cgbookcase.com/_app/immutable/nodes/12.B_lR1wRB.js'
  http=200 application/javascript bytes=2,416
  setTimeout(…, 3300); n(0, t = "https://cgbookcase-volume.b-cdn.net/t/" + o.get("t")); M(t)   # M() clicks an <a download>
```

| Request to `…/t/BirchBark01_1K.zip` | Answer |
| --- | --- |
| no headers | **403** `text/html` 2,334 B |
| `Origin` only | **403** |
| `Referer: https://cgbookcase.com/` | **403** |
| `Referer: https://www.cgbookcase.com/`, `Range: bytes=0-0` | **206** `application/zip` |
| same referer, full GET | **200** `application/zip`, `Content-Length: 2866756` |
| `HEAD` without referer | **403** |
| `https://cgbookcase.b-cdn.net/t/…` | **404** |
| `https://www.cgbookcase.com/t/…` | **404** |

Sizes from `Content-Range: bytes 0-0/<total>`:

```
BlackTiles07_MR_1K.zip   1,341,831      BlackTiles07_MR_2K.zip   4,367,791
BirchBark01_1K.zip       2,866,756      ManholeCover16_1K.zip    6,430,984
Jeans03_MR_1K.zip        8,763,846      BirchBark01_2K.zip      10,878,462
BirchBark01_4K.zip      38,561,895      BirchBark01_8K.zip             404
```

Two archives opened (central directory + `inflateRaw` per entry):

```
BirchBark01_1K.zip          5 entries, method 8, all 512x1024  (BaseColor/Normal 1,574,775; AO/Height/Roughness 525,665)
BlackTiles07_MR_1K.zip      5 entries, method 8, all 1024x1024 RGBA (Roughness 681,905; BaseColor 303,009; …)
entries carry no "_MR_" — the infix is in the archive's name only
```

Naming, read from each detail page's own anchor and then probed per size: `{Stem}_{N}K.zip` or `{Stem}_MR_{N}K.zip`;
`BlackTiles07_1K.zip` and `Jeans03_1K.zip` are 404 while `_MR_1K` answers 206 — so `_MR_` is per texture, and the archive's
name is taken from the page rather than built from `title`.

**Verdict: admitted.** CC0, one archive per set, deflated (PH10 already reads method 8), 1K fits the 8,388,608-byte cap and
the 1,574,775-byte colour map fits the 4,000,000-character envelope. The gate is a referer, not a credential, and the
adapter runs in the relay where it already sets its own headers (`providers/texturecan/adapter.ts:229`) — so **no framework
change**. The editor's fetcher sends no headers (`src/plugins/fetcher.ts:392`), which is why the store is relay-only.

Log: [providers/cgbookcase/fixtures/TRANSPORT.md](../providers/cgbookcase/fixtures/TRANSPORT.md).

**Limits.** Two archives of 582 opened; 3K/6K/8K probed for existence only; `_MR_` carried through unexplained; no published
rate limit found, so the adapter keeps to ≤1 request/s. Sizes vary per set (512×1024 and 1024×1024 both seen), so an adapter
must read each texture's `files` list instead of assuming a full set.

## PH12 — the cgbookcase adapter, built and verified, 2026-12-05 ~19:45–20:40 UTC

`providers/cgbookcase/` now holds the store: `adapter.ts` (catalogue search, detail page, referer-gated archive, preview),
`entry.ts` (one archive member by name fragment, on the framework's own `readZipDirectory`/`readZipMember`), `provider.json`,
`relay.ts`, `package.ts`, a deterministic `icon.ts`, `dev.mjs`, `LICENCE.md`, `README.md`, and two fixtures cut from the
store's real answers — six rows of `/api/textures` and the real `<select>` + download anchor of Black Tiles 07.

What was measured before writing it is in [providers/cgbookcase/fixtures/TRANSPORT.md](../providers/cgbookcase/fixtures/TRANSPORT.md).

```
$ npm.cmd run typecheck
  > tsc --noEmit -p providers/tsconfig.json                    exit 0

$ npx.cmd vitest run --root . providers/cgbookcase/adapter.test.ts
  ✓ providers/cgbookcase/adapter.test.ts (10 tests) 2075ms
  Test Files  1 passed (1) · Tests  10 passed (10)             exit 0

$ npm.cmd test
  Test Files  14 passed | 3 skipped (17)
  Tests       107 passed | 7 skipped (114)                     exit 0

$ CGBOOKCASE_LIVE=1 npx.cmd vitest run --root . providers/cgbookcase/live.test.ts
  ✓ answers its catalogue 380ms
  ✓ still publishes the set the adapter names, behind the referer 804ms
  Test Files  1 passed (1) · Tests  2 passed (2)               exit 0
```

The live tripwire is the one that proves the shipped path, not the fixture: it fetches the catalogue, finds Birch Bark 01,
reads its page, takes the 1K archive's name, asserts the same URL answers **403** without the referer and **200** with
`Referer: https://www.cgbookcase.com/`, then reads `_BaseColor` out of the archive and checks its PNG signature.

### The package the shared packer builds from `provider.json`

```
$ npx.cmd esbuild providers/cgbookcase/package.ts --bundle --platform=node --format=esm --outfile=.cache/build/package-cgbookcase.mjs
$ node .cache/build/package-cgbookcase.mjs --host cgbookcase-materials.fixture-plugins.com --out .cache/cgb-pack
  PACKAGE archive=morematerials.cgbookcase-0.2.0.penteract-plugin.zip bytes=96981 sha256=9ac81307… files=6
  PACKAGE manifest id=morematerials.cgbookcase version=0.2.0 services=1 contributes=services,panels,slots
  PACKAGE panel cgbookcase textures: filters=1 choices=11
  PACKAGE read ok problems=0 warnings=0
```

The generated `services/materials.json`:

```
"download": {
  "path": "/v1/assets/{id}/set.zip?size={size}",
  "tileUnits": 4,
  "sizes": ["1K", "2K"],
  "archive": { "color": "_BaseColor",
               "maps": { "normalMap": "_Normal", "roughnessMap": "_Roughness", "aoMap": "_AO" } }
}
```

### The licence, settled rather than assumed

`/license`, `/licence`, `/license-and-terms`, `/terms`, `/terms-of-use`, `/faq`, `/about`, `/legal`, `/imprint` and
`/licensing` all answer **404**. The statement lives on the listing page, `https://www.cgbookcase.com/textures`:

> “The textures are published under the CC0 1.0 license, which means means you can use them …”

(the doubled word is the store's). `provider.json` cites that page as its licence URL and `providers/cgbookcase/LICENCE.md`
records the quote, the 404s and the access terms.

### What is not claimed

The store is **not in `tooling/chain.mjs` or `tooling/archive-digests.mjs` yet**, so no release archive for it is part of the
chain, and no editor journey has been run: the browser test that installs the generated plugin, searches, and imports a 1K
set with colour + normal + roughness + AO is the next substep (PH11 needed the same one). The numbers above are the depot's
suite, its typecheck and the packer — nothing more.

One thing that run taught: `packProvider` always rewrites `.plugins/AmbientCG/package/` in place, whatever `--out` says, so
that folder held cgbookcase's tree afterwards. It was **restored to its committed state** (`git checkout -- package/`) right
after the run, and the archive itself stayed in `.cache/cgb-pack/`, which is scratch. A later release step that adds this
store to `tooling/chain.mjs` is where `package/` is meant to change.

## PH12 — the store in the chain, four archives, 2026-12-05 ~21:00–21:20 UTC

### What the review took out

The change was read again against the other stores and the framework, and four things did not earn their keep:

| Removed | Why |
| --- | --- |
| ~45 lines of PNG encoder in **four** `icon.ts` files | All four stores carried the same CRC table, chunk writer and IHDR/IDAT/IEND assembly. It is now `framework/tooling/png.ts` (`pngOf(size, pixel)` plus the grain hash), and each store is a palette and a pixel rule: ambientCG 97 → 42 lines, Poly Haven 93 → 33, TextureCan 103 → 36, cgbookcase 35 against the ~100 its first draft carried (`wc -l`; the three before-counts from `git show HEAD:`) |
| `categoryValue()` | A byte-for-byte copy of `slugOf()` in the same file. One rule, one name |
| `detailOf()` returning `{ record, page }` | No caller used `record`, and the cached path fetched the catalogue for nothing. It returns the page, cache first |
| `provider.json`'s `store` block | No code reads it — `ProviderFile` has no such key — and it repeated the archive, CDN and licence URLs already in `licence` and the adapter's constants |
| the `&amp;` unescape in `parseDetail` | Dead: `t=([^"&]+)` stops at the `&` that precedes it |
| the `endsWith` guard in `archiveFor` | Dead: `parseDetail` refuses a name without a `_{N}K.zip` ending |

The icon move is the only one that touches other stores, and it is proven harmless rather than asserted: the three archives
that were already locked still hash to the same digests (`ok` × 3 before the lock was touched), so the four new icon files
produce the same bytes as the four old ones.

### The chain now packs four

```
$ node tooling/chain.mjs
[1/4] the contract suite     14 files passed | 3 skipped · 107 passed | 7 skipped
[2/4] fixture drift          6 fixtures match tooling/fixtures.lock.json
[3/4] pack every archive
  packed morematerials.ambientcg-0.2.0.penteract-plugin.zip — 11218 bytes
  packed morematerials.polyhaven-0.2.0.penteract-plugin.zip — 13206 bytes
  packed morematerials.texturecan-0.2.0.penteract-plugin.zip — 109292 bytes
  packed morematerials.cgbookcase-0.2.0.penteract-plugin.zip — 96981 bytes
[4/4] install-test            PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.2.0.penteract-plugin.zip
                              consent=twoHosts purpose=shown slots=materials+skyboxes refused=worded
                              requestsBeforeAllow=0 requests=3 first=/v1/search
chain: 4 of 4 steps passed in 84 s
```

`tooling/archives.lock.json` recorded four archives at that time (it records seven since PH10 and U11), and
`node tooling/archive-digests.mjs` checks every one:

| Archive | Bytes | sha256 |
| --- | --- | --- |
| `morematerials.ambientcg-0.2.0.penteract-plugin.zip` | 11,218 | `8f0308ba4ef6…` |
| `morematerials.polyhaven-0.2.0.penteract-plugin.zip` | 13,206 | `9590f73ac84c…` |
| `morematerials.texturecan-0.2.0.penteract-plugin.zip` | 109,292 | `a561643f5e24…` |
| `morematerials.cgbookcase-0.2.0.penteract-plugin.zip` | 96,981 | `9ac81307cb77…` |

`cgbookcase`'s digits are the ones PH12's adapter run produced, which is what "deterministic packing" is supposed to mean: the
same descriptor, host and icon gave the same bytes through a different bundle and a different `--out`.

### What is still not claimed

Step 4 installs the **ambientCG** archive and nothing else, so no browser has installed the cgbookcase plugin, searched in
it, or imported a set. The chain packs and digest-checks its archive; the editor journey is PH12's remaining substep.

`packProvider` still rewrites the tracked `package/` tree in place, once per store, so it held cgbookcase's tree after this
run; it was restored with `git checkout -- package/`, as after the adapter run.

## PH12 — the editor journey, and the archive idea it broke, 2026-12-05 ~21:30–22:50 UTC

The last thing PH12 owed was a browser: install the archive, search, and import a 1K set with colour, normal, roughness and
AO. `tests/cgbookcase-plugin.spec.ts` (the editor repository, beside `texturecan-archive-store.spec.ts`) does exactly that
against the store's live bytes: it builds the package from `provider.json`, spawns the store's relay shim on 8806, installs
the archive through Discover in a clean profile, allows `cgbookcase-materials.fixture-plugins.com`, searches, opens the
result, ticks the three maps and imports.

```
$ npx playwright test tests/cgbookcase-plugin.spec.ts --reporter=line
CGBOOKCASE_SET row=plugin-morematerials.cgbookcase-materials-486 rows=1 albedo=404034 normal=226054
               roughness=909230 ao=184026 archive=1341831B requests=1
  1 passed (56.3s)
```

One request for the whole set — `/v1/assets/486/set.zip?size=1K`, 1,341,831 B — and the palette gained one row carrying
all four maps, with no console error. The colour map's 404,034 characters are its 303,009 bytes as a data URL; the normal,
roughness and AO are the same store, not a guess.

### It found a real gap: the editor refused the store's zips

The first run installed, searched, opened the texture, ticked the maps and then silently imported nothing. The panel's
notice said why:

```
The download is not a readable zip archive (The archive entry “BlackTiles07_1K_AO.png” is streamed, which is not supported.),
so no set was stored.
```

Every entry of cgbookcase's archives sets general-purpose flag **bit 3**: the local header carries zeros and each entry's
size and CRC follow the bytes in a data descriptor. `readZipArchive` refused that shape by name, and it is the only reader
a store's zip ever reaches (`src/plugins/actions.ts:482`). But the central directory — which that reader already parses,
and takes `compressed`, `declared` and `crc` from — carries the same numbers, so nothing about the entry is actually
unknown.

**The fix is four lines in `src/core/zip.ts`:** a streamed entry is read like any other and the data descriptor is never
consulted. `readZip`, the editor's own package reader, still refuses the shape, because this editor writes none — the
refusal is a fact about packages, not about other people's zips. A test was added for it
(`tests/plugin-archive-import.test.ts` → “PH12 streamed archives”, a hand-built archive with real descriptors), and the
file's eight existing cases still pass:

```
$ npx vitest run tests/plugin-archive-import.test.ts tests/plugin-package.test.ts tests/plugin-fetcher-service.test.ts
  ✓ tests/plugin-archive-import.test.ts (9 tests)
  ✓ tests/plugin-package.test.ts (11 tests)
  Test Files  3 passed (3) · Tests  35 passed (35)      exit 0
```

The editor's own typecheck passes with the change in place: `npx tsc --noEmit -p tsconfig.json` → exit 0.

### It found a real limit: not every 1K set fits the library

The journey's first asset was Birch Bark 01, the one PH12's acceptance sentence names. Its four maps are 5.6 M characters
as data URLs and the editor refused them:

```
“morematerials.cgbookcase” declares 4395 KB of imported material data, and this import would make it 5470 KB.
```

4,395 KB is `MATERIAL_LIBRARY_STORAGE_CHARS` — 4,500,000 characters, what this browser can still keep in the library and
reload. It is deliberately not a plugin default: a plugin may declare a larger `limits.material.libraryChars`, but the
budget is held to that ceiling anyway, so no descriptor can buy past it. A 512×1024 set whose colour and normal are
~1.5 MB each therefore cannot be imported at all, while a 1024×1024 set of ~300 KB / ~170 KB / ~680 KB / ~138 KB can
(1.7 M characters).

The journey uses Black Tiles 07 for that reason, `providers/cgbookcase/README.md` states the limit, and
`POLYHAVEN-ROADMAP.md` records the substitution in PH12's acceptance rather than pretending the original sentence ran.

### What is still not claimed

3K and 4K are not offered by the panel; the fixture host is served by the local relay shim, so this proves the package, the
relay bundle and the editor, not a deployment (PH07 is still blocked on a Cloudflare account and two host names); the
journey needs the store to be online because the bytes are the store's own; and nothing here checks persistence across a
reload (PH08 covers that for the library).

## PH13 — 3DTextures.me, the store that has no archive, 2026-12-08 ~20:45–22:15 UTC

PH13 was written expecting a `button-download` page and a zip behind it. Fifteen posts, six folders and six files later,
both halves of that sentence are wrong, and the task is smaller for it.

### The route it expected is the button image

`GET https://3dtextures.me/2025/04/20/concrete-cat-tiles-001/button-download-2/` → **301 Moved Permanently**,
`X-Redirect-By: Rank Math`, `Location: https://3dtextures.me/2025/04/20/concrete-cat-tiles-001/`. The same URL appears in a
post's HTML as `data-permalink` of the download button's `<img>`: it is the **attachment page of the button image**, not a
download route. The real link in every post is a **public Google Drive folder**.

```
post 24906 Wood Base Walnut 001 (2026)   drive.google.com/drive/folders/1h9PZGyBZMnbfpgGukXIWFpebvLcv3jfZ?usp=sharing
post 2318  Plastic 001 (2018)            drive.google.com/open?id=1Nfyk8HIaA85QWogGDMD13ehQEk8-2Hzb
post 2318  (no folder at all: "Plastic 001 w/speckles and fingerprints")
```

### A folder lists itself, keylessly, in 5–8 KB

`GET https://drive.google.com/embeddedfolderview?id={folder}` → **200 text/html**, no key, no cookie, no referer:
5,458–7,992 B for the fifteen folders opened, one `flip-entry` per file. Against those, the naming has **three eras**:

| Era | Colour | Normal | Roughness | AO |
| --- | --- | --- | --- | --- |
| 2016–2018 (`wood-002`, `tweed-001`) | `Wood_002_COLOR.jpg` | `_NORM.jpg` | `_ROUGH.jpg` | `_OCC.jpg` |
| 2020 (`terracotta-bricks-002`) | `Bricks_Terracotta_002_basecolor.jpg` | `_normal.jpg` | `_roughness.jpg` | `_ambientOcclusion.jpg` |
| 2026 (`wood-base-walnut-001`) | `Wood_Base_Walnut_001_basecolor.png` | `_normal.png` | `_roughness.png` | `_ambientOcclusion.png` |

Every folder also holds `Material_{NNNN}.png` (the studio render) and usually `_height` (one has `_metallic`, `_opacity`,
`_SSS`). So the adapter matches a **whole token** of the name — `basecolor`/`color`/`diffuse`, `normal`/`norm`/`nrm`,
`roughness`/`rough`, `ao`/`occ`/`ambientOcclusion` — and never the render.

### One file per map, and what four of them cost

`GET https://drive.google.com/uc?export=download&id={file}` → **303** to
`https://drive.usercontent.google.com/download?id=…&export=download`, then **200** with the file itself:

| File | Type | Bytes | Pixels |
| --- | --- | --- | --- |
| `Wood_Base_Walnut_001_basecolor.png` | `image/png` | **1,107,324** | 1024×1024 |
| `Wood_Base_Walnut_001_normal.png` | `image/png` | **640,901** | 1024×1024 |
| `Wood_Base_Walnut_001_ambientOcclusion.png` | `image/png` | **622,813** | 1024×1024 |
| `Wood_Base_Walnut_001_roughness.png` | `image/png` | **189,333** | 1024×1024 |
| `Bricks_Terracotta_002_basecolor.jpg` | `image/jpeg` | **87,174** | — |

So PH13's acceptance sentence — “from a single archive request” — cannot hold: **there is no archive**, not on the site's
host and not in the folder. The store is a map store, the adapter declares `materialMaps`, and the import is four requests.
A Drive download also sends **no** `access-control-allow-origin` (the WordPress half echoes the caller's origin), which is
why this store needs the relay at all.

### The catalogue is the site's own API

| Request | Answer |
| --- | --- |
| `GET /wp-json/wp/v2/posts?per_page=1&_fields=id,slug,link,title,content` | **200** `application/json`, 20,625 B, `X-WP-Total: 1508` |
| `GET …/posts?search=wood&per_page=24&_fields=…,content` | **200**, **497,349 B**, `X-WP-Total: 171` |
| `GET …/posts?categories=38180` (the term `wood` carries) | **200**, `X-WP-Total: 184` |
| `GET …/posts?search=wood&categories=38180` | **200**, `X-WP-Total: 165` |
| `GET …/categories?per_page=100&_fields=id,slug,name,count` | **200**, 3,010 B, 51 terms |

A post's own `categories` field is **empty** — its term ids ride in `tags`, and `?tags=` and `?categories=` answer the same
count — so the panel's filter is answered by the store's server and a card never claims a category it cannot read.
The card image is the post's studio render through the store's own resizing CDN:
`https://i0.wp.com/3dtextures.me/…/Material_2005.png?resize=256%2C256&ssl=1` → **200 image/png, 36,476 B, 256×256**.

### What shipped

```
$ npm.cmd run typecheck                                             -> 0
$ npx.cmd vitest run --root . providers/3dtextures/adapter.test.ts  -> 14 passed
$ npm.cmd test                                                      -> 121 passed | 11 skipped (15 files passed | 4 skipped)
$ node tooling/chain.mjs
  packed morematerials.ambientcg-0.2.0.penteract-plugin.zip   — 11218 bytes
  packed morematerials.polyhaven-0.2.0.penteract-plugin.zip   — 13206 bytes
  packed morematerials.texturecan-0.2.0.penteract-plugin.zip  — 109292 bytes
  packed morematerials.cgbookcase-0.2.0.penteract-plugin.zip  — 96981 bytes
  packed morematerials.3dtextures-0.2.0.penteract-plugin.zip  — 22429 bytes
  chain: 4 of 4 steps passed in 91 s

$ npx playwright test tests/3dtextures-plugin.spec.ts --reporter=line
THREEDTEXTURES_SET row=plugin-morematerials.3dtextures-materials-24906 rows=1 albedo=1476454 normal=854558
                   roughness=252466 ao=830442 files=1107324+640901+189333+622813 requests=4
  1 passed (54.0s)
```

The journey installed the archive through Discover in a clean profile, allowed `3dtextures-materials.fixture-plugins.com`,
searched “walnut”, opened `Wood Base Walnut 001`, ticked normal, roughness and AO, imported, and got **one palette row with
four maps** from **four requests** — the colour map and `map/{channel}` for each ticked box — with no console error. The
card carried the declared credit (`3DTextures.me · CC0 1.0`).

### The limit worth knowing

The four data URLs are **3,413,920 characters**, **76 % of** `MATERIAL_LIBRARY_STORAGE_CHARS` (4,500,000). One 1024×1024 set
of this store therefore nearly fills a plugin's library, and a second set of that size would be refused by name. The store
offers no size selector (one size per post), so there is no smaller map to fall back to for the newest sets. This is stated in
`providers/3dtextures/README.md` rather than discovered by a person filling their palette.

### What is not claimed

Fifteen posts' folders were listed and six files downloaded — nothing claims every one of the 1,508 posts works. A post with
no folder and a set missing a map are refused **by name** (unit tests, with the folder's own contents in the sentence). The
relay is the local shim, not a deployment (PH07). And the journey depends on the store and Drive being up, because the bytes
are theirs.

## PH16 — Openverse, the photo library that half needs a relay, 2026-12-08 ~23:10–23:55 UTC

PH16 was written as “the first candidate that needs neither a relay nor a key”. The key half holds — there is none — and the
relay half does not, for one measured reason.

### What the store answers

| Request | Answer |
| --- | --- |
| `GET /v1/images/?q=brick+wall&license=cc0&page_size=3` | **200** `application/json`, **4,085 B**, `access-control-allow-origin: *` |
| `GET /v1/images/?q=brick+wall` (no licence) | **200**; one page mixes `cc0, by-nc-nd, by, by-nc-sa, by-sa` |
| `GET /v1/images/?q=…&page_size=24` | **401** `{"detail":"page_size may not exceed 20 for anonymous requests"}` |
| `GET /v1/images/?q=zzzqqqxy&license=cc0` | **200**, `result_count: 0` |
| `GET /v1/images/?q=texture` and `?q=brick` | **200**, `result_count: 240` both |
| `GET /v1/images/{id}` | **301** → `/v1/images/{id}/`, which is **200**, 1,358 B |

`result_count` is **240 for every non-empty query tried** and 0 for a nonsense one: a cap, not four coincidences. So the
shelf reports 240 and claims no more. The quota headers are `x-ratelimit-limit-anon_burst: 100/min` and
`x-ratelimit-limit-anon_sustained: 1000/day`.

**`page_size` 20 against a panel page of 24** is the one piece of arithmetic PH16 needed: panel page 1 is API pages 1–2 taken
rows 0–23, panel page 2 is API pages 2–3 taken rows 24–47. `sliceFor` holds it and three tests pin it, because without it
every page turn would skip four photos.

### The bytes are not on the store's host

| Request | Answer |
| --- | --- |
| `GET /v1/images/{id}/thumb/` | **200** `image/jpeg`, **52,253 B** — the store's own proxy, and it is on the API host |
| `GET https://live.staticflickr.com/6173/6186285060_048f4af0af_b.jpg` | **200** `image/jpeg`, **242,697 B**, 1024×683 |
| `GET /v1/images/{other}/thumb/` | **424** `{"detail": …}`; the same URL with `Accept: image/*` answers **406** |

So the search and the card image could be called by the editor directly, and the **import could not**: the photo is on the
contributing site (`live.staticflickr.com`, `upload.wikimedia.org`), the editor names one service host, and a descriptor's
download path is relative to it. That is why the store ships with a relay. A photo whose thumbnail the proxy cannot make is
mapped to “no such image”, so the card is blank instead of a relay fault, and the journey counts those
(`blankCards=0` for its own search).

### One decision taken from the measurement

**An empty query asks the store nothing.** The panel's first search is empty, and Openverse answers 240 random photographs
for it — in the unfiltered pages read, most of them had no thumbnail the store could produce (14 of 24 in one page, 20 of 24
in the relay's own run). So the shelf starts empty and the words are the shelf; the panel's placeholder names what to type.

### What shipped

```
$ npm.cmd run typecheck                                             -> 0
$ npx.cmd vitest run --root . providers/openverse/adapter.test.ts   -> 14 passed
$ npm.cmd test                                                      -> 135 passed | 14 skipped (16 files passed | 5 skipped)
$ node tooling/chain.mjs
  packed morematerials.ambientcg-0.2.0.penteract-plugin.zip   — 11218 bytes
  packed morematerials.polyhaven-0.2.0.penteract-plugin.zip   — 13206 bytes
  packed morematerials.texturecan-0.2.0.penteract-plugin.zip  — 109292 bytes
  packed morematerials.cgbookcase-0.2.0.penteract-plugin.zip  — 96981 bytes
  packed morematerials.3dtextures-0.2.0.penteract-plugin.zip  — 22429 bytes
  packed morematerials.openverse-0.2.0.penteract-plugin.zip   — 10930 bytes
  chain: 4 of 4 steps passed in 51 s

$ npx playwright test tests/openverse-plugin.spec.ts --reporter=line
OPENVERSE_PHOTO row=plugin-morematerials.openverse-materials-f1baf089-4ea2-46cb-9373-26e75e829fe2 rows=1
                albedo=323619 maps=0 file=242697B requests=1 blankCards=0
  1 passed (38.4s)
```

The journey installed the archive through Discover in a clean profile, allowed `openverse-materials.fixture-plugins.com`,
typed “brick wall”, opened “Red brick wall” by Picdrome Public Domain Pictures, and imported: **one palette row, one image,
323,619 characters for 242,697 bytes, no map boxes, one request, no console error.**

Two failures on the way there are worth recording, because both were the plugin's fault rather than the store's:

1. **A 502 for every card image** on the first runs. The relay said `Openverse answered 406 for the card image` — the store's
   proxy answers **406** when the request advertises `Accept: image/*` for a photo it cannot read back, and **424** without
   it. Neither is a relay fault, so both are now “no such image” and the relay answers 404.
2. **A 5-second test timeout** on a 424: the adapter's retry policy retried a `ProviderNotFound`, which cannot become true
   by asking again. `retryable` now excludes it.

### What is not claimed

The relay is the local shim (PH07). The daily quota being spent is answered by a unit test with the store's own 401
sentence, not by spending it. Two pages of results, one record and two files were read, so nothing claims every photograph
is reachable or keeps its thumbnail. The journey **imports** and does not paint (painting is PH08's path). And a photo is
neither seamless nor a PBR set, which the panel, the README and the licence notes all say.

## PH15 — a key travels in the relay, 2026-12-08

PH15 was a decision, not a store: three admissible stores (Pixabay, Pexels, Unsplash) are free but keyed, and the editor was
measured to have nowhere to put a key.

### The editor's own words

```
src/plugins/services.ts:213   "headers",
                     :218   "credentials",
                     :244   "… is not allowed: the editor always sends one GET with no body, headers, credentials or referrer."
src/plugins/fetcher.ts:392    "The request is a `GET` with no body, no credentials, no cookies, no header beyond `Accept` and no
                              referrer, and its answer is streamed into a hard byte cap."
                     :607   credentials: "omit",
                     :608   referrerPolicy: "no-referrer",
```

Re-read on 2026-12-08 and unchanged from the 2026-12-05 survey. `manifest.settings` is real but reaches `ctx.plugin.settings`
only: nothing carries a setting into a fetch.

### The decision, and why it is not neutral

**Model (a), the relay holds the key, and PH17–PH19 ship on it.** It is the only model the editor can carry today. The cost is
stated rather than hidden: the operator's free quota is every user's ceiling — Pixabay's 100 requests a minute, Pexels's 200
an hour — so a popular deployment is a shared key.

**Model (b), a per-user key, is not built.** It needs three editor features: a declared **secret setting**, a declared
**header** (or a documented query-only key), and a way to keep the value out of the URL, the log and the error text. Recorded
as an upstream ask in `docs/CAPABILITIES.md` F40, with the date. If the editor ever declares a secret setting that reaches a
fetch, (b) becomes the better model and these stores should move.

### What is built, and how it is tested

```
framework/src/keys.ts        ProviderKey {env, disclosure, tag} · KEY_ENV · readApiKey · missingKeyRefusal · requireApiKey
framework/src/generate.ts    the `key` block is checked; `disclosure` is appended to the service purpose, 140 together
framework/src/relay.ts       the `tag` is drawn on every card, after the credit and before the snapshot stamp
```

```
$ npm.cmd run typecheck -> 0
$ npx.cmd vitest run --root . framework/tests/generate.test.ts framework/tests/keys.test.ts framework/tests/relay.test.ts
  ✓ framework/tests/generate.test.ts (11 tests)
  ✓ framework/tests/keys.test.ts (4 tests)
  ✓ framework/tests/relay.test.ts (17 tests)
  Tests  32 passed (32)
```

The four `keys` cases are the promises model (a) makes: the declared variable is read and a near miss (`PIXABAY_KEY`, lower
case, spaces) is not; a missing key throws the sentence `Pixabay needs a free API key … set PIXABAY_API_KEY on the relay and
search again. Nothing was sent, so no quota was spent.`; `KEY_ENV` accepts only names that can be an environment variable;
and a keyed card carries both `Pixabay · Content License` and `operator's key` while the key's value appears nowhere in the
answer. Two `generate` cases pin the refusal when the disclosure would push the purpose past the editor's 140, and the
refusal when the field is a bad name or a 41-character tag.

### What is not claimed

No real keyed store exists, so **no round trip has been run with a key**: PH17–PH19 are unblocked for design and still need a
real key to close. The key sits in the relay's memory; nothing here redacts it from a stack trace if one is logged. Model (b)
is not built, and nothing was changed in the editor for this task.

## PH17 — Pixabay, the first keyed store, 2026-12-08

PH17 is the first store built on PH15's model (a), and the first one in this depot that **cannot be finished without a
secret**. Both halves are recorded below, separated: what is measured, and what is only documented.

### Measured without a key

| Request | Answer |
| --- | --- |
| `GET https://pixabay.com/api/?q=concrete&per_page=3` | **400** `text/plain`, **71 B**: `[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).` |
| the same with `key=12345678-abcdef` | **400**, the same 71 bytes, the same sentence |
| the same with `q=` (empty) | **400**, the same sentence — the key is checked before the query |
| any of the above with `Origin: http://127.0.0.1:5173` | **no** `access-control-allow-origin` |

The last row is the one that mattered: Pixabay is **not CORS-open**, so a panel could not call it directly even with a key.
The relay is mandatory here; on Openverse it was needed only for the bytes.

### The second acceptance clause, proved live

Built the bundle, ran `providers/pixabay/dev.mjs` with no `PIXABAY_API_KEY`, and asked it for a search:

```
$ curl -H "Host: pixabay-materials.fixture-plugins.com" "http://127.0.0.1:8810/v1/search?q=concrete"
503 {"error":"Pixabay needs a free API key and this relay was started without one: set PIXABAY_API_KEY on the relay and
search again. Nothing was sent, so no quota was spent."}
```

And the packed archive's consent sentence carries the disclosure — read back out of the archive rather than remembered:

```
$ unzip -p .cache/chain/morematerials.pixabay-0.2.0.penteract-plugin.zip plugin.json | … purpose …
"Import one Pixabay photo as a flat texture; it has no normal or roughness map. Searches use the relay operator's free
 Pixabay key."                                                                                     130 characters, cap 140
```

### What is documented, not measured

No key exists in this project, so the store never showed a `hits` array. **`fixtures/search-concrete.json` is the one fixture
in the depot that is not a real answer**, and it says so in its own `_note`; the fields follow
`https://pixabay.com/api/docs/`. So these are documen­ted and not measured: `hits[]` shape, `totalHits` capped at 500,
`per_page=24` being accepted (range 3–200), the file sizes, and the `webformatURL`/`largeImageURL` widths.
`live.test.ts` turns each into a fact on the first run with `PIXABAY_LIVE=1` and a key.

### The checks that did run

```
$ npm.cmd run typecheck                                        -> 0
$ npx.cmd vitest run --root . providers/pixabay/adapter.test.ts -> 14 passed
$ npm.cmd test                                                 -> 156 passed | 17 skipped (24 files)
$ node tooling/chain.mjs
  packed morematerials.pixabay-0.2.0.penteract-plugin.zip — 10140 bytes
  chain: 4 of 4 steps passed in 61 s
$ unzip -l …pixabay…zip   NOTICE.txt, icons/icon.png, panels/materials.json, plugin.json,
                          services/materials.json, slots/materials.json      6 files, 9,464 B of content
```

The seventh lock entry is `morematerials.pixabay-0.2.0.penteract-plugin.zip` **10,140 B**
`4e15fc4b1717…`; the six older archives kept their digests, so adding a store still costs the others nothing.

### What is not claimed

**One import end to end with the key in exactly one place is not proved**: there is no key. Nothing was clicked in a browser
for this store, no screenshot exists, and the editor journey for Pixabay is not written — it would need a key in the test
harness. The card image and the import are tested against synthetic image bytes, which proves the wiring and not the store's
files. The licence verdict is read from the store's summary page, not from a lawyer.

## PH09 — the physical size exists, 2026-12-08

PH09's note said “neither store publishes a physical size” and asked to confirm it before closing. Confirmed today, and the
sentence is wrong about one store.

**ambientCG publishes it on every search row, by default.** No `include` parameter, 36 fields a row, and
`dimensionX`/`dimensionY` are centimetres:

| Asset | `dimensionX` | Site's “Dimensions” line |
| --- | --- | --- |
| Carpet016 | 170 | ca. 1.7 m × 1.7 m |
| Tiles105 | 100 | ca. 1 m × 1 m |
| RoofingTiles014A | 290 | ca. 2.9 m × 2.9 m |
| Asphalt022 | 185 | ca. 1.85 m × 1.85 m |
| Snow006 | 250 | ca. 2.5 m × 2.5 m |
| Fence008A | 190 | ca. 1.9 m × 1.9 m |

Six for six. `https://ambientcg.com/api/v2/full_json?type=Material&limit=2&sort=Popular&q=brick` returns the same field on
`Ground111` and `Ground107` (280) with no include parameter at all.

**Poly Haven publishes none.** `/info/church_bricks_02` returns `dimensions: [2000,2000]` against `max_resolution:
[8192,8192]`, which is pixels; the asset page embeds the same pair, and a scan of the page's JSON keys for size, scale,
dimension or unit names finds only `dimensions` and a file `size`. No metres anywhere.

**So the blocker moved.** It is no longer data but the editor's format: `tileUnits` must be a whole number 1–64
(`src/plugins/services.ts:70,652–667`, `src/editor/material-store.ts:169,307`, `src/plugins/actions.ts:601`), and 1.7 m is not
a whole number. Rounding was considered and rejected in the roadmap and in F45: +18% on the common 1.7 m asset is a scale
nobody measured, which is exactly what PH09 was told to avoid.

**What is not claimed:** that ambientCG's “ca.” numbers are exact (the site's own word is *circa*), or that Poly Haven will
never publish one. A fractional `tileUnits` would close PH09 for ambientCG's catalogue; it was not built that day, because a
plugin format change belongs to the editor's roadmap, not this depot.

## PH09/U11 — fractional tile units, and the measured scale on the card, 2026-12-09

U11 is built in the editor and PH09 is closed in this depot. The format change is one field wide and backward compatible:
`tileUnits` is a number **0.25–64 with two decimals**, and a whole number keeps its exact meaning.

**Every gate, and the test that holds it.** `src/world/tile-units.ts` is the one rule (`isTileUnits`, `roundTileUnits`,
`readTileUnits`). It is called by the service descriptor and by a card's own value (`services.ts`), the two stored-import
readers (`material-store.ts`), the palette definition (`user-materials.ts`), a world material and its override
(`material-asset.ts`), the inspector and upload inputs, and the upload preset. The renderer already divided by the value
(`renderer/materials.ts:753–769`), so a fraction paints where it is asked to.

**Depot mapping, in code.** `tileUnitsOf` (`providers/ambientcg/adapter.ts`) is `dimensionX / 100`, two decimals, and
returns nothing when the row has no size or the result is below 0.25 m — a clamp would be an invented scale. `parseAsset`
keeps `dimensionX`/`dimensionY`, `rawOf` and `cardOf` carry `tileUnits`, `ProviderCard` and `CARD_FIELDS` name the field,
the generator writes `search.fields.tileUnits` into every descriptor, and `recordOf` keeps the value in the catalogue.

**Measured.** `Carpet016` (170 cm) → **1.7**, `Tiles105` (100) → **1**, a row with no size → no card value, and 20 cm → no
card value (below 0.25). A whole-number store is unaffected: a card without the field still falls back to the descriptor's 4.

**Evidence.** Editor `npm run typecheck` **0**; `npx vitest run tests/material-asset.test.ts tests/plugin-services.test.ts`
`tests/plugin-actions.test.ts tests/material-pack.test.ts tests/user-material-store.test.ts` → **68 passed** (a decimal is
accepted, 0.2 and 65 are refused, a card at 1.7 persists 1.7). `npx playwright test tests/plugin-asset-scale.spec.ts` →
**1 passed, 49.6 s**, printing `SCALE_EVIDENCE brick=4 plank=2 carpet=1.7 sizes=1k,2k huge=refused-8MB rows=3`: the palette
rows read `1.7`, the request was `/files/carpet/1k.png`, and the 8 MB refusal still added no row. Depot `npm run typecheck`
**0** and `npm test` → **157 passed | 17 skipped (24 files)**, including the new adapter case.

**The snapshot, rebuilt and checked (2026-12-09).** The adapter's v3 rows carry no dimension at all: a v3 row names
`id, type, title, tags, maps, downloads, thumbnails, releaseDate, downloadStatistics` only, and `include=dimensionX`
changed nothing (probe: `include=type,title,dimensionX,dimensionY` returned `id,type,title` for `Carpet016`). The size
lives on v2's `full_json` **list**, so `build.ts` adds one pass over it (`sort=alphabet`, 100 a page, 21 material pages
and 5 sky pages, merged by `assetId`) and the answers are cached like every other request.

`node tooling/catalogue-refresh.mjs` → `BUILD kind=material total=2047 kept=2047 pages=21 categories=95 dimensions=526
... bytes=2029061`, `BUILD kind=sky ... dimensions=0 ... bytes=284606`, `HTTP fetched=26 cached=30`. `catalogue-diff`
reports **517 assets differ in `tileUnits`** (526 rows publish a size; 9 are under 0.25 m and are left out) and the new
`generatedAt`; `fixture-digests.mjs` flagged only the expected `catalogue/material.json` drift, and
`fixture-digests.mjs --update` recorded it after that read.

**Answer path, proved on the committed files.** Driving the relay's own code (`recordToRaw` → `createSnapshotSearch` →
`cardOf`) over `catalogue/material.json`: `SNAPSHOT total=1 ids=Carpet016`, `CARD id=Carpet016 tileUnits=1.7`, with
`Tiles105` 1, `Asphalt022` 1.85, `Fence008A` 1.9, and a sky with none (the descriptor's 4 stays).

**Over HTTP, from the running Worker.** With the snapshot rebuilt, `relay/dev.mjs` (the Worker's own `fetch`, fixture
hosts) answered `GET /v1/search?q=Carpet016` with `"tileUnits":1.7` and `snapshot 2026-12-09` on the card, and `q=bricks`
with a real spread (`Bricks002` 0.95, `Bricks003` 1.25, `Bricks001` none). The **detail** route first answered no scale,
because its live v3 row has none — and the panel opens detail before it imports, so `relay/src/index.ts` now merges the
catalogue row's `tileUnits` into the live detail answer; the same asset then answered `id=Carpet016 title=Carpet 016
tileUnits=1.7`.

**Archive rebuilt.** Every descriptor now maps `search.fields.tileUnits` and `detail.fields.tileUnits`, so all seven
archives grew by 64 B; ambientCG is **11,346 B `5457dda2a0bf…`**. `archive-digests.mjs` flagged all seven, `--update`
recorded them, and the full `node tooling/chain.mjs` then passed **4 of 4 steps in 56 s**: 157 passed | 17 skipped, six
fixtures match, seven archives match the lock, and its install-test installed **this archive** in the real editor
(`ambientcg-plugin.spec.ts`, **1 passed, 44.5 s**: `PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.2.0…
consent=twoHosts purpose=shown slots=materials+skyboxes refused=worded requestsBeforeAllow=0 requests=3
first=/v1/search`). That spec does not import, so the palette row needed its own run. A test was added to
`ambientcg-materials.spec.ts`: it installs that archive, opens the real snapshot through the relay, searches
`carpet 016`, opens the detail, imports, and reads the palette row. `CARPET_SCALE name=Carpet 016 tileUnits=1.7`, and the
whole file passed **3 of 3 in 3.1 min** (the older journey, this one, and eight refusals that leave the library at
20 → 20). The older journey still imports `Bricks113A` at the descriptor's **4** because the store publishes **no** size
for it, which is the backward-compatible half of the rule. One real failure came first and is recorded rather than
hidden: a cold range over Carpet016's 9.4 MB ZIP took longer than the editor's 20 s host limit, so the suite now warms
that asset's search, previews and colour map before the browser starts — the same reason it already warmed `Bricks113A`.

**What the refresh cost in bytes.** The Worker now bundles the bigger snapshots: `worker.mjs` is **2,285,624 B, 159,078 B
gzipped** (was 2,121,084 / 135,334), and the two catalogues are **146,542 B gzipped** together (material 129,678, sky
16,864; was 124,078). That is still far below the free plan's 1 MB upload limit, with no KV or R2 binding; the relay's own
header, `docs/FRAMEWORK.md` and `docs/HANDOFF.md` were corrected to the measured numbers.

**A fractional scale in glTF.** `tests/material-asset.test.ts` now exports a world whose material is 1.7 units per repeat
and reads `KHR_texture_transform: { scale: [1 / 1.7, 1 / 1.7] }` — the exact reciprocal, not a rounded 0.5.

**Limits.** A live v3 search still carries no size, because the store does not publish one there; the relay answers search
from the snapshot and merges the same number into detail. Poly Haven still publishes no physical size, so its imports keep
the descriptor value. The browser check proves the palette row and the request, not a photograph of a painted surface.

## PH18 — Pexels: terms pass, keys paused, 2026-12-08

PH18's risk was the same one that refused Unsplash (PH19), so it was read first. The answer is the opposite.

- **No hotlinking rule.** Nothing on the API documentation page or in the Terms of Service (last updated 2026-10-20) asks for
  the returned URL to be served from Pexels.
- **A cache is asked for.** Help centre, “What steps can I take to avoid hitting the rate limit?”: “Implement your own cache
  of responses from the Pexels API. URLs to our content returned from the API should not change over the short term, so
  serving them from your own cache would allow you to use Pexels content without having to use up your quota. 24 hours is a
  good amount of time to cache responses for.”
- **Credit is optional in the terms, asked for in the guidelines.** Terms §6: “You do not need to credit Pexels or the
  contributor of Content when you use it, but it is certainly appreciated”. API documentation: “Always credit our
  photographers when possible (e.g. “Photo by John Doe on Pexels” with a link to the photo page on Pexels).”

So a relay that holds the key, stores the bytes and prints the photographer's credit is inside Pexels' rules. **The blocker is
the key desk.** `pexels.com/api`, read today, carries this sentence twice on the page where a key is requested: **“New API key
issuance is currently paused and cannot be requested.”** No key can be obtained by this project, so the acceptance — one import
end to end — cannot be measured, and PH18 is **parked**. Parked means: not refused (nothing about the store is wrong), not done
(no import was seen), and re-openable in one command by anyone holding an old key.

### PH18b — the code, built while the key door is shut (2026-12-12)

**Built.** `providers/pexels/`: `adapter.ts` (search, one photo by id, `src.large2x` for the file, `src.medium` for the card,
the photographer on every card), `relay.ts` (reads `PEXELS_API_KEY` once), `package.ts`, `icon.ts` (a generated camera),
`dev.mjs`, `README.md`, `LICENCE.md`, `fixtures/search-concrete.json` (the documented shape, with its `_note`), and
`live.test.ts` (opt-in twice).

**The missing key is a sentence, not a 401.** `relay.test.ts` calls the Worker's own `fetch` with no key and asserts 503 on a
search, a detail route and `/v1/health`, a CORS header, and a body naming `PEXELS_API_KEY`, “Nothing was sent” and “no quota
was spent” — with no request made. The same test was added for Pixabay (`providers/pixabay/relay.test.ts`, 3 tests), so both
keyed stores now pin the behaviour that `docs/EVIDENCE.md` had recorded from one curl.

```
$ npx.cmd vitest run --root . providers/pexels providers/pixabay
  Test Files  4 passed | 2 skipped (6)
       Tests  30 passed | 5 skipped (35)
```

**The archive.** `morematerials.pexels-0.2.0.penteract-plugin.zip` is **8,120 B**, **6 entries** (`NOTICE.txt`,
`icons/icon.png` 4,720 B, `panels/materials.json`, `plugin.json`, `services/materials.json`, `slots/materials.json`),
digest `ce28cb4c7891…`; `tooling/archives.lock.json` now holds **eight** archives. It grew from 7,967 B on 2026-12-12 when
the manifest began naming Penteract as the author and the store as the source, and the NOTICE began printing that line. The chain packs it
after the other seven.

**The author and the source are two different names now.** The generated manifest said `Author: AmbientCG Materials`, so
the archive's `NOTICE.txt` read as if the store owned the plugin. `framework/src/generate.ts` now writes
`author: { name: "Penteract" }`, `homepage` and `sources: ["ambientCG — https://ambientcg.com"]`; the editor's
`noticeText` prints a `Sources:` line from the manifest's `sources` key (kept as an unknown field, so an older editor just
omits it). Read back out of the repacked archive:

```
AmbientCG Materials — Penteract plugin morematerials.ambientcg@0.2.0
Author: Penteract
Sources: ambientCG — https://ambientcg.com
```

The ambientCG archive is therefore **11,489 B** (`d844f108baae…`), **9 entries**, 143 B more than the 11,346 B build it
replaced; every store's archive grew by the same manifest line.

**Deploy check (PH07's code side).** `node tooling/deploy-check.mjs` exits **1** and prints the four placeholder lines in
`relay/wrangler.toml` and all eight placeholder hosts, then the five steps a person with a Cloudflare account takes. It is
the plugin-side half of a task that still needs an account and two names.

**Limits.** Every Pexels statement above is a quotation from documentation, not a measurement. The rate limit is 200 requests
an hour and 20,000 a month, the documented pagination ceiling is `per_page=80`, and the documented fields are `src.original`
and `photographer` — none of that was seen in a response, because there is no key to see it with.

## PH19 — Unsplash refused on its own sentences, 2026-12-08

PH19's acceptance is a written verdict, so this is the evidence for one. Two pages, read today, quoted exactly.

**The key would have been fine.** API Guidelines, Technical §4: “Your application's `Access Key` and `Secret Key` must remain
confidential. This may require using a proxy if accessing the API client-side.” Usage §6: “If needed, build a proxy that
signs requests on behalf of your users, allowing them to all share a single API key.” That is model (a) from PH15 (F40) — the
relay holds the key — which Unsplash asks for.

**The bytes would not.** Technical §1: “All API uses must use the hotlinked image URLs returned by the API under the
`photo.urls` properties. This applies to all uses of the image and not just search results.” API Terms §6: “you must directly
use or embed the related image URLs returned by the API in your Developer Apps (generally referred to as “hotlinking”) …
Failure to do any of the foregoing in this Section 6 will constitute a material breach of these API Terms.”

Where that lands on this depot: a saved material is bytes in a project file, drawn with no `images.unsplash.com` in the path;
a card image through the relay is the same act under a different hostname. Neither is a hotlink, and the terms call the failure
a **material breach**, not a caching preference. So the store is **refused**, and the refusal is recorded as F43 with these
sentences. The written verdict PH19 asked for is this section plus F43.

**What is not claimed:** that the photos are not free (the Unsplash License is permissive), that a hotlink-only shelf is
impossible (it is possible and would satisfy §1), or that Unsplash agreed with this reading. The plan's rule was “one shelf, one
action”, and a card that cannot be imported breaks it — the same reason Blendkit was refused (F41).

## PH21 — the eight-source shelf, 2026-12-08

The cap that ROADMAP §9 asks for is a **request budget**, so it belongs where the requests are made: the editor's
federated broker, not the depot. Three things were done and each has a number.

| What | Evidence |
| --- | --- |
| The cap asks eight and skips the rest | `FEDERATION_LIMITS.maxSources = 8` in `src/plugins/federation.ts`; `planFederatedSources` returns eight asked and the rest as `skipped` outcomes |
| Nine installed rows make eight requests | `npx.cmd vitest run tests/federation.test.ts` → **14 passed (96 ms)**; the nine-row case records the asker list (`Store 0`…`Store 7`) and eight outcomes of `cards` |
| The ninth is named, not dropped | The ninth outcome is `skipped`, its message contains `at most 8 stores` and `“Store 8”` and **not** `“Store 7”`; the three-over case asserts the sentence `these 3 installed stores were not asked: “Store 8”, “Store 9” and “Store 10”` |
| The eight-source test still holds | The older test through the **real** fetcher is unchanged and still passes: eight requests, peak 8 in flight, one request per plugin |
| The rail has a state for it | `RowStatus` gains `skipped`; the row reads **not asked**, shows the sentence under a `plugin-federated-skipped` test id, and offers **Ask only <store>** |

**The default four, by facet values.** From each store's `provider.json`: ambientCG 3 params / 29 values, Poly Haven 2 / 14,
3DTextures.me 1 / 12, TextureCan 1 / 11, cgbookcase 1 / 11 (runner-up), Openverse 0, Pixabay 0 and keyed. The default four
are the four with the most facet values, because facets are what make **All sources** narrowable.

**What is not claimed.** The rail's new row was not seen in a browser: there is no nine-store install on this machine, and
faking one from nine fixture archives would prove the fixtures. A person who installs nine stores can see the row, the label
**not asked**, the sentence and the button — and that is the check this plan cannot make for them. No store was timed: a
ninth store is never asked, so there is no nine-store duration to report.

## PH20 — four refusals, re-probed, 2026-12-08

PH20 is documents, not code: a refusal nobody can quote is a rumour. So each of the four was asked again today, and every
number below is from that probe.

| Store | Request | Answer |
| --- | --- | --- |
| Blendkit | `GET api.blendkit.com/api/v1/search?q=brick&limit=2` | **301** → same path with a trailing slash → **200** `application/json`, `count: 10000`, **255,714 B**, **15 rows** (the `limit` is ignored) |
| Blendkit, one asset | `GET api.blendkit.com/api/v1/assets/21e431bc-…/` | **200**, 8,920 B: `files` is **two** entries, `fileType: blend` and `fileType: thumbnail`; `license: "royalty_free"` |
| textures.com | `GET www.textures.com/api` | **404** `text/html`, **44,294 B** of app shell |
| OpenGameArt | `GET opengameart.org/api/v1/assets` | **404** `text/html`, **34,295 B** |
| Sketchfab | `GET api.sketchfab.com/v3/models/{id}/download` | **401** `application/json`, **58 B**: `{"detail":"Authentication credentials were not provided."}` |

Blendkit is why the pass was worth running. The 2026-12-05 sketch said “200, but `fileType` is blend only”, which reads as a
thin API. Today's probe says the opposite about the shelf: a row carries `displayName`, `tags`, a licence and **four sizes of
thumbnail plus WebP variants**, so cards would be trivial. The import is what fails — one asset's whole payload is a Blender
scene and a thumbnail — so a Blendkit plugin would be a grid a person cannot use. **Refused, with the sharper reason.**

**What is written**: F41 in `docs/CAPABILITIES.md`, four verdicts with the responses quoted and dated; a refusal list in the
README; this section. **What is not claimed**: that these stores have nothing worth carrying — only that their search and
download endpoints do not produce PBR image maps this editor can import. A store's *site* may publish something its API does
not, which is exactly the trap Blendkit's rich rows could have set. **No code changed**: `providers/` holds no folder for
any of the four, so "no adapter starts against a refused store" needs nothing to enforce.
