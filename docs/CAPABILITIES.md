# Editor capabilities this plugin builds on — measured 2026-12-01

FX01 of [ROADMAP.md](../ROADMAP.md). Every row is a claim, the command or file that proves it, and a verdict.
A verdict of **present** means the capability exists in the pinned build; **absent** means it does not and the task
that needs it is blocked; **drift** means the plan said something the build contradicts (each is a numbered finding
below the table).

**Pinned build.** `HEAD` = **`d99ea2b2249b976b287d36f810ae43e77b3b7092`** (2026-11-26 14:28:50 -0800,
“Land the input, audio and server-build fixes with the lighting roadmap”), `package.json` version **`0.1.0`**, plus
an **uncommitted working tree** that carries PL11.01–PL11.13 and PL13.01–PL13.05. Nothing in that phase is committed
yet, so `git show d99ea2b` alone is *not* this build; the file:line citations below refer to the working tree.

| # | Claim | Evidence | Verdict |
| --- | --- | --- | --- |
| 1 | A contribution kind can put a source on an editor browser | `src/plugins/manifest.ts:112–145` — **31** kinds, `"slots"` at `:144` | **present — U1** |
| 2 | A slot carries a host-visible identity | `src/plugins/slots.ts:14–52` (`PLUGIN_BROWSE_SLOTS`, `source: { label, icon }`), `src/plugins/contributions.ts:357–394` | **present — U1** |
| 3 | The shelf is host-owned and reads every owner | `src/plugins/host.ts:210–212` (`registry.all("slots")`), `src/plugins/shelf.ts:49–60`, host labels in `slots.ts:17–23` | **present — U1** |
| 4a | The chooser says which host a source will call | `PluginShelfSource.host` (`src/plugins/shelf.ts`, FX03) resolved from the slot's panel → service → the manifest's declared host; row test id `plugin-shelf-host`, asserted in `tests/plugin-shelf.spec.ts` | **added in FX03** |
| 4 | A material browser can show **Get More Materials** | `src/app/MaterialBrowser.tsx` `onGetMore`; six mounts: `QuickLibrary.tsx:202`, `PaintPanel.tsx:165`, `TerrainPanel.tsx:231`, `TerrainPanel.tsx:392`, `NewWorldDialog.tsx:230`, `App.tsx:3602` | **present — U2** |
| 5 | A skybox browser exists | `src/app/SkyBrowser.tsx`; `EnvironmentPanel.tsx` panorama section renders it | **present — U3** |
| 6 | A panel can import a sky | `src/plugins/panels.ts:26` — `["importMaterial","applyMaterial","importSkybox"]`; `src/plugins/actions.ts:429–433` sky caps | **present — U4** |
| 7 | A panel can page results | `src/app/PluginPanel.tsx` page/generation pair + **More results**; `src/plugins/services.ts:20–28` (`pageSize: 24`) | **present — U5** |
| 8 | A mounted panel searches more than one store | **a panel** still binds one descriptor/host (`src/app/PluginPanel.tsx:118–170`), but the **host** now brokered one query per source: `src/plugins/federation.ts` (`runFederatedSearch`, `fuseFederatedAnswers`, `rrfK: 60`, `timeoutMs: 8_000`, page-1 seat per source), `editor.openPluginFederatedSlot`, `src/app/PluginFederatedPanel.tsx` | **present — U6** |
| 9 | Filters are neutral facets with counts | no `facet`/`neutral` anywhere under `src/plugins/` (only `src/app/catalog.ts:54`, an unrelated tag chip sorter); `panels.ts` filters are `{ id, label, param, choices }` | **absent — U7** |
| 10 | An import can carry its store's category | `src/plugins/actions.ts:346` and `:360` hard-code `category: "Imported"` | **absent — U8** |
| 11 | `tileUnits` can vary per asset | `src/plugins/services.ts:73` (one per descriptor), `:328–332` (validated once, 1–64) | **absent — U9** |
| 12 | The panel imports several results at once | `PluginPanel` has one detail pane and one action at a time; no selection set in `src/app/PluginPanel.tsx` | **absent — U10** |
| 13 | Import accepts one image, 64–4096 px, ≤ 8 MB | `src/plugins/actions.ts:22` (`PLUGIN_IMPORT_LIMITS`), `readPluginImageHeader` (magic bytes, no decode) | present |
| 14 | A sky is LDR, 2:1 ± 2 %, 1024–8192 px wide, ≤ 3 MB, ≤ 4,000,000 chars | `src/plugins/actions.ts:429–433` (`PLUGIN_SKYBOX_LIMITS`, `chars: MAX_SKY_IMAGE_CHARS`) | present |
| 15 | Panels are ≤ 4 filters × 12 choices × 4 actions, fields only id/title/subtitle/image/tags/detailUrl | `src/plugins/panels.ts:29–38`, `src/plugins/services.ts` field reader | present |
| 16 | ambientCG's API is unreadable from a page | `GET /api/v3/assets` → `200`, `Content-Type: application/json`, **no** `Access-Control-Allow-Origin`; `OPTIONS` → `200` with **no** CORS headers | **relay required** |
| 17 | ambientCG's CDN serves ZIPs and is CORS-open | `GET /get?file=…` → `302` → `acg-download.struffelproductions.com`, `200 application/zip`, `content-length: 10132372`, `access-control-allow-origin: http://127.0.0.1:5173`, `access-control-allow-credentials: true` | confirmed |
| 18 | A material ZIP's colour map is a usable image | `Fabric087_1K-JPG.zip` → `Fabric087_1K-JPG_Color.jpg`, **1024×1024**, 1,443,273 bytes | confirmed |
| 19 | An HDRI ZIP contains a ready tonemapped panorama | `NightEnvironmentHDRI011_1K.zip` → `NightEnvironmentHDRI011_1K_TONEMAPPED.jpg`, **1024×512 (2:1)**, 379,389 bytes | **confirmed — F5** |
| 20 | Poly Haven is reachable from a panel | `api.polyhaven.com/assets?t=hdris` → `200`, `access-control-allow-origin: *`; `dl.polyhaven.org` tonemapped JPEG → `200 image/jpeg`, `access-control-allow-origin: *` | confirmed |
| 21 | The catalogue size the plan assumed | `type=material` → `totalResults` **2,047**; `type=hdri` → `totalResults` **440** | **drift — F4** |

## Findings (drift from the plan, in the order it matters)

