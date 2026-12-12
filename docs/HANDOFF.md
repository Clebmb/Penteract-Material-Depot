# Handoff

Where this project stands, for whoever picks it up next. Every claim below names the file or command that makes it true.

**Last updated:** 2026-12-12.

The Material Depot is the **official Penteract plugin** for material and sky sources. Its manifest now says so: the author
is **Penteract**, and each store is named on a `Sources:` line in the generated `NOTICE.txt`. `framework/src/generate.ts`
writes both, and the editor's packager prints the line (`src/plugins/package.ts`, additive: an older editor omits it). The
ambientCG archive is **11,489 B**, 9 entries, `d844f108baae…`; the Pexels archive is **8,120 B**, `ce28cb4c7891…`.

**2026-12-12 — Pexels built, both keyless relays pinned by tests, and the depot installed beside the two tool plugins.**
PH18's code is finished even though its key is not available: `providers/pexels/` has an adapter (search, one photo by id,
`src.large2x` file, `src.medium` card, photographer credited), a relay that reads `PEXELS_API_KEY` once, a packer, a
generated camera icon, a local shim, and 10 adapter tests; `providers/pexels/relay.test.ts` and a new
`providers/pixabay/relay.test.ts` prove the missing-key answer (503, one sentence naming the variable, nothing sent) for
search, detail and health — **30 passed, 5 skipped**. The archive is **8,120 B**, 6 entries, `ce28cb4c7891…`, and
`archives.lock.json` holds eight. PH07's code side is `tooling/deploy-check.mjs`: it exits 1 while any `.example` host
remains and prints the five steps and the four placeholder lines. **Installed proof:** `tests/material-depot-install.spec.ts`
installs the depot archive, Physics Playground and GMod Convergence into a clean profile, reloads, and reads the stored
packages back — `DEPOT_INSTALL before=0 after=3 reloaded=3 enabled=3 depotFiles=7 icon=1160B hosts=2` (**1 passed, 2.4 min**),
with `0 conflicts` on all three and the depot's PNG icon read out of the stored archive. Nothing committed yet.

Earlier, **2026-12-09**, after **U11 shipped and PH09 closed**: `tileUnits` is now a decimal 0.25–64 with two places
(`src/world/tile-units.ts` plus every gate — descriptor, card, stored import, palette, inspector, upload, preset, world
material), backward compatible, so a whole number keeps its meaning. ambientCG's card carries `dimensionX / 100`:
`Carpet016` 170 → **1.7**. Editor typecheck 0, **68 focused tests**, and `plugin-asset-scale.spec.ts` **1 passed, 49.6 s**
(`SCALE_EVIDENCE brick=4 plank=2 carpet=1.7 sizes=1k,2k huge=refused-8MB rows=3`); depot typecheck 0, **157 passed |
17 skipped**. Depot progress: **18 of 21** tasks done.

The committed snapshots were rebuilt the same day, because v3 carries no physical size. `catalogue:refresh` added one
cached pass over v2's `full_json` list: **526** of 2,062 material rows publish a size, **517** fall inside 0.25–64 m (9
under 25 cm are left out, never clamped), `catalogue/material.json` grew 1,891,701 → 2,029,061 B, `catalogue:diff` showed
**517 assets differ in `tileUnits`**, and the lock was accepted with `fixture-digests.mjs --update`. Driven through
`recordToRaw` → `createSnapshotSearch` → `cardOf`, the snapshot answers `Carpet016` at **1.7** (`Tiles105` 1, `Asphalt022`
1.85, `Fence008A` 1.9; a sky has none).

Next the archives were rebuilt: every descriptor maps `search.fields.tileUnits` and `detail.fields.tileUnits`, all seven
grew by 64 B (ambientCG **11,346 B**), and `archives.lock.json` was accepted after the check; the full chain is green —
**4 of 4 steps in 56 s**, including the install of that archive in the real editor (`ambientcg-plugin.spec.ts` 1 passed,
44.5 s, `requestsBeforeAllow=0 first=/v1/search`). `ambientcg-materials.spec.ts` also passed on the rebuilt relay
(**2 passed, 2.1 min**): detail → import → paint → offline reload for `Bricks113A`, which has no published size and still
imports at 4, so the only assets whose palette row changes are the 517 that publish one.