**F1 — `slots` shipped, and the kind list is 31, not 30.** `PLUGIN_CONTRIBUTION_KINDS`
(`src/plugins/manifest.ts:112–145`) ends `… panels, inspectors, menus, toolwindows, slots`. §3's “30 kinds, none a
slot” is the 2026-11-30 snapshot, not this build. **U1 and U2 are present**, so FX03 is not blocked.

**F2 — three panel actions, not two.** `PLUGIN_PANEL_ACTIONS` is `importMaterial`, `applyMaterial`,
**`importSkybox`** (`src/plugins/panels.ts:26`). **U4 is present**, so FX04 is not blocked.

**F3 — paging shipped.** `PluginPanel` keeps a page/generation pair and offers **More results**; a descriptor
without `search.page` never shows it (PL13.05, 2026-12-01). The plan's “page 1 only” limit is history; G12 and the
brief's §5 already say so.

**F4 — ambientCG's real type counts are 2,047 materials and 440 HDRIs, not “2,891” / “>130”.** The 2,891 figure was
an unfiltered/earlier total; the answer measured today, with `include=downloads,maps,title`, is `totalResults`
**2,047** for `type=material` and **440** for `type=hdri`. The panel's 24-per-page ceiling and “≥ 1 card per source”
in `All sources` are unchanged by this; the merge just has two stores of very different size to balance.

**F5 — ambientCG tone-maps HDRIs for us, at every resolution (measured 2026-12-01, FX06).** The 1K HDRI ZIP ships
`*_TONEMAPPED.jpg` at **1024×512, 379,389 B**; the 2K ZIP ships **2048×1024, 1,135,326 B** inside 9,152,567 B
(`DaySkyHDRI029A`). FX07's target — 2048×1024, ≤ 2.5 MB — is **already published by the store**, so the pipeline needs
no tone-mapping operator, no HDR decode and no resize: the adapter extracts the 2K member and serves it. The `.exr` the
same archive carries is never read. Nineteen other sampled skies are 2048×1024 at 440,793–2,030,502 B.

**F6 — the colour map is a JPEG, not a PNG.** `*_Color.jpg` is 1024×1024 at 1.44 MB, already inside the editor's
8 MB and 64–4096 px caps; the relay re-encodes only to reach the ≤ 2 MB aim. `Fabric087.png` in the same ZIP is a
512×512 thumbnail, not the colour map — the extractor must match `_Color.` (or `_Color` + extension), never the bare
`<id>.png`.

**F7 — the CDN echoes the caller's origin, the API does not.** `access-control-allow-origin` on the CDN is the
literal request `Origin` (not `*`) with `access-control-allow-credentials: true`, so the relay or any page can read
it, credentials must stay off, and a cache key that ignores `Origin` will serve one origin's header to another — the
relay must send its own `Access-Control-Allow-Origin: *` rather than pass the CDN's through.

**F8 — Poly Haven's tonemapped JPEG is 21 MB at full size.** `dl.polyhaven.org/…/Tonemapped JPG/aarfontein_dawn.jpg`
is `image/jpeg`, 21,171,164 bytes. CORS is `*` on both the API and the CDN, so a second store needs no relay for
*search*, but a sky still needs a downscale to reach the editor's 3 MB / 4,000,000-character sky caps. FX12 records
that as the adapter's job (a size transform), not a framework change.

**F9 — U6 is present; U7/U8/U9/U10 are absent.** **Corrected 2026-12-01:** this file first said the broker was
missing because the check looked only at `PluginPanel` (which still binds one descriptor). `src/plugins/federation.ts`
is PL14.01 — one request per source under that plugin's own policy and 30/min bucket, an 8 s per-source abort,
reciprocal rank fusion `1/(60+rank)`, a first-page seat for every answering source, and routing kept per card. What is
still missing is the facet vocabulary: no `facet`/`neutral` field exists anywhere under `src/plugins/`
(`src/app/catalog.ts:54` is an unrelated chip sorter); `category: "Imported"` is still hard-coded; `tileUnits` is
still one value per service; there is still no multi-select. **FX13 is blocked on U7 only**; FX14's palette grouping,
size and scale are blocked on U8/U9 and its multi-select on U10. Nothing in the plugin may fake any of them.

**F9 corrected again 2026-12-02 (FX13):** **U7 is present.** `src/plugins/facets.ts` is PL14.02 (`federatedFacets`,
`facetPlan`, `omittedFacetSentence`), `src/plugins/panels.ts` validates the optional `facet`/`neutral` on a choice, and
`src/plugins/services.ts` reads `total`/`facets` from a search answer (`readServiceCounts`). FX13 is therefore not blocked.
The U8/U9/U10 half of this finding was **not** re-checked here — FX14 owns that check, and its first step is to read
`importServiceMaterial({ category, size })` and the descriptor's `download.sizes` rather than to trust this line.

**F10 — all six material-browser mounts are present**, so FX03's “every mount” acceptance is testable now: Quick
Library, Paint panel, both Terrain browsers, the inspector's Surface group and the New World dialog.

**F11 — one declared host per panel, and the host list refuses duplicates.** A panel's `service` must name a
manifest service id (`src/plugins/panels.ts`, `readPluginPanelDescriptor` → `service: declared.id`), the service
descriptor's `id` must equal that name (`resolvePluginPanel` finds the descriptor by that id), and
`src/plugins/manifest.ts` refuses two services on one host (“declare one entry per host”). **Consequence for this
plugin:** a store with a materials slot and a skyboxes slot needs **two host names** for the one relay (same code,
same certificate, one approval each). The framework generator refuses two kinds on one host by name, and the
contract documents it. An editor change that let a panel name a *descriptor* would remove the second name; until
then, do not fake it.

**F12 — tag order is the editor's, not the author's.** `parsePluginManifest` canonicalises `tags` to its vocabulary
order (`ui` before `utility`). The generator emits that order so the shipped file matches what the editor stores.

**F13 — a card's image and link must be on a declared host.** `services.ts` resolves `image` and `detailUrl` against
`https://${descriptor.host}` and refuses one on any other hostname (“points at …, which this plugin does not declare”),
which drops the whole result. So a card cannot point at `ambientcg.com`: every link the adapter emits is a **relay**
path (`/v1/assets/{id}/preview.png`). Because the colour map is 1.4–1.8 MB, the relay serves the store's 256 px PNG
as the card image instead (FX07; 82–137 KB per card).

**F14 — the relay must route by host, not by path.** One adapter answers two kinds, and both panels would call
`/v1/search` on their own declared host; a path-keyed relay could only ever answer the materials panel. `createRelay`
now keys its providers by **hostname** and passes `kind` into `search`, and a materials host asked for `sky.jpg`
answers 404 with a sentence.

**F15 — the relay fits in a Worker with no storage binding.** Both catalogues plus the adapter and the framework gzip
to **135,334 B** (a 2,121,084 B bundle), against a 1 MB free-plan upload limit. So the snapshot ships inside the Worker:
no KV, no R2, no second request on a cold start. Measured 2026-12-01.

**F16 — no image encoder is needed anywhere.** The store's colour maps are already 1024 px and 455,982–1,802,188 B
(five categories through the relay), inside the editor's 4096 px / 8 MB caps; its cards' 256 px PNGs are 82–137 KB; and
the 2K sky panorama is 2048×1024 (F5). The relay therefore serves the store's bytes unchanged, which also keeps a 2:1
map's aspect ratio. **FX09 measured the limit that overrides this for materials: F23.**

**F17 — a store saying “no such asset” is a 404, not a 502.** The first end-to-end run answered 502 with “ambientCG
has no asset …” for a mistyped id on an image route, blaming the store for the caller's typo. `ProviderNotFound` is now
a typed error and `/v1/assets/{id}/{file}` answers 404 with that sentence; the contract suite covers it.

**F18 — a manifest may not declare a reserved host.** The editor refuses service hosts under `localhost`, `local`,
`internal`, `home.arpa`, `test`, `invalid` and `example`. A package cannot ship `.example` placeholder names, so a
package build has to be told the real domain (`--host`), and no installable archive can exist before that decision. It
is the same blocker FX07's deploy has, arriving one task earlier than expected. Measured 2026-12-01.

**F19 — a service purpose is 1–140 characters.** The generator mirrored 200, so it produced manifests the editor refused
(“purpose must be 1–140 characters on one line”). FX05's acceptance read the manifest parsers but never packaged, and
that gap is exactly the size of this bug.

**F20 — `plugin.json` belongs to the packager.** `packagePlugin` writes it from the manifest and refuses it as supplied
content, so the folder an author reads and the archive an editor installs differ by that one file.

**F21 — the CLI was missing `slots`.** `scripts/lib/plugin-source.mjs` listed every contribution kind except `slots`
(PL13.01 added it editor-side), so `plugin:pack` refused a v2 package that puts a source in the editor's browsers. With
it added, the CLI packs this package (8,829 B, 9 entries) — the roadmap's “re-measure, do not repeat it” turned up a real
mismatch rather than stale history.

**F22 — 12 curated categories cover 58% of the materials.** The store has 95 material categories; the panel lists 12 of
them (the ones people look for), which hold 1,192 of 2,047 assets. The other 854 are still reachable by text query, but
a category filter alone hides more than a third of the store, which is worth knowing before anyone reads a facet's count
as the store's size.

**F23 — the material library stores 1,172 KB per image, so a big share of ambientCG could not import (fixed in the
editor).** The library refused an imported texture whose stored data URL exceeded `MATERIAL_TEXTURE_MAX_BYTES`
(1,200,000 B; the sentence said 1,172 KB). Base64 costs a third, so the picture had to be under ~879 KB, and the measured
1K colour maps run 456 KB–1.80 MB: `Bricks113A` (1,434 KB stored) was refused, `Metal049A` (456 KB) imported. **This
retired F16 for materials** — the editor's *texture* caps (4096 px, 8 MB) were not the operative ones. **Resolved
2026-12-01 in the editor, not the plugin:** `MATERIAL_TEXTURE_MAX_BYTES` is now 4 MB per image (so a ~3 MB file, exposed
as `MATERIAL_TEXTURE_MAX_FILE_BYTES`), and the whole library has its own budget, `MATERIAL_LIBRARY_MAX_BYTES` = 4.4 MB —
the two checks shared one constant before, which refused a second real-sized import as if it were one oversized image.
`Bricks113A` now imports: 1,101,164 B, 1024×1024 JPEG, twice in one run.

**F29 — the annotation cap and the library budget disagreed, so a 1.80 MB texture was stored and then threw (fixed
2026-12-02).** F23 raised `MATERIAL_TEXTURE_MAX_BYTES` to 4,000,000, but `MATERIAL_TEXTURE_MAX_CHARS` — the same budget
applied at `validateMaterialAsset`, which `registerPluginMaterial` calls — stayed at 1,600,000. An import of
1.6–4.0 M characters passed `readImportRecord`, was written to `imported`, and then threw “Material albedo needs an image
URL.” from the palette registration: no row, no sentence, and the panel stuck on “Import…”. Measured in
`tests/ambientcg-federation.spec.ts` with `PaintedWood001` at 1K (1,802,188 B → 2,403,000 characters) — one of the
assets F23's fix was meant to allow. **Resolved:** one number, `MATERIAL_TEXTURE_MAX_CHARS = 4_000_000`, and
`readImportRecord` refuses an over-budget texture by sentence *before* storing it
(“That texture needs 2,347 KB of text as a data URL; a material stores at most 3,907 KB…”). The same texture now imports
through the panel at 1024×1024.

**F30 — 2K is offered only by the store that knows its file size, and refused by name elsewhere.** Both stores serve 2048² colour maps,
and both were tempting for the import-size selector. Measured 2026-12-02 through each relay, ten ambientCG materials:
`Bricks002` 2,232,340 B, `Rock002` 2,923,476 B, `Rock001` 3,211,684 B, `Bricks001` 3,404,543 B, `Metal001` 3,683,327 B,
`Metal002` 4,314,757 B, `Fabric002` 4,541,508 B, `Fabric001` 4,566,198 B, `PaintedWood001` 7,180,458 B,
`PaintedWood002` 7,599,267 B (all 2048×2048 JPEG); Poly Haven's `church_bricks_02` 2,772,609 B. The stored form is a data
URL, so base64's third applies against a 4,000,000-character per-image budget: only `Bricks002` and `Rock002` fit, and a
single one of those consumes 74–98% of the 4.4 MB whole-library budget.

The difference between the stores is *when the size is known*.