Then a test was added that closes the last link in a browser: `ambientcg-materials.spec.ts` installs the packed archive,
searches `carpet 016` through the real snapshot, opens detail, imports, and reads the palette row —
`CARPET_SCALE name=Carpet 016 tileUnits=1.7`; the whole file is **3 passed, 3.1 min** (the older journey, this one, and
eight refusals, library 20 → 20). A cold range over the 9.4 MB ZIP first broke the editor's 20 s host limit, so the suite
warms that asset before the browser starts, as it already did for `Bricks113A`. The relay's detail route first dropped the scale — its live v3 row has none and
the panel opens detail before importing — so `relay/src/index.ts` now merges the catalogue row's `tileUnits` into the live
detail answer. Over HTTP both routes answer `Carpet016` at 1.7.

Earlier, 2026-12-08, PH09 was **re-measured and re-worded**: the note that “neither store publishes a physical
size” is half wrong. **ambientCG publishes one on every search row** — `dimensionX`/`dimensionY` in centimetres, no `include`
needed, matching the site's “ca. X m” line six for six (`Carpet016` 170 = 1.7 m; `Tiles105` 100; `RoofingTiles014A` 290;
`Asphalt022` 185; `Snow006` 250; `Fence008A` 190). **Poly Haven publishes none** (`dimensions` is pixels). The blocker is now
`tileUnits` being a whole number 1–64 in four places, so 1.7 m has nowhere to go; rounding to 2 was rejected as invented. Fix
recorded as **F45**: fractional `tileUnits` (0.25–64), backward compatible, and an editor change rather than a depot one. No
code changed in either repository; docs only.

Earlier, 2026-12-08, after PH18 was **parked**: its terms check passed — no hotlinking rule, and Pexels' help centre asks
for the response cache a relay would keep (“24 hours is a good amount of time to cache responses for”) — but the page where a
key is requested now says, twice, “New API key issuance is currently paused and cannot be requested.” Nothing was built: an
unmeasured import is not a tick. Verdict in `docs/CAPABILITIES.md` **F44**, quotes in `docs/EVIDENCE.md`, table rows in the
roadmap and this file updated. Depot progress: **17 of 21** tasks done, PH17 built and waiting on a Pixabay key, PH18 parked on
Pexels' key desk, PH19 refused.

Earlier, 2026-12-08, after PH19 closed as a **refusal on Unsplash's own sentences**: the key would have been fine (its
guidelines ask for a proxy), but Technical guideline 1 requires “hotlinked image URLs … for all uses of the image and not just
search results”, and API Terms §6 calls a failure **a material breach** — an import stores bytes in the project and draws them
with no `images.unsplash.com` reference. Verdict in `docs/CAPABILITIES.md` **F43**, reasoning in `docs/EVIDENCE.md`, README
refusal list updated, and the table's Pexels/Unsplash row split in two. No code changed; `keys.ts`'s header now says two keyed
stores. Depot progress: **17 of 21** tasks done, PH17 built and waiting on a Pixabay key, PH18 open on a Pexels key.

Earlier, 2026-12-08, after PH21 closed: **the shelf asks at most eight stores, and the ninth is named.** The cap is in
the editor's broker (`FEDERATION_LIMITS.maxSources = 8`, `planFederatedSources`), a skipped store keeps its rail row with the
label **not asked** and one sentence naming every skipped store plus **Ask only <store>**, and the **default four** are
ambientCG, Poly Haven, 3DTextures.me and TextureCan — chosen by declared filter values (29, 14, 12, 11), with cgbookcase the
runner-up at 11. Proved by `tests/federation.test.ts` **14 passed** and `npm run typecheck` **0**; the rail row was not seen in
a browser, because no nine-store shelf exists here. Depot progress: **16 of 21** tasks done, PH17 built and waiting on a Pixabay
key, PH18 and PH19 open.