- **Poly Haven lists it.** `/files/<id>` carries `size` for every resolution, so the adapter can serve the 2Ks that fit and
  refuse the rest with their own number **before fetching a byte**. Measured across six textures: 2,772,609 B
  (`church_bricks_02`), 3,169,072 B (`red_brick`), 4,337,453 B (`brick_wall_006`), 1,066,112 B (`stone_brick_wall_001`),
  4,155,985 B (`factory_brick`), 3,392,093 B (`medieval_red_brick`) — 2 of 6 fit. `MAX_IMAGE_BYTES` is now the storable
  2,999,982 B (`floor((4,000,000 - 23) * 3 / 4)`, the data-URL prefix included) rather than the old 4 MB file budget, whose
  sentence promised room the library does not have; the descriptor declares `["1K", "2K"]` (F30 fixed 2026-12-02).
- **ambientCG does not.** Its `/api/v3/assets` download entries give the **ZIP** size (10–20 MB for a 2K material), not the
  `_Color` member's, so the adapter could only discover an over-cap 2K after ranging the member. Offering 2K there would be
  an option that fails after a download, so its descriptor stays `["1K"]` and no selector renders for it — a documented
  limit rather than a dead control. It closes when a relay can re-encode/downscale or the library budget grows.

Refusals reach the person because of **F25's fix**: the fetcher repeats a small JSON error body's `error` sentence instead
of naming the status alone.

**F27 — Esc closes a plugin panel but focus cannot return to the button that opened it.** Opening a panel clears
`pluginBrowser` (`openPluginPanel`), so the row's “open panel” button is unmounted by the time the panel closes;
`closePluginPanel` finds its stored opener disconnected and the editor's fallback focuses the canvas. Keyboard users lose
their place in the browser list rather than returning to it. Measured 2026-12-01 in `tests/ambientcg-search.spec.ts`
(`focus=CANVAS`).

**F26 — a service's purpose is shown only on the panel's consent screen.** The panel states its limit where the host is
introduced (before Allow) and nowhere afterwards, so a person who taps Allow without reading loses the sentence. It is the
right moment and the only one the editor has today: `PluginPanel` renders `manifest.services[…].purpose` inside the
consent block. Measured 2026-12-01 while placing FX10's LDR statement.

**F25 — the panel names a refusal by HTTP status, not by the relay's sentence.** A 404 whose body says “ambientCG has no
colour map for …” reaches the person as “answered 404 Not Found”. That is the editor's reporting, not the plugin's, and
for ambientCG the case cannot arise (2,046 of 2,047 materials have a colour map, and the builder's extractor matches one
for every sampled asset), but a store that *does* have assets without the needed map cannot explain which. Measured
2026-12-01 with a scripted 404.

**F24 — a stored data URL is requested as a page path, twice.** After a ~900 KB JPEG import, the editor console shows two
`431 Request Header Fields Too Large` for `http://127.0.0.1:5173/ata:image/jpeg;base64,…` — the leading `d` is eaten,
so something resolves the data URL relative to the page origin. It does not affect the import, the palette or an offline
reload, and it is not in this plugin's code; it is recorded here rather than silent, and filtered (logged, not asserted)
in `tests/ambientcg-materials.spec.ts`.


## Blocked, with the exact missing item

| Task | Blocked on | Missing item |
| --- | --- | --- |
| FX13 — federated `All sources` | **U7** (U6 shipped) | A filter choice that carries `facet`/`neutral`, and search answers that carry `total`/`facets`; without them one merged grid cannot narrow two stores on the same value |
| FX14 — palette grouping, size, scale, multi-select | **U8, U9, U10** | `importMaterial` accepting a category; per-asset `tileUnits` and `{size}` in `download.path`; a multi-item import |
| FX12 — second store | nothing editor-side | Poly Haven probe passes (F8); the adapter itself is the task |

FX01's own “if U1–U4 are absent, mark FX03/FX04 blocked and stop” clause is **not** taken: U1–U5 are present, so the
plan continues at FX02.

**F31 — Poly Haven spells the colour map two ways, so the adapter refused most of the catalogue (fixed 2026-12-02).**
`pickDiff` looked only for `diff_png`, but `/files/<id>` keys the colour map as `diff_png` on textures listed recently and
`Diffuse` on the older ones (both a map of resolutions, each with `jpg`/`png`/`exr`). Measured live: `red_brick`,
`stone_brick_wall_001`, `red_bricks_04`, `brick_wall_006`, `factory_brick` and `medieval_red_brick` all answered 502
“Poly Haven lists no colour map (`diff_png`) for this texture”, while `church_bricks_02` worked — so every earlier test
that passed had picked one of the newer textures. **Resolved:** the adapter accepts either key, preferring `diff_png` when
both exist; the refusal names both spellings; the same six textures now answer 200 (766,044 / 259,947 / 283,965 /
1,107,155 / 1,018,112 / 872,053 B). This is the failure mode to expect from a store: a key that exists for some assets
and not others, invisible until a batch meets a second asset.

**F32 — an imported material cannot be removed, so “undo per import” has no action behind it.** No
`unregisterPluginMaterial` or `removeImport` caller exists in `src/app` or `src/editor/editor.ts`: `unregisterPluginMaterial`
is exported and the store knows how to `hideImportsOf`, but nothing in the UI reaches them, so a palette row added by
import stays until the library is cleared. Recorded while ticking FX14's multi-select bullet, whose wording includes undo;
the batch itself is atomic per item, which is the part the plugin can promise.

**F33 — a store's credit line is declared but not rendered anywhere in the product (found 2026-12-02).** Both
`provider.json` files carry `licence.credit` (ambientCG: “Created using assets from ambientCG.com, CC0 1.0.”; Poly Haven:
“Textures from Poly Haven, CC0.”), and `providers/polyhaven/LICENCE.md` says the plugin credits the store “in `NOTICE.txt`
and on the panel's consent screen”.

Checked during FX16's repository work, and **corrected once**: the first version of this finding said no `NOTICE.txt`
exists. It does — the **editor's** packager writes it (`PLUGIN_NOTICE` in the host's `src/plugins/package.ts`), the real
archive contains it (690 bytes for ambientCG), and `providers/ambientcg/package.test.ts` asserts it. What it contains is
the manifest fields, the file inventory and the capability notes: licence **id**, not credit. `licence.credit` itself is
read by nothing — `framework/src/generate.ts:102` writes only `license: provider.licence.id` — and the consent screen shows
only each service's `purpose` sentence.

CC0 needs no attribution, so nothing is broken legally; the gap is that the sentence Poly Haven's own notes promise is
not on screen. The plugin cannot fix it from its own side, because the NOTICE is the editor's file: the honest routes are
a `credit`/`notice` field the packager would render from the manifest, or putting the credit where the plugin does own
the text (a panel subtitle or a tag). Until one of those exists, `ASSETS.md` states which surface carries what rather than
repeating the claim.

**F34 — the catalogue builder promised `Retry-After` and only backed off exponentially (found and fixed 2026-12-02).**
`framework/src/catalogue.ts` opens with “(1 request/second, honour `Retry-After`, exponential backoff, a descriptive
User-Agent)”, and FX16's CI bullet repeats the promise. The limiter and the `User-Agent` were real; `withRetry` was not —
it slept `backoffMs * 2 ** attempt` and never looked at a response. So a store answering `429` with `Retry-After: 30` would
have been asked again in 500 ms, which is exactly the behaviour the sentence denies.

Fixed where the header exists: `providers/ambientcg/build.ts` reads `retry-after` on a non-2xx answer, attaches it to the
thrown error as `retryAfterMs` (capped at 60 s so a hostile value cannot stall the build), and `withRetry` waits that
number instead of the backoff, falling back to the backoff when there is none. `withRetry` also gained an injectable
`sleep` so the wait is provable without spending it: the new test asserts `[7]` for a `Retry-After: 0.007 s` error and
`[7, 500]` for a plain failure, and the plugin suite is **75 passed**.

The poly relay's own 429 path was unaffected (it answers the editor, not a builder). The remaining honesty note: nothing
here proves the store *sends* `Retry-After` — only that we now honour it when it does.

**F35 — `Import & paint` painted nothing once the selection was gone (observed 2026-12-02, fixed 2026-12-03).** Found while
writing FX16's clean-profile journey. The spec picked a face, opened the quick library, walked into `All sources`, opened a
card and pressed `Import & paint`; the import landed and the notice read “…as the active material”, but the surface still
showed the default `concrete`. Picking the same face again, with the detail panel already open, made the same button paint
(`painted=plugin-morematerials.ambientcg-materials-bricks001`).