Earlier, 2026-12-08, after PH20 closed: **four more stores are refused, with today's responses quoted** — Blendkit
(200 JSON, 10,000 hits, but one asset is a `.blend` and a thumbnail, licence `royalty_free`), textures.com (`/api` 404 HTML,
44,294 B), OpenGameArt (`/api/v1/assets` 404 HTML, 34,295 B) and Sketchfab (download 401 `Authentication credentials were not
provided.`, and `glb`/`gltf` archives). Verdicts in `docs/CAPABILITIES.md` **F41**, listed in the README's refusal section,
reasoned in `docs/EVIDENCE.md`. **No code changed**, and `providers/` names none of them. Depot progress: **15 of 21** tasks
done, PH17 built and waiting on a Pixabay key, PH18, PH19 and PH21 open.

Earlier, 2026-12-08, after PH17 was built: Pixabay is the **seventh archive** (`10,140 B` `4e15fc4b1717…`) and the
first store that needs a key. The relay reads `PIXABAY_API_KEY` once and answers **503 with a sentence naming it** when it is
missing — measured by running the shim keyless and asking it for a search. The rest is unmeasured: **there is no Pixabay key
in this project**, so the `hits` shape, `per_page=24` and the file sizes are the store's documentation, and
`fixtures/search-concrete.json` is the one fixture in the depot that says so in its own `_note`. `PIXABAY_LIVE=1` plus a key
closes PH17; until then it stays open. Chain **4 of 4 in 61 s** with seven archives; suite green; nothing committed.

Earlier, 2026-12-08, after PH15 shipped: **the relay holds the key** for a keyed store (model a), and a keyed store
must say whose key it uses — a sentence on the consent screen and a tag on every card. `framework/src/keys.ts` is the one
environment read; a missing key is a sentence naming the variable, thrown before any request. Model (b), a per-user key,
needs a declared secret setting in the editor and is written down as an upstream ask (CAPABILITIES F40). Framework tests:
**32 passed** (`generate` 11, `keys` 4, `relay` 17), typecheck 0. PH17–PH19 are now unblocked for design but need a real key
to close; nothing is claimed about a keyed round trip until one is spent.

Earlier, 2026-12-08, after PH16 shipped: Openverse is the **sixth store**, and the first photo library — CC0 only,
one flat image per import, no maps. Two measured facts shaped it: anonymous `page_size` over **20** is a 401 (so one
24-row panel page is two API pages), and the full photo lives on the contributing site (`live.staticflickr.com`), so the
“start direct, no relay” plan half held: the search and the card image could be called directly, the bytes could not.
`npm run chain` now packs **six** archives and passed **4 of 4 steps in 51 s**
(`morematerials.openverse-0.2.0.penteract-plugin.zip` **10,930 B** `e7a0032dec9a…`; the other five kept their digests).
Depot suite **135 passed | 14 skipped**, typecheck 0. The editor journey `tests/openverse-plugin.spec.ts` passed in 38.4 s:
`OPENVERSE_PHOTO row=plugin-morematerials.openverse-materials-f1baf089-… rows=1 albedo=323619 maps=0 file=242697B
requests=1 blankCards=0` — the photo alone, one request, no console error, and the store's own credit on the card.
Evidence: `docs/EVIDENCE.md`, last section; access: [providers/openverse/fixtures/TRANSPORT.md](../providers/openverse/fixtures/TRANSPORT.md).