**The cause is measurable, and it is not the shelf.** Probing the editor during the journey (2026-12-03) recorded every
write that cleared `selection`, with its stack: `picked=hit installed=hit approved=hit` and **one** clear, from a `keydown`
— `src/core/input.ts`'s Escape handler → `viewport.action` → `Editor.action` → the `if (action === "clear")` branch in
`src/editor/editor.ts`. Opening the shelf, installing from it and opening a card never touch `selection`; the journey's own
bare `Escape`, pressed with nothing open (the editor's Deselect), did. What F35 was really about still holds — the download
takes long enough that the aim can move on, so a paint that read `editor.selection` only at paint time had nothing to paint.
The product decision taken is F35's first option: the button paints the face the person picked.

Three changes, all scoped to `Import & paint`:

- **`Editor.lastSurfacePick`** (`src/editor/editor.ts`) records the hit in `select(hit)`. Every *deliberate* way of
dropping a surface clears it: `select(null)`, Escape's `action("clear")`, an object selection replacing the surface
(`clearSurfaceSelection`, the shared path behind `pickEntity`, `selectAllEntities`, and the group/decal/instance/subtree
selections) and `newWorld` with the document. Panel work leaves it alone, which is the point.
- **`applyImportedMaterial(editor, index, target = editor.selection)`** (`src/plugins/actions.ts`) takes the surface the
  caller's button is about, so a paint that runs after an await cannot arrive at a null. Both panels pass
  `props.editor.selection ?? props.editor.lastSurfacePick` when the button is pressed (`src/app/PluginPanel.tsx`,
  `src/app/PluginFederatedPanel.tsx`); the store's own **Apply** still reads the live selection only.

- **No paint after a deselect.** Escape with the viewport focused is a person saying “no surface”, so the remembered pick
goes with it, and the same happens when an object takes the surface's place. The journey dropped its own stray Escape for
exactly this reason: with nothing open, that keypress was the editor deselecting, not browsing.

**Verified (2026-12-03, after the tightening).** `tests/plugin-actions.test.ts` **16 passed**, including “paints the surface
captured before a slow import…” and “forgets the remembered pick when the surface is deselected or an object takes its
place” (both then assert `applyImportedMaterial` refuses). The journey presses `Import & paint` with the pick live, clears
`selection` right after the click, and raycasts the surface rather than trusting the notice — **1 passed, 59.7 s**,
`painted=plugin-morematerials.ambientcg-materials-bricks001`, `offlineAsks=0`. Both panels were re-run in
`tests/ambientcg-federation.spec.ts` (“measures clicks to a painted surface…”); its two-store branch now *requires* the
painted sentence instead of accepting “…as the active material”, and it passed — **1 passed, 1.6 min**,
`clicksOneStore=4 clicksTwoStores=5`. `tests/ambientcg-materials.spec.ts` **2 passed, 1.6 min**; `npm run typecheck` 0.

**Limits.** The remembered pick is a surface and a face, not a lock: an edit between the pick and the paint could land the
paint on whatever now occupies that cell (the editor's ordinary `paintHit` rules still refuse a non-solid cell, and Play
mode refuses with “Switch to Edit mode first.”). It is per document — `newWorld` clears it. The journey is flaky against the
live Poly Haven store: three of four runs in this pass saw its relay answer slower than the editor's 20-second request
budget on the *store's own* import step (after the F35 step had already passed), and the fourth was green. That is a latency
flake in the fixture path, not in the paint, and it is recorded rather than hidden.

**F36 — a Poly Haven texture is a set of maps and the import path carries one (measured 2026-12-03).** FX12 gave the
depot a second store that serves a texture's **colour map** and nothing else, so every Poly Haven brick, stone and
fabric arrives flat in a renderer that already knows what a normal map is. Read `GET /files/<id>` for
`church_bricks_02`, `red_brick`, `rock_wall_02` and `bricks_07` (`bricks_07` answers **404** — it is not a texture id):

| Id | Map keys | 1K jpg, bytes | 2K jpg, bytes |
| --- | --- | --- | --- |
| `church_bricks_02` | `diff_png`, `nor_gl`, `nor_dx`, `rough_ao`, `arm`, `AO`, `Rough`, `Displacement` (+`blend`, `gltf`, `mtlx`, which are not images) | diff 787,261 · nor_gl 924,550 · Rough 369,775 · AO 516,013 · arm 261,147 | diff 2,772,609 · nor_gl 3,391,297 |
| `red_brick` | `Diffuse`, `nor_gl`, `nor_dx`, `arm`, `AO`, `Rough`, `Displacement` — **no `rough_ao`** | diff 766,044 · nor_gl 1,052,038 · Rough 178,614 · AO 749,544 · arm 701,031 | diff 3,169,072 · nor_gl 4,327,452 |
| `rock_wall_02` | `Diffuse`, `nor_gl`, `nor_dx`, `rough_ao`, `arm`, `AO`, `Rough`, `Displacement` | diff 303,985 · nor_gl 198,730 · Rough 254,824 · AO 112,221 | diff 1,209,071 · nor_gl 760,923 |

Four consequences, all measured rather than assumed:

- **The set is not uniform.** F31's `diff_png`/`Diffuse` split has a second half: `rough_ao` exists on two of the three
  textures that load, `arm` on all three, and the separate `Rough` and `AO` maps on all three. The API documents **no
  channel order** for `rough_ao` or `arm`, so a pack can only be used after its bits are measured from a pixel; the
  unpacked maps are the ones a plan can build on today.
- **The normal map has two spellings and only one is right.** `nor_gl` is glTF/OpenGL (Y up), which is the tangent
  basis `src/renderer/materials.ts` draws with; `nor_dx` is DirectX and would bake the lighting upside down.
- **1K fits the per-image envelope; 2K sets do not.** The envelope is `PLUGIN_LIMITS_DEFAULTS.material.imageChars`
  (4,000,000 characters = 3,000,000 B of JPEG, `MATERIAL_TEXTURE_MAX_FILE_BYTES`). Every sampled 1K map is 112 KB–1.05 MB
  and fits. At 2K the colour map fits for `church_bricks_02` (2,772,609 B) and not for `red_brick` (3,169,072 B), and a
  **2K normal map fits nowhere** (3,391,297 and 4,327,452 B against `MAX_IMAGE_BYTES` 2,999,982).
- **A full set is most of the library.** Data-URL characters are `ceil(bytes/3)*4`, against `libraryChars` 4,500,000:
  `church_bricks_02` 1K is 2.28 M for colour + normal (51 %), 2.78 M with roughness (62 %), 3.46 M with AO (77 %);
  `red_brick` 1K is 3.66 M (81 %); `rock_wall_02` 1K is 1.16 M (26 %). Importing a set is not the same act as importing
  a texture, and no panel today shows the difference.

**Why the plugin cannot fix it alone.** The editor's material model has the slots — `TextureChannel` is
`albedo | normalMap | roughnessMap | metalnessMap | aoMap` (`src/renderer/materials.ts:11`) and the inspector imports a
normal map by hand (`src/app/MaterialInspector.tsx:221`) — but an **import** does not: `StoredImport`
(`src/editor/material-store.ts:65`) and `readImportRecord` (`:165`) carry `albedo` only, `importServiceMaterial`
(`src/plugins/actions.ts`) fetches exactly one file from the descriptor's single `download.path`, and
`PLUGIN_PANEL_ACTIONS` (`src/plugins/panels.ts:27`) is a closed three with no set among them. One stale bound sits in the
path as well: `MaterialStore.setTexture` refuses any URL over **1,200,000** characters (`material-store.ts:363`), which
is below the 4,000,000 envelope every other reader uses, so a 1K Poly Haven normal map (~1.23 M characters as a data URL)
could not be applied through `Editor.importMaterialTexture` even if it had been fetched.

The plan is [POLYHAVEN-ROADMAP.md](../POLYHAVEN-ROADMAP.md): PH02 is the editor work above, PH03–PH04 are the adapter
and panel for a set, and PH01 is this entry. **Limits:** three textures measured (plus one 404), not the catalogue; no
packed-map channel order is known; no timing was taken, so nothing here says what a four-map fetch costs a person.

**F37 — two more “CC0” libraries cannot be carried by a browser plugin, and the reason is access, not licence (measured 2026-12-03).** Probing candidates for a third store:

- **ShareTextures** (`sharetextures.com`, 1,700+ textures) calls its terms “Custom CC0” and bans, in as many words,
  “automated downloading or content scraping”, “hotlinking”, and “redistributing our download URLs …”, adding that assets
  may not be redistributed “in plugins or in collections”. A plugin that lists the catalogue, fetches the files through a
  relay and embeds them in a world does all of those. **Refused.**
- **FreePBR** (`freepbr.com`, 610 sets) is free for non-commercial use in games and asks that the file sets not be
  redistributed elsewhere — a relay and a stored import both redistribute. **Refused.**
- **texture.ninja** is genuinely CC0, but its textures are not seamless and the editor tiles every material 4× by default,
  so it would ship visible seams. Deferred for quality, not licence.

**F45 — ambientCG publishes a physical size, and the editor's whole-number `tileUnits` could not hold it (measured 2026-12-08; fixed 2026-12-09, F46).**
The long-standing note in F28/U9 said neither store publishes a size, so a per-asset tile would be invented. That is now
half wrong. **ambientCG's** v2 rows carry `dimensionX`/`dimensionY` in **centimetres** by default — no `include` needed —
and where a size is published it matches the asset page's “Dimensions” line: `Carpet016` 170 = “ca. 1.7 m × 1.7 m”, `Tiles105`
100 = “ca. 1 m × 1 m”, `RoofingTiles014A` 290 = “ca. 2.9 m × 2.9 m”, `Asphalt022` 185 = “ca. 1.85 m × 1.85 m”. A value of 0
means the store publishes none: **526 of 2,062** material rows carry a size. Its v3 rows — the ones the adapter pages for
search — carry no dimension at all (F46). **Poly Haven** publishes none either: its `dimensions` is pixels (`[2000,2000]`
against `max_resolution` `[8192,8192]`).

What stops a per-asset scale is the editor's **format**: `tileUnits` must be a whole number 1–64 in four places — descriptor
validation (`src/plugins/services.ts:70`, `:652–667`), the material store's reader (`src/editor/material-store.ts:169`, `:307`)
and the import (`src/plugins/actions.ts:601`). 1.7 m cannot be written down. Rounding was rejected: +18% on the common 1.7 m
asset is a scale nobody measured, which is the failure PH09 exists to prevent. **The fix is narrow and backward compatible:**
accept a fractional `tileUnits` (0.25–64, two decimals); whole numbers stay valid, so no stored material and no existing
descriptor changes meaning. **U11 shipped 2026-12-09 and PH09 closed with it** (F46): ambientCG's card now carries
`dimensionX / 100`, a `Carpet016` import stored 1.7, and a store that publishes no size keeps the descriptor's value.

**F46 — U11 shipped: `tileUnits` is a decimal, and ambientCG's measured size paints at its real scale (2026-12-09).**
One field wide and backward compatible: a tile size is a number **0.25–64 with two decimals**, and every whole number keeps
its exact meaning. The rule lives in one place, `src/world/tile-units.ts` (`isTileUnits`, `roundTileUnits`, `readTileUnits`),
and every gate calls it: a service descriptor and a card's own value (`src/plugins/services.ts`), a stored import read from
storage (`src/editor/material-store.ts`), the palette definition (`src/editor/user-materials.ts`), a world material and its
override (`src/world/material-asset.ts`), the inspector and upload inputs, and the remembered upload preset. The renderer
already divided by the value, so nothing downstream changed. In the depot, `tileUnitsOf` (`providers/ambientcg/adapter.ts`)
turns `dimensionX` centimetres into metres, `rawOf`/`cardOf` carry it, the generator writes `search.fields.tileUnits` into
every service descriptor, and the catalogue builder records it. **Evidence:** editor typecheck 0, **68 focused tests**, and
`plugin-asset-scale.spec.ts` **1 passed, 49.6 s** (`SCALE_EVIDENCE brick=4 plank=2 carpet=1.7 sizes=1k,2k huge=refused-8MB
rows=3`) — the carpet is stored at 1.7, not rounded to 2; depot typecheck 0 and **157 passed | 17 skipped**. **Limits:** v3's rows carry no physical
size at all (measured 2026-12-09), so the builder adds one cached pass over v2's `full_json` list: of 2,062 material rows,
**526** publish a non-zero size and **517** fall inside 0.25–64 m (the 9 under 25 cm are left out, never clamped). Both
snapshots were rebuilt on 2026-12-09, `catalogue:diff` showed 517 assets differ in `tileUnits`, and the lock was accepted
with `fixture-digests.mjs --update`. The relay merges the catalogue's scale into its **live detail** answer
(`relay/src/index.ts`), because the store's v3 detail has none and the panel opens detail before importing; search and
detail both answer `Carpet016` at 1.7 over HTTP. Every descriptor now maps the field, so all seven archives grew by 64 B
(ambientCG **11,489 B**, after the manifest began naming Penteract as the author and the store as the source) and `archives.lock.json` was accepted after the digest check. The full chain then passed 4 of 4
steps in 56 s, installing that archive in the real editor. A browser test then imported `Carpet016` through that archive, the real snapshot and
the relay's search → detail: `CARPET_SCALE name=Carpet 016 tileUnits=1.7` (**3 passed, 3.1 min** for the file, which also
keeps `Bricks113A` at 4 — it publishes no size — and eight refusal sentences). Poly Haven still publishes no physical size, and “ca.” is the store's own word, so the
number is the store's, not a survey.

**F47 — Pexels is built on the keyed model, and a missing key is a sentence (measured 2026-12-12, PH18).** The store's
code is complete: `providers/pexels/adapter.ts` reads `/v1/search` and `/v1/photos/{id}` with the key in an `Authorization`
header, serves `src.large2x` and draws the 350 px `src.medium`, and credits the photographer on every card;
`providers/pexels/relay.ts` reads `PEXELS_API_KEY` once and answers **503** with “Pexels needs a free API key and this relay
was started without one: set PEXELS_API_KEY on the relay and search again. Nothing was sent, so no quota was spent.” —
proved by `relay.test.ts` for search, detail and health, with no request made. 30 tests pass (5 live tests skip without a
key). The archive is **8,120 B**, 6 entries. **What is not measured:** any real answer from Pexels, because no key can be
issued; `fixtures/search-concrete.json` says so in its own `_note`, and `live.test.ts` turns each documented field into a
measured one on the first key.

**F44 — Pexels allows exactly what this depot does, and cannot issue a key (read 2026-12-08, PH18).** Pexels is the mirror image
of Unsplash (F43). No hotlinking rule applies, the Terms of Service §6 (2026-10-20) even call credit optional — “You do not
need to credit Pexels or the contributor of Content when you use it, but it is certainly appreciated” — and the help centre
**asks for the cache** a relay would keep: “Implement your own cache of responses from the Pexels API… 24 hours is a good
amount of time to cache responses for.” The API guidelines still ask for a link and “Photo by John Doe on Pexels”, which a
card can carry. So the bytes-and-cache shape is allowed, not tolerated. **The store is parked, not refused:** `pexels.com/api`
says twice, “New API key issuance is currently paused and cannot be requested.” Without a key the one import cannot be
measured, and an unmeasured import is not a tick. A person who already holds a key can close it; the other route is Pexels'
own email for plug-ins. **Limit:** every Pexels claim here is quoted from documentation, since nothing could be measured.

**F43 — Unsplash is refused for its image rule, not for its key (read 2026-12-08, PH19).** The depot's key model would have
passed: the API Guidelines say “Your application's `Access Key` and `Secret Key` must remain confidential. This may require
using a proxy if accessing the API client-side.”, and the Usage Guidelines ask for “a proxy that signs requests on behalf of
your users”. The image is the wall:

- **Technical guideline 1:** “All API uses must use the hotlinked image URLs returned by the API under the `photo.urls`
  properties. This applies to all uses of the image and not just search results.”
- **API Terms §6:** “you must directly use or embed the related image URLs returned by the API in your Developer Apps
  (generally referred to as “hotlinking”) … Failure to do any of the foregoing in this Section 6 will constitute a material
  breach of these API Terms.”

An import in this editor is a copy: the relay fetches the bytes, the editor writes them into the project, and the material is
drawn from that file with no reference to `images.unsplash.com`. A card image fetched through the relay is a URL that is not
the store's, which the same sentence covers. A compliant row would have to embed the returned URL directly and refuse to
import — a shelf whose one button cannot work, which is the Blendkit problem (F41) with better photographs. **Refused.**
A browse-only shape is not built: one shelf, one action. The refusal is a reading of published terms, not a verdict from
Unsplash, and a different shape could be asked about later.