Earlier, 2026-12-08, after PH13 shipped: 3DTextures.me is the **fifth store**, and the first with **no archive at
all**. Its posts link a public Google Drive folder (`embeddedfolderview` → 5,458–7,992 B naming every map), so a set is one
file per map and the plugin uses PH03's `materialMaps` path — **no framework and no editor change**. `npm run chain` now
packs **five** archives and passed **4 of 4 steps in 91 s** (`morematerials.3dtextures-0.2.0.penteract-plugin.zip`
**22,429 B** `84aee5a409f0…` in `tooling/archives.lock.json`; the other four kept their digests). Depot suite
**121 passed | 11 skipped**, typecheck 0. The editor journey `tests/3dtextures-plugin.spec.ts` passed in 54.0 s:
`THREEDTEXTURES_SET row=plugin-morematerials.3dtextures-materials-24906 rows=1 albedo=1476454 normal=854558
roughness=252466 ao=830442 files=1107324+640901+189333+622813 requests=4` — four files, four maps, one palette row, no
console error. The limit worth knowing: those four data URLs are 3,413,920 characters, **76 % of the 4,500,000-character
material-library budget**, so one 1024×1024 set of this store nearly fills a plugin's library. Evidence: `docs/EVIDENCE.md`,
last section; access measurements: [providers/3dtextures/fixtures/TRANSPORT.md](../providers/3dtextures/fixtures/TRANSPORT.md).

Earlier, 2026-12-05, after PH12 entered the release chain: `npm run chain` packs **four** archives and passed
**4 of 4 steps in 84 s** (`morematerials.cgbookcase-0.2.0.penteract-plugin.zip` **96,981 B** `9ac81307cb77…`, in
`tooling/archives.lock.json`; the other three kept their digests). The depot suite is **107 passed | 7 skipped** and
typecheck is 0. The review that landed with it moved the PNG writer four `icon.ts` files each carried into
`framework/tooling/png.ts` — proven byte-identical by those unchanged digests — and deleted a duplicate `categoryValue`, a
dead field in `detailOf`'s tuple, `provider.json`'s unread `store` block and two dead branches. **PH12 is done**: the editor journey passed too — `tests/cgbookcase-plugin.spec.ts` in the editor repository installs the
archive in a clean profile, allows the host, searches, and imports Black Tiles 07 at 1K (`requests=1 archive=1341831B`,
`albedo=404034 normal=226054 roughness=909230 ao=184026`, 1 passed in 56.3 s). It needed one editor change and found one
limit: `readZipArchive` in `src/core/zip.ts` now reads a **streamed** entry (flag bit 3), because every entry of this
store's zips is written that way, and a 1K set like Birch Bark 01 (~5.6 M characters for four maps) exceeds the
4,500,000-character material-library budget and is refused — so the journey imports Black Tiles 07 (1.7 M). Evidence:
`docs/EVIDENCE.md`, last two sections; access measurements:
[providers/cgbookcase/fixtures/TRANSPORT.md](../providers/cgbookcase/fixtures/TRANSPORT.md).

Earlier, 2026-12-03, after PH11: TextureCan is the **third** provider and the first that ships a set as one
archive. `providers/texturecan/` (adapter, `unzip.ts`, `provider.json` with `materialArchive`, icon, package, relay, 8
offline tests, an opt-in live tripwire, LICENCE and README) is packed by `tooling/chain.mjs` as
`morematerials.texturecan-0.2.0.penteract-plugin.zip` (109,292 B) beside the other two. Its relay answers live: `set.zip`
634,565 B for `paper_0037`, `material.jpg` 177,220 B from that archive, and `tests/texturecan-archive-store.spec.ts`
imports that set in Chromium from **one** request (1 passed, 48.2 s, four maps on one row). That journey found an editor
bug worth naming: the panel's channel boxes came from `download.maps` only, so an archive store offered no maps. §3b of the
roadmap is where the store survey lives; it was re-measured 2026-12-05 and PH12/PH13 are no longer blocked on their
catalogues — only on their archive routes (see the survey section above).

## Store survey, 2026-12-05 (the next work is here)

Asked which other free libraries the depot can take, including free-API-key ones. Probed, not recalled:

| Store | Verdict | Task |
| --- | --- | --- |
| **cgbookcase** | **admitted and built**: keyless JSON catalogue (582 records) **and** the archive URL — `cgbookcase-volume.b-cdn.net/t/{t}` from the detail page's `t=`, gated only by `Referer: https://www.cgbookcase.com/`; `BirchBark01_1K.zip` **2,866,756 B**, 5 deflated maps | **PH12** adapter done (10 unit + 2 live tests, packed 96,981 B); chain + editor journey remain |
| **3DTextures.me** | **admitted and built**: keyless WordPress REST (`X-WP-Total: 1508`) **and** a keyless public **Drive folder** per post — `embeddedfolderview` names every map, `uc?export=download&id=` gives the bytes; `…/button-download-2/` turned out to be the button image's attachment page (301 to the post), not a route | **PH13 done** (14 unit + 4 live tests, packed 22,429 B, in the chain, editor journey passed) |
| **Pixabay** | **built**, on PH15's model (a): key in the relay, no CORS, plain-text 400 → sentence; the import is unmeasured without a key | **PH17 open on a key** |
| **Pexels** | **parked**: its terms pass (no hotlink rule, and a 24-hour response cache is *asked for*), but `pexels.com/api` says “New API key issuance is currently paused and cannot be requested.” No code is written, because an unmeasured import is not a tick | **PH18** (F44) |
| **Unsplash** | **refused**: the key model would have passed (the guidelines ask for a proxy), but Technical §1 and API Terms §6 require the hotlinked `photo.urls` URL for **every** use, and an import is a copy — “a material breach” | **PH19** (F43) |
| **Openverse** | **admitted and built**: keyless and CORS-open (`access-control-allow-origin: *`, 100/min + 1,000/day anon), `license=cc0` filter, 240 hits a query (a cap); `page_size` over 20 is a 401, and the full file is on the contributing site | **PH16 done** (14 unit + 3 live tests, packed 10,930 B, in the chain, editor journey passed) |
| **Pixabay / Pexels** | free keys only: 400 / 401 without one | **PH17–PH18**, behind **PH15** |
| Blendkit, textures.com, OpenGameArt, Sketchfab, Unsplash | refused, with the response or clause quoted | **PH20** and **PH19** |

The one design finding: the editor refuses `headers` and `credentials` in a service descriptor (`src/plugins/services.ts:244`)
and `manifest.settings` never reaches the fetcher, so **a key in plugin settings cannot work yet** — PH15 decides between a
relay-held key (works today) and a per-user key (an upstream editor ask). Evidence: `docs/EVIDENCE.md`, last section;
survey tables: `POLYHAVEN-ROADMAP.md` §3b–§3c.

## Done

| Area | State | Where it lives |
| --- | --- | --- |
| Framework | catalogue, relay routes (images, maps, `set.zip`), image/size checks, zip and generator; contract suite **102 tests** | `framework/`, `npm test` |
| Providers | ambientCG, Poly Haven, **TextureCan** (first archive store), **cgbookcase** (second), **3DTextures.me** (first map-only store whose bytes are a Drive folder) and **Openverse** (photo library, CC0 only); **six archives** packed by `npm run chain`, all six in `tooling/archives.lock.json` | `providers/`, `tooling/chain.mjs`, `tooling/archive-digests.mjs` |
| ambientCG store | adapter, catalogue builder, packer, 2047 materials + 440 skies snapshotted | `providers/ambientcg/`, `catalogue/` |
| Poly Haven store | adapter with a **live** search (ten-minute cache), materials only | `providers/polyhaven/` |
| Relay | one Cloudflare Worker, two declared hosts, 30 req/min, 256-entry reuse cache | `relay/src/index.ts`, `framework/src/relay.ts` |
| Install path | every archive built by the editor's packager; step 4 installs the ambientCG one through Discover (the others are packed and digest-checked, not installed) | `tooling/chain.mjs` steps 3–4 |
| Consent | per plugin, per host; three approvals for two stores (ambientCG declares two services) | `tests/material-depot-journey.spec.ts` |
| Federation | **All sources** fuses both stores (reciprocal rank fusion), per-store badges and translated facets | `tests/ambientcg-federation.spec.ts` |
| Provenance | host/URLs/title/format/size/SHA-256 digest persisted additively, validated on load, restored at boot | `src/plugins/actions.ts`, `src/editor/material-store.ts` |
| Verifier | re-fetches records, reports `ok`/`gone`/`changed:bytes`/`changed:image`/`http`/`unverifiable`, exits 1 on drift | `tools/verify.mjs`, `npm run verify` |
| CI | `chain` job (offline) + weekly `refresh` job (polite catalogue refresh, verifier, drift gate) | `.github/workflows/ci.yml` |
| Evidence | every task's numbers, commands and limits, in task order | `docs/EVIDENCE.md` |