**F42 — a shelf asks at most eight stores, and the ninth is named rather than lost (built 2026-12-08, PH21).** One search is one
request per store, so a ninth store is a ninth request on every page turn. The cap sits in the editor's federated broker
(`FEDERATION_LIMITS.maxSources`), not in a plugin, because that is where the requests are made. The first eight rows are asked
in shelf order; each store past them keeps its rail row with the label **not asked**, one sentence naming every skipped store,
and **Ask only <store>** to search it alone. A plain count would have been cheaper and worse: a store that quietly stops
answering looks broken. The default four — ambientCG, Poly Haven, 3DTextures.me, TextureCan — are chosen by declared filter
values, not by taste, and a fifth or sixth store still fits. **Limits:** nobody has timed a nine-store shelf, because the ninth
store is never asked; and this was proved by unit tests and typecheck, not by eye on a nine-store shelf.

**F41 — four more candidate stores are refused, and three of them fail before licence even matters (measured again 2026-12-08, PH20).** PH20 was written on a 2026-12-05 sketch; every claim below was re-probed today, and two of the four came out sharper than the sketch said.

- **Blendkit** — `api.blendkit.com`. The search works: `GET /api/v1/search?q=brick&limit=2` answers **301** to the same
  path with a trailing slash, then **200** `application/json`, `count: 10000`, and **15 results for `limit=2`** — the
  `limit` is ignored and the page weighs **255,714 B**. The rows are rich: `displayName`, `tags`, `license`, and four sizes of
  thumbnail (plus WebP variants), so cards would be easy. The import is not: one asset's own record carries exactly **two**
  files, `fileType: "blend"` and `fileType: "thumbnail"` — the payload is a Blender scene, not image maps, and its licence
  is `royalty_free`, not CC0. **Refused: a card without an import is a tease, and the editor imports images.**
- **textures.com** — `GET /api` answers **404** `text/html`, **44,294 B** of a Next.js app shell, not an API. The library is a
  subscription, so even a working endpoint would be behind an account per person. **Refused.**
- **OpenGameArt** — `GET /api/v1/assets` answers **404** `text/html`, **34,295 B**. There is no JSON API to read, and the
  40,000+ textures are CC0, CC-BY, CC-BY-SA and GPL mixed, so a single badge could not be honest. **Refused.**
- **Sketchfab** — `GET /v3/models/{id}/download` answers **401** `application/json` **58 B**: `{"detail":"Authentication credentials were not provided."}` — an end-user OAuth flow, which is model (b) plus a token dance this plan does not
  own. Its downloadable models also publish `archives` of `glb`, `gltf`, `source` and `usdz`: meshes, not maps. **Refused.**

**Verdict for all four: no adapter starts against a refused store**, and nothing in `providers/` names any of them. A refusal
is a snapshot: re-probe before refusing the same store again later. Named in the README's refusal list, so nobody re-adds one
believing “CC0” or “it has an API” was the whole story.

**F40 — a key travels in the relay, and a keyed store must say whose key it is (decided 2026-12-08, PH15).** Three of the
nine admissible stores are free but keyed — Pixabay (`400 “Invalid or missing API key”` without one), Pexels (`401`),
Unsplash (`401 “OAuth error: The access token is invalid”`). The editor cannot carry a key: a service descriptor refuses
`headers` and `credentials` **by name** (`src/plugins/services.ts:213`, `:218`, sentence at `:244` — “the editor always sends
one GET with no body, headers, credentials or referrer”), `fetcher.ts:392` says the same and `:607`–`:608` send
`credentials: "omit"` and `referrerPolicy: "no-referrer"`, and `manifest.settings` reaches `ctx.plugin.settings` only — not a
fetch.
**Model (a), chosen: the relay holds the key.** One environment read, in `framework/src/keys.ts` (`readApiKey`); a missing key
is a sentence naming the variable, thrown once at construction so no quota is spent on a request that cannot work; and the
store discloses the arrangement twice — a `disclosure` sentence appended to the service purpose the consent screen shows, and
a `tag` the relay draws on every card. **The cost:** the operator's free quota is every user's ceiling.
**Model (b), not built: a per-user key.** It needs three editor features this plan does not own — a *declared secret
setting*, a *declared header* (or a documented query-only key), and a way to keep the value out of the URL, the log and the
error text. **Upstream ask**, recorded here and dated: if the editor ever declares a secret setting that reaches a fetch, (b)
becomes the better model and PH17–PH19 should move to it; until then, shipping them on (a) is the only honest shape, and a
store must not be relayed on someone else's key without saying so.

**F39 — a CC0 texture store can be carried, but its sets are not all the same size (measured 2026-12-03).** TextureCan
(650 textures, CC0 1.0) is the first store this depot carries whose set is one zip, and three measurements shaped the
provider: its **search is the store's own** (`/search/{q}/{page}/`, 20 rows, three pages for `brick`), its **categories are
paths** (14 of them, of which the editor's 12-choice panel filter can offer 12), and its **1K archives vary by an order of
magnitude** — `paper_0037` is 634,565 B while texture 361's is 9,685 KB, over the 8 MB a set may weigh in one request. The
last one is a real refusal, not a bug: the relay refuses that texture's set with its own size in the sentence, and the same
texture can still be imported through its single colour map. A store's catalogue size is not a promise that every asset
fits.

**F38 — every other CC0 candidate publishes a zip, not images (measured 2026-12-03).** `TextureCan` (650+ sets) serves a
zip directly (`/downloads/{slug}/{slug}_{size}_{token}.zip`, 200 `application/zip`; `paper_0037` 1K is 634,565 B with 10
entries — colour 177,220 B, roughness 89,991 B, `normal_opengl`, `normal_directx`, AO, height, preview, two txt).
`cgbookcase` (582 sets) has predictable 1K **thumbnail** PNGs on its CDN but its full download sits behind a 5,323-byte
scripted page with no file URL in it. `3DTextures.me` (1,300+ sets, CC0) exposes no download link in a post page at all.
So a third store needs an **archive-aware import** — the capability `src/core/zip.ts` already gives the plugin packager —
before it needs an adapter. Plan: [POLYHAVEN-ROADMAP.md](../POLYHAVEN-ROADMAP.md) §3b, PH10–PH14.