Roadmap arithmetic: **FX01–FX16 are done — 16 of 16 tasks**, all six FX16 bullets included. See `ROADMAP.md` §FX16 for
each bullet's evidence, and the closing pass below.

Closing pass (2026-12-02): `tooling/chain.mjs` **4 of 4 steps in 53 s** (suite, drift, both packs, install of the archive
step 3 wrote), the FX16 journey re-run (**1 passed, 1.5 min**: a material from each store, a sky, painted, saved, offline
reload with `offlineAsks=0`), and one revoke (**2 passed, 2.5 min**: `FX15_MIDMERGE afterRevoke=ambient:24+poly:0`).

**Then F35 was fixed and tightened (2026-12-03, editor side).** `Import & paint` paints the face the person picked even when
the download outlives the aim: `Editor.lastSurfacePick` (`src/editor/editor.ts`) keeps the hit `select(hit)` was given,
`applyImportedMaterial(editor, index, target = editor.selection)` (`src/plugins/actions.ts`) takes the surface the button is
about, and both panels pass `selection ?? lastSurfacePick` (`src/app/PluginPanel.tsx`,
`src/app/PluginFederatedPanel.tsx`). The tightening pass measured the clear instead of assuming it: browsing never touches
`selection` (`picked=hit installed=hit approved=hit`); the one clear came from Escape → `Editor.action("clear")`, the
editor's Deselect. So the pick is now dropped by every deliberate deselect — `select(null)`, `action("clear")`, and an
object selection taking the surface's place — as well as by `newWorld`. **Green:** `tests/plugin-actions.test.ts` **16
passed**, `npm run typecheck` 0, the journey **1 passed, 59.7 s** (`painted=plugin-morematerials.ambientcg-materials-bricks001`,
`offlineAsks=0`), and `tests/ambientcg-federation.spec.ts -g "measures clicks"` **1 passed, 1.6 min** with its two-store
branch strengthened to require the painted sentence (`clicksOneStore=4 clicksTwoStores=5`). See `docs/CAPABILITIES.md` F35
for the measurement, the limits and the Poly Haven latency flake (3 of 4 journey runs, all after the F35 step passed).

## Next

Nothing in the roadmap is waiting. Two named items are open, and each is somebody's decision rather than a missing
implementation:

1. **Publish the relay (FX07).** Needs a Cloudflare account and the two real host names; then the fixture names in
   `provider.json` become the real ones and the browser suites can point at a public host.
2. **Poly Haven below the store line.** [POLYHAVEN-ROADMAP.md](../POLYHAVEN-ROADMAP.md) (2026-12-03) plans PH01–PH09:
   the store already ships (FX12), and what remains is a texture **set** per import (PH02, editor-side: `StoredImport`
   carries one image), the adapter and panel for it, a measured decision on skies, the credit surface (F33), FX07's
   publish, and a 0.2.0 release. Its measurement is in the file: four 1K maps are 3.46 M of the 4.5 M library, and a
   2K normal map is 4.33 MB against a 3,000,000 B envelope. **PH01 is done** (F36 in `docs/CAPABILITIES.md`, the README
   sentence, §PH01 of `docs/EVIDENCE.md`) and **PH02's editor half is done** (§PH02 there): a descriptor's `download.maps`,
   an import that fetches a set as one palette row, additive `StoredImport.maps`, budget counting, and
   `docs/PLUGIN-FORMAT.md` §7 — `npm run typecheck` 0 and **421 plugin tests** green in the editor tree. **PH03 is done**
   too (§PH03 there): `materialMaps`/`materialMap` on the adapter, `/v1/assets/{id}/map/{channel}` on the relay,
   `download.maps` from the generator, `pickMap` for `nor_gl`/`Rough`/`AO`, depot typecheck 0, **83 tests** and
   `npm run chain` **4/4 in 73 s** with both locks moved on purpose (+210 B). **PH04 is done** and **PH02 is accepted**
   (§PH04 there): the panel's **Extra maps** fieldset reaches Import, Import & paint and Import selected, and a browser run
   put **1,232,759 characters** of normal map on the **same** palette row as a 1,049,707-character colour map, fetched
   from `/v1/assets/church_bricks_02/map/normalMap` (`PH02_SET`, 1 passed, 58.9 s). Two limits are stated rather than
   hidden: the federated grid still imports colour-only, and nothing checked that the surface **looks** relieved.
   **PH05 is closed as option (a)** — the measured refusal, written into `providers/polyhaven/LICENCE.md` with the reason a
   relay-side downscaler is not taken (the relay never decodes an image) — and **PH06 is done**: `ProviderLicence.tag`
   rides on every card (`Poly Haven · CC0 1.0`, `ambientCG · CC0 1.0`), refused by the generator above 40 characters, with
   85 tests, `npm run chain` 4/4 in 49 s and a browser assertion behind it. The archives did not change size (11,218 /
   13,206 B): the credit lives in the relay, not the package. What is left is PH07 (publish, blocked on a Cloudflare
   account and two host names) and PH08 (0.2.0); PH09 closed on 2026-12-09 through U11's fractional `tileUnits`.

## Blocked, and honestly

- **FX07 publish.** The relay Worker, its config and its bundles exist (`relay/`, 159 KB gzipped after the 2026-12-09
  catalogue, two host names), but
  publishing needs a Cloudflare account and the two declared domains, which this environment does not have. Until then
  every host in `provider.json` is a fixture name (`*.penteract.example`) and the browser suites reach the relay through
  `relay/dev.mjs`.
- **Pack and install only run inside Penteract.** `.plugins/` is git-ignored in the editor's tree (`.gitignore` line 30),
  so this repository cannot ship the editor's packager or its Playwright specs. `tooling/chain.mjs` discovers the editor
  root and skips steps 3–4 with a stated reason when there is none — that is a documented boundary, not a defect.
- **A browser crash under load (environment).** The first pass at all twelve federation tests in one process reported
  `11 passed, 1 failed` with `browserContext.newPage: Target crashed`; the test passes on its own, so this is Chromium on
  this machine rather than plugin code. Recorded in `docs/EVIDENCE.md` as it happened, not smoothed over.

## Pinned build

The browser evidence in `docs/EVIDENCE.md` was produced against **`penteract-editor` 0.1.0** at editor commit **`17d97f4`**,
with the provenance changes to `src/plugins/actions.ts` and `src/editor/material-store.ts` present in the working tree
(they are not committed there yet — committing them is the editor owner's call). Node **22** is what CI uses; Node 20's
bundled npm 10.8 crashes on this lockfile (`Cannot read properties of undefined (reading 'edgesOut')`), so `npm ci` on
Node 22 is the supported path. Plugin repository: <https://github.com/Clebmb/Penteract-Material-Depot>, branch `main`.

## Running it

```
npm ci                       # Node 22
npm test                     # 80 contract tests, no network
npm run chain                # 4 steps; 3–4 need an editor above this directory
npm run fixtures             # drift gate (fixtures:update to accept a deliberate refresh)
npm run verify:demo          # real relay + real asset + verifier, needs network
```

Inside Penteract, from its root: `npx vitest run --root .plugins/AmbientCG` and
`npx playwright test tests/material-depot-journey.spec.ts`.
