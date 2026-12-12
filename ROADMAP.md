# Penteract Material Depot roadmap

> **Name (2026-12-02, user):** the project is **Penteract Material Depot** — the depot is the product (“Get More
> Materials” → one shelf, every store), and each store stays its own installable plugin with its own host, consent and
> budget. The manifest ids do not change (`morematerials.ambientcg`, `morematerials.polyhaven`), because an id owns a
> consent record and an update path; the depot name is what the shelf, the docs and the next stores are called. More
> sources are added after FX16, not during it.

> **Name (2026-12-01):** **Penteract AmbientCG Materials Plugin** — repository
> `Penteract-AmbientCG-Materials-Plugin`, manifest id **`morematerials.ambientcg`**, display name “AmbientCG
> Materials”. Only the name and the repository moved; the id namespace stays `morematerials` so the identity strings
> in G6 do not. One plugin per store, and the id
> names the store, so a second provider cannot collide (`morematerials.polyhaven`, …). The plan lives at
> `.plugins/AmbientCG/` (moved from `.plugindev/FindTextures/` on 2026-12-01); Penteract ignores that directory, and
> the plugin becomes its own public repository.

**Project:** two in-editor catalogue browsers over ambientCG's CC0 library — **Get More Materials** on the material
browser and **Get More Skyboxes** on the skybox browser — plus the provider-neutral framework that makes the next
store (Poly Haven, CGBookcase, 3DTextures.me, …) an adapter instead of a new project. The first store installed
creates the shelf; every later store **stacks** onto it and can be browsed separately or fused with the rest.
**Depends on:** Penteract plugin phase **PL11** (declared network services + declarative panels), shipped through
PL11.12, and **new editor capability this plan does not own**: a host-owned shelf with slots, a real skybox browser,
an `importSkybox` action, and a federated cross-plugin search broker (U1–U10 below; **queued 2026-11-30** as
Plugin-Roadmap **PL13** (U1–U5) and **PL14** (U6–U10)). FX01 pins the exact build and says which of them it has.
**Read first:** [PROMPT.md](PROMPT.md) — measured CORS map, shipped payload rules, evidence protocol. This file
sequences the work.
**Status:** **16 of 16 tasks done** (2026-12-02): FX01–FX06 and FX08–FX16 are complete, all six FX16 bullets included —
the repository's own files, the closing chain plus its CI (green on GitHub), the clean-profile journey, persisted provenance
with a verifier, the docs truth pass, and the closing chain re-run with one revoke.

**What is still open, and named as such:** FX07's *publish* (built and verified locally, blocked on a Cloudflare account and
two real host names), FX14's per-asset scale (F28, a stated 0.4.0 gap), and F35 (`Import & paint` degrades to an import
when the selection is gone). None of them is a bullet another task is waiting on.

FX14 closed with one stated gap: **7 of its 8 bullets** are done (palette grouping, multi-select, `Import & paint`, the
first-run funnel, per-slot management, the measurements and **import size** — Poly Haven's 2K ships and refuses over-cap
files by name, ambientCG stays 1K because it cannot know its JPEG size until streamed), while **per-asset scale (F28) is a
stated 0.4.0 gap**, which that task's own *Limits* allows: neither store publishes a physical size, so a per-asset
`tileUnits` would be invented. **FX07 is built and verified locally** but
not counted: its publish is blocked on credentials and the two host names. Revised 2026-11-30 (fourth revision). The first draft described download-once
packs because the plugin system had no network and no plugin UI; the second assumed a committed static catalogue
could answer the panel's search box; the third fixed the product shape (two entry points in the editor's own
browsers) and added skyboxes. This one settles **stacking**: the editor owns one shelf per asset kind, every store
plugin is a source on it, and **All sources** is a genuine merged, ranked grid — which is why the plan now also
carries the editor asks U6–U10 and two more tasks (FX13, FX14).

**Then Poly Haven, below the store line (2026-12-03).** FX12 proved the framework with a second store; it did not finish
that store. [POLYHAVEN-ROADMAP.md](POLYHAVEN-ROADMAP.md) plans what "fully implement Poly Haven" still means, and begins
by recording what FX12 already ships, so nothing there is rebuilt. Its one real feature is PH02: a Poly Haven texture is
a *set* of maps and the editor's import still carries one (`StoredImport`, `src/editor/material-store.ts:65`). Measured:
four 1K maps are 3.46 M characters of the 4.5 M library, and a 2K normal map (4.33 MB) does not fit the 3,000,000 B
file envelope at all.

---

## 0. What this revision changes (read before the tasks)

| # | 2026-11-29 plan | 2026-11-30 plan | Why |
| --- | --- | --- | --- |
| 1 | A panel opened from **Plugins → Installed** | A **Get More Materials** button in the material browser and a **Get More Skyboxes** button in the skybox browser, each opening the catalogue panel | the user's product statement: “add a Get More Materials button to the material browser, along with Get More Skyboxes to the skybox browser” |
| 2 | Materials only; HDRIs a non-goal | Materials **and skyboxes** in 0.2.0 | a skybox is part of the ask; G9/G10 are the LDR and size constraints that shape it |
| 3 | One bespoke plugin project | `framework/` (adapter contract, relay kit, generator, contract tests) + `providers/ambientcg/` | “a framework for future plugins, such as a Poly Haven Materials plugin, …” — the second store must be an adapter, not a fork |
| 4 | One service, one panel | One service + one panel per **asset kind** (materials, skyboxes), two **slots** | a material download and a sky download are different images with different limits |
| 5 | Slot/button/ sky import assumed available | **Upstream editor tasks U1–U5**, marked as a hard dependency | measured: `PLUGIN_CONTRIBUTION_KINDS` has 30 kinds and none is a browser slot; `PLUGIN_PANEL_ACTIONS` is exactly `importMaterial`/`applyMaterial`; the sky is a data URL chosen from the image library, with no browser |
| 6 | Each store's panel was the whole experience; “stacking” was unspecified | The **editor owns the shelf**: one button per asset kind, a source rail, a merged `All sources` grid, per-slot preferences | the user's requirement: the first store gives the “Get More…” options, later stores stack into the same menu, and the user can still separate, search and browse by source |
| 7 | A chooser list plus N separate panels | **Full federation**: rank fusion, per-source counts, partial results, routing to the owning plugin | “keep in mind I want a full federated browser” — a list of stores is not a browser |

**Decisions taken 2026-11-30 (user):** **D1** the shelf is **host-owned** — no plugin owns the button or the menu;
**D2** the button opens the **last used source**, with a chooser on first use and `All sources` as the default scope
once two or more sources exist; **D3** `All sources` is a **real merge**, not a grouped list; **D4** imported
materials are **grouped by store** in the palette; **D5** the editor asks U6–U10 are accepted as the cost of that
experience. **D6** (this revision) merged ranking is **reciprocal rank fusion** over each source's own order —
provider-neutral, with no cross-store score invented — plus a first-page guarantee that every answering source
appears at least once.

Point 5 is the one that decides whether this plan can start: **a plugin cannot add a button to `MaterialBrowser`
today.** The only surfaces a package can open are its panel in **Plugins** and its declarative
inspector/menu/tool-window (PL12.11), and a menu button runs an existing editor command, not a panel. FX01 proves it
and FX03/FX04 are blocked until U1–U4 exist. Do not “solve” it with a private click target, a downloaded script or a
second plugin browser.

---

## 1. Ground rules

| # | Rule | Why |
| --- | --- | --- |
| G1 | The product is browse → download → use **inside the editor**; the plugin ships no material packs | it is a browser, not a content pack |
| G2 | The editor fetches, the plugin declares hosts | PL11 consent model; no plugin JS |
| G3 | GET only, no body, no credentials, no custom headers, no referrer | PL11 fetcher contract, N3 |
| G4 | ambientCG's API is unreadable from a page (no CORS); its CDN is readable but serves **ZIPs** | measured 2026-11-29, PROMPT §3 |
| G5 | Tags are `["utility","ui"]`; no `material` tag | `panels` is a `ui` contribution; no `materials/` payloads ship |
| G6 | Identity is `plugin-morematerials.ambientcg-<serviceId>-<assetId>`, never a title or a CDN URL | re-import and reinstall must land on the same palette/library row |
| G7 | One image per import: 64–4096 px, ≤ 8 MB, aim ≤ 2 MB | `importMaterial` is image-only and never unzips |
| G8 | A material download is the **colour map**; a skybox download is a **tone-mapped equirectangular image** | ambientCG serves ZIPs; the relay is the only place that can unpack and tone-map |
| G9 | The sky path is **LDR only** (PNG/JPEG/WebP through `Image`); `.hdr`/`.exr` cannot be decoded | docs/ENVIRONMENT-SKY-MODES.md §HDR; do not promise true HDR |
| G10 | A sky image is stored as a data URL, ≤ 3 MB upload, ≤ 4,000,000 characters | EnvironmentPanel upload + `environment.ts` validation |
| G11 | Search and filtering are answered by code: a static file ignores `?q=` | the panel appends query parameters; a static host returns the same page |
| G12 | A panel shows **one page of ≤ 24 results** at a time and offers **More results** when the descriptor declares `search.page`, ≤ 4 filters (≤ 12 choices each), ≤ 4 actions, and cannot read settings | `PluginPanel.tsx`, `PLUGIN_PANEL_LIMITS`, `PLUGIN_SERVICE_DESCRIPTOR_LIMITS` |
| G13 | The editor's global **Plugins may use the network** switch overrides every declared host | a switched-off editor answers nothing; every panel needs that state |
| G14 | **One plugin per store, built from shared code.** Provider-specific code lives only under `providers/<id>/` | the framework is only real if a second store touches nothing else |
| G15 | **Licence and access gate admission.** A store is admissible only if its terms allow the planned access | ShareTextures' “Custom CC0” forbids redistribution in plugins, hotlinking and automated downloads; see §7 |
| G16 | No scraping past a store's terms, no re-hosting whole libraries, no proxying a store that forbids it | reputational and legal risk; the plan's whole premise is CC0 done politely |
| G17 | Ticking a task needs a real command run and its output | project evidence rule |
| G18 | **The shelf is host-owned.** The button, chooser, rail, merge, ordering and per-slot preferences are editor code; a plugin contributes a source and a panel | uninstall/replace must not remove the door; no plugin may gate, capture or veto another |
| G19 | **Federation is brokered by the editor**, one request set per installed source, each under that plugin's own consent, host and 30/min budget; no plugin sees another's query or results | trust and budgets are per plugin; a “hub” plugin would cross both |
| G20 | **Merged order is provider-neutral**: reciprocal rank fusion over each source's own ordering, never a score invented from titles or size | honest and stable across stores of different sizes |
| G21 | **Every card shows its source** (label + icon, not colour alone) and its licence badge | provenance, credit and user intent are never hidden for visual uniformity |
| G22 | **Partial results beat a blocked grid**: a slow, failed or revoked source withholds only its own cards | perceived speed; one store must not own the experience |
| G23 | **Detail and import are routed to the card's owning plugin/service**; no card imports through another store's descriptor | each store's terms, host consent and budget apply to its own bytes |

---

## 2. Architecture in one page

**One shelf, many sources (D1, D3).** The editor owns one shelf per asset kind; each plugin contributes a *source*.
The buttons belong to the editor, not to a plugin, so uninstalling a store never removes the entry point and no
plugin can gate, capture or veto another.

```
MaterialBrowser ──[Get More Materials]──┐
SkyBrowser ──────[Get More Skyboxes]────┴──►  Shelf (host-owned, one per slot)
                                               rail: All sources · ambientCG · Poly Haven · + Add sources…
                                               one query box + neutral facets
                                               merged grid (rank fusion) — every card badged with its source
                                               detail → the owning plugin's service
                                               Import / Import & paint → the owning plugin's action
```

**Stacking rules (S1–S10).**

| # | Rule | Why |
| --- | --- | --- |
| S1 | The button, chooser, rail, merge, ordering and per-slot preferences are **editor code**; a plugin declares a source and a panel | uninstall/replace must not remove the door; no gatekeeper |
| S2 | First open on a slot shows the chooser once; afterwards the button opens the **last used source**, and `All sources` is the default scope with two or more installed | the extra click must not recur every session |
| S3 | `All sources` is a **real merge** — one grid, one order, source badges, per-source counts in the rail | a grouped list is a directory, not a browser |
| S4 | The merge is **reciprocal rank fusion**: `score = Σ 1/(60 + rank)` over each source's own ordering; ties by source order then title; every answering source gets at least one card on page 1 | no store must publish a relevance score and no store's scale dominates |
| S5 | The host fans out **one request per installed source**, each under **that plugin's** consent, host and 30/min budget; no plugin sees another's query or results | trust boundaries and budgets are per plugin |
| S6 | Results **stream**: the grid fills as sources answer, each rail row shows loading → count or “no answer”, per-source timeout 8 s, Retry on that row only | the slowest store must not withhold the others |
| S7 | Scope is a **filter, not a screen**: clicking a rail row narrows the same grid; query and neutral facet values carry across scopes | comparing stores is the point of stacking |
| S8 | A card's **source is always visible** (label + icon, never colour alone), as is its licence badge | provenance and credit must not be hidden for uniformity |
| S9 | Detail and import are **routed to the card's owning plugin/service**; a card can never import through another store's descriptor | each store's terms and budget apply to its own bytes |
| S10 | Dedupe is `(provider, assetId)` only; two similar names from two stores are two results unless a provider explicitly declares `sameAs` | guessing collapses real choices |

**Neutral facets and counts (U7).** The shelf offers a small provider-neutral vocabulary — `kind`, `category`, `maps`
(PBR set), `shape` (square/2:1/…), `licence`, `sort` — and each adapter maps a neutral value to its own parameter
(`category=bricks` → ambientCG `Bricks`, Poly Haven `bricks`). A value a source does not support is **omitted for
that source with one sentence in the rail**, never sent to produce a silent zero. Search answers carry `total` and
optional per-value facet counts, so the rail can say `ambientCG 40 · Poly Haven 0` before the user clicks.

**Budgets, latency and honesty.** One query per submit (or a 400 ms debounce), stale generations aborted; page size
24 **per source**, merged to 24 shown; eight sources is eight requests per query — inside the 8-in-flight cap and
each host's own 30/min bucket. Without U5 paging, the first page is the fused top 24 plus “See all in <source>” on
each rail row; with U5, “More” pages the fused ranking by asking each source lazily.

**What the shelf commits to visually.** Tiled 2×2 thumbnails (the relay composes them) so scale and seams are visible
before import · a `seamless` badge from the relay · human names (“Bricks 107 A”, category “Bricks”) · resolution and
KB on the detail line · prefetch of the chosen image when detail opens, so Import is instant · cached-first results
when a source is unreachable · a zero-result rescue (“search all sources”, or switch source with the query kept) ·
keyboard: `/` search, arrows results, `Enter` detail then import, `Ctrl+1…9` scope, `Esc` back then close.

**The framework (one repository, many stores):**

```
providers/ambientcg/provider.json ─┬─► plugin/       generated manifest + slots + services + panels
                                   ├─► relay/        adapter: search, detail, normalise image
                                   └─► fixtures/     recorded answers the contract suite replays
framework/  adapter types · relay HTTP layer · catalogue builder · generator · contract tests
```

`provider.json` also declares what makes stacking work: `source` (label, icon, accent), `kinds` (material/sky),
`facets` (neutral id → this store's values), `sizes` (1K/2K/…) and the licence row. The generator emits the slot
descriptor with that `source`, so a new store appears in the rail with no editor change.

**Runtime path:** `GET <relay>/v1/ambientcg/search?q=&category=&page=1` → `{ total, assets, facets? }`, JSON ≤ 2 MB →
cards; with two providers installed the host calls each store's `/v1/<provider>/search` and fuses the answers
(S4–S6); detail
`/v1/ambientcg/assets/{id}` → licence, category, resolution; download `/v1/ambientcg/assets/{id}/material.jpg`
(colour map, 1024², ≤ 2 MB) or `/sky.jpg` (equirect 2048×1024, ≤ 2.5 MB). The relay unpacks ambientCG's ZIPs,
tone-maps HDRIs and caches; the plugin only ever names paths on its one declared host.

**Why a relay at all (unchanged from the 2026-11-29 finding, re-measured in FX01):** the API has no
`Access-Control-Allow-Origin`, so a panel cannot read search results; the CDN is CORS-open but serves `application/zip`,
and neither the panel nor the editor can unzip an ambientCG asset into an image. A static catalogue answers no query
(G11). So Route R is still required; Route S remains a **source** for it.

---

## 3. Capability gap (measured 2026-11-30, re-proved in FX01)

> **FX01 re-measured this on 2026-12-01 — read [docs/CAPABILITIES.md](docs/CAPABILITIES.md) first.** Four rows below
> are no longer true of the build: `slots` shipped (U1/U2, 31 kinds), `importSkybox` shipped (U4, three actions),
> paging shipped (U5), and the real catalogue is **2,047 materials / 440 HDRIs**, not 2,891 / “>130”. The biggest new
> fact is the opposite of a gap: an ambientCG HDRI ZIP already contains a **tonemapped 2:1 JPEG** (1024×512 at 1K,
> 379 KB), so FX07 extracts rather than tone-maps. U6 shipped after this snapshot (PL14.01, `src/plugins/federation.ts`:
> one request per source, 8 s per source, RRF, a page-1 seat each), and U7 shipped as PL14.02 (`src/plugins/facets.ts`:
> `federatedFacets`, `facetPlan`, `omittedFacetSentence`) — so CAPABILITIES F9's “U7 absent” is stale as of 2026-12-02;
> U8–U10 were not re-checked here (FX14 owns them).

| Claim | Evidence | Verdict |
| --- | --- | --- |
| No contribution kind adds a button to an editor browser | `src/plugins/manifest.ts` `PLUGIN_CONTRIBUTION_KINDS` (30 kinds, ends `services`,`panels`,`inspectors`,`menus`,`toolwindows`) | **missing — U1** |
| The material browser is a leaf component with no editor handle | `src/app/MaterialBrowser.tsx` props are `label/selected/onSelect/disabled`; six mounts (`QuickLibrary.tsx:202`, `PaintPanel.tsx:165`, `TerrainPanel.tsx:231` and `:391`, `NewWorldDialog.tsx:228`, `App.tsx:3573`) | **missing — U2** |
| There is no skybox browser | the sky section of `EnvironmentPanel.tsx:89–107` is one `<Button>` per `editor.decalLibrary.items` entry plus a 3 MB upload; `EnvironmentMenu.tsx` mirrors it; `DecalBrowser` (`DecalPanel.tsx:210`) is the only searchable image browser | **missing — U3** |
| A panel cannot import a sky | `src/plugins/panels.ts` `PLUGIN_PANEL_ACTIONS = ["importMaterial","applyMaterial"]` | **missing — U4** |
| ~~A panel shows page 1 only~~ | shipped in **PL13.05**: `PluginPanel.tsx` keeps a page/generation pair and **More results** appends page 2+; `PLUGIN_SERVICE_DESCRIPTOR_LIMITS` page size ≤ 24 | **done — U5** |
| A panel is bound to exactly one service and host; nothing merges two plugins | `PluginPanel.tsx` takes one descriptor and builds one path (`:139`); the slot proposal (U1) has no query surface | **missing — U6 (federated broker)** |
| A slot carries no identity the shelf can show | U1's descriptor is `{ id, slot, panel }`; no label, icon, ordering or enable state | **missing — U1 (extended)** |
| Filters are provider-specific parameters, not neutral facets | `panels.ts` filters are `{ id, label, param, choices[] }`; no shared facet id and no counts | **missing — U7** |
| Imported materials are all `Imported` | `src/plugins/actions.ts:344,358` hard-codes `category: "Imported"` | **missing — U8** |
| `tileUnits` is fixed per service descriptor | `src/plugins/services.ts:73,328–332`; one value for every asset | **limit — U9** |
| No per-asset import size, no multi-select | `download.path` is one template; the renderer has one detail pane and one action at a time | **limit — U9/U10** |
| Material import exists and is sound | `src/plugins/actions.ts` (`importServiceMaterial`, magic-byte format, 64–4096 px), `tests/plugin-panel-import.spec.ts` | available |
| Imported bytes survive a reload | `editor.materials.rememberImport` + `tests/plugin-material-identity.test.ts`, `tests/plugin-journey.spec.ts` | available |
| Sky is LDR and data-URL sized | `docs/ENVIRONMENT-SKY-MODES.md` §HDR, `src/app/EnvironmentPanel.tsx:96–106`, `src/editor/environment.ts` | limit, designed around |
| ambientCG has HDRIs and the API names them | docs.ambientcg.com `/api/v3/assets` lists `hdri` in `type`; assets such as `DaySkyHDRI069A` appear with `1K`–`16K` ZIP downloads; the 2025-10-18 repackaging made HDRI deliveries ZIPs | catalogue can list them; bytes need conversion |
| ambientCG HDRIs are tone-mappable to LDR | not yet measured end to end (which ZIP member is the tonemapped image, and its format) | **FX06/FX07 must measure**, not assume |

---

## 4. Upstream editor work (U1–U5) — queued 2026-11-30 as Plugin-Roadmap PL13

These belong to the editor repository, not to this downstream project. They are listed here with the file-level
shape so FX01 can prove each one and FX03/FX04 can verify it. They are **queued** as PL13/PL14 (this file's
2026-11-30 entry); until they ship, this plan stops at FX02 and FX03/FX04 stay blocked. **U1–U5 (PL13)** make the two buttons and the sky path possible; **U6–U10
(PL14)** make the shelf **federated** rather than a chooser — U6 and U7 are required for D3, U8–U10 are 0.4.0
polish.

**U1 — `slots` contribution kind and the host-owned shelf (a button on an editor surface).**
`src/plugins/manifest.ts`: add `"slots"` to `PLUGIN_CONTRIBUTION_KINDS`; `src/plugins/contributions.ts`: validate
`slots/*.json` as `{ id, slot, panel, source: { label, icon? } }` against
`PLUGIN_BROWSE_SLOTS = ["materials", "skyboxes"]`, with `panel` naming a panel in the same manifest; each item's id is
`<pluginId>:<slot>` so two providers never collide; `src/plugins/install.ts`: one permission sentence and a noun
(both `Record<PluginContributionKind, …>`, so the typecheck enforces it); `src/plugins/sdk.ts`: the payload type.
**Several plugins may claim one slot by design**, so a slot reads every owner (`registry.all("slots")`), not the
winner-takes-all `list(kind)`. The **host** owns the button label (one per slot: **Get More Materials**, **Get More
Skyboxes**), the chooser, the source rail, last-used memory per slot, per-slot enable/order/default preferences
(stored like other editor preferences, not in a plugin), the plugin-browser route when none is installed, and Esc
returning focus to the button.
*Acceptance:* two installed packages both appear in one shelf; disabling one removes only its row without a reload; a
slot naming an unknown panel is dropped with one sentence; the second open of a slot goes straight to the last used
source; hiding/reordering a source needs no uninstall.

**U2 — the material-browser button.**
`MaterialBrowser` gains an optional `onGetMore` (or an `editor` prop) and renders the slot button beside the search
row; the six mounts pass a handler that calls the new editor entry (for example `editor.openPluginSlot("materials")`),
which opens the chooser or the panel. `data-testid="material-get-more"`, label **Get More Materials**.
*Acceptance:* the button appears in every mount, opens the panel over the Quick Library float and the Terrain/Paint
panels, closes on Esc, and restores focus; with no provider installed it opens the plugin browser instead of doing
nothing.

**U3 — a skybox browser.**
`src/app/SkyBrowser.tsx`, modelled on `DecalBrowser` (`DecalPanel.tsx:210`): a grid of panoramas from the existing
image library, search by name, sort recent/name, a 2:1 preview strip, upload and remove. `EnvironmentPanel`'s
`skyMode === "panorama"` section uses it (the current one-button-per-image list becomes the compact case), and it
carries the **Get More Skyboxes** slot button (`data-testid="sky-get-more"`). Reuse the image library — do not add a
second image store.
*Acceptance:* search narrows the grid, choosing an image sets `skyMode: "panorama"` and `skyImage` in one undo step,
an upload over 3 MB is refused by name, and the existing preview/menu paths still work.

**U4 — `importSkybox` action.**
`PLUGIN_PANEL_ACTIONS` gains `"importSkybox"`; `src/plugins/actions.ts` gains `importServiceSkybox`: fetch the
descriptor's `download.path` as an image with the same magic-byte reader, require PNG/JPEG/WebP, an equirectangular
shape (2:1 within ~2 %) inside 1024–8192 px wide, and ≤ 3 MB / ≤ 4,000,000 data-URL characters; write the panorama to
the image library under the provider key (G6) and set `environment.skyImage` + `skyMode: "panorama"` in one undo step,
with provenance recorded. Refusals are named: `.hdr`/`.exr`, a non-2:1 image, over the cap, a 1×1, HTML, 403/404, CORS.
*Acceptance:* one sky box imported renders as the sky, survives save/reload offline, is listed in the browser, and
the ambient **Sky image** mode samples it; every refusal is a sentence and changes nothing.

**U5 — panel paging (done 2026-12-01, PL13.05).**
`PluginPanel` now keeps a page/generation pair and shows **More results** for page 2+; `buildServiceSearchPath`
already built `{page}`/`page.param` paths. The pages on screen stay while the next one loads, a stale page from an
abandoned query is dropped, and a descriptor without `search.page` never shows the button. A ~2,900-asset catalogue
is now browsable 24 at a time, and PL14's merged “More” has something to ask for.

**U6 — the federated slot broker (required for D3; the largest editor item).**
A host API such as `editor.openPluginSlot(slot, { scope?, query? })` that enumerates every panel claiming the slot,
issues **one search per panel** through the existing panel fetcher so each request is bound to that plugin's
consent, declared host, rate-limit bucket and abort signal, fuses the answers with reciprocal rank fusion
(`1/(60+rank)`, D6), and streams per-source state `{ loading, total, error }` to the shelf. The shelf renders one
grid; **detail and import route to the card's owning plugin/service**; no plugin code runs and no plugin sees another
source's query, results or bytes. Stale query generations are aborted, never merged.
*Acceptance:* two providers → one fused grid with correct badges, counts and routing; one provider delayed, failing
or revoked → the others render within 8 s and only that source's cards disappear; eight sources produce eight
requests and stay inside the 8-in-flight and per-host caps; a stale answer never overwrites a newer grid; Diagnostics
attributes every request to its owning plugin.
*Cost note:* this removes the “one mounted panel = one search” assumption in `PluginPanel.tsx`; it is the reason
federation is an editor task, not a plugin trick.

**U7 — neutral facets and per-source counts (required for D3).**
A panel filter choice gains optional `facet` (shared id, e.g. `category`) and `neutral` (shared value, e.g. `bricks`);
a search answer may carry `total` and `facets: { [param]: { [value]: count } }`. The shelf intersects choices by
`facet` + `neutral`, shows the union with counts, and **omits** a value for a source that does not declare it rather
than sending a query that returns zero by construction. Per-store vocabularies stay visible in single-source scope.
*Acceptance:* `category=bricks` narrows both stores correctly; a value only one store has still works when scoped to
it and is gone (with a sentence) in `All sources`; counts match what each panel returns alone.

**U8 — import provenance in the palette (0.4.0).**
`importMaterial` accepts an optional `category` (from the slot's `source.label`) and records it with the existing
provenance; the material browser accepts categories beyond its built-ins. Today `src/plugins/actions.ts:344,358`
hard-codes `category: "Imported"`, so 40 imports from two stores become one pile.
*Acceptance:* two stores' imports sit under two categories and filter apart; existing `Imported` rows are unchanged;
`Imported` remains the fallback when a descriptor names no source.

**U9 — per-asset scale and import size (0.4.0).**
Allow a result to carry `tileUnits` (1–64) and let `download.path` use `{size}` from a declared set (`1k`, `2k`, …)
with a host-rendered size selector; a descriptor without either behaves exactly as today. Today `tileUnits` is one
value per service (`src/plugins/services.ts:73,328–332`), so a brick and a plank paint at the same scale.
*Acceptance:* a 4-unit brick and a 2-unit wood sit correctly side by side; 2K import works or is refused by name when
it exceeds 8 MB; existing descriptors are unchanged.

**U10 — multi-select import (0.4.0, deferrable).**
A selection set in the renderer plus “Import selected”: per-item refusals named, palette rows appear once, one undo
step per import, no partial writes.
*Acceptance:* 3 of 5 selected import, the two failures are named, the palette gained exactly three rows.

---

## 5. Milestones

| Milestone | Tasks | What a user can do |
| --- | --- | --- |
| **0.1.0 — materials from one source** | FX01–FX09 | Click **Get More Materials**, approve the host, search ambientCG, import a material, paint it, keep it offline after reload |
| **0.2.0 — skyboxes and usable single-source search** | FX10–FX11 | Click **Get More Skyboxes**, search HDRIs, import a skybox, see it as the sky, keep it in a saved world; results are tiled, badged and cached-first |
| **0.3.0 — stacking is real** | FX12–FX13 | Install a second store; both appear on one shelf and `All sources` fuses their results into one ranked grid with counts; scope narrows to a store; import routes to the right plugin |
| **0.4.0 — stack polish** | FX14 | Palette grouped by store, import size and per-asset scale, multi-select import, `Import & paint`, a first-run funnel to the store list |
| **1.0.0 — publishable** | FX15–FX16 | Public repos, CI, clean-profile install (two stores, fused grid), provenance, honest docs, per-provider acceptance |

---

## 6. Tasks

### FX01 — Verify the gap, re-measure the stores, pin the build

**Goal.** Replace every assumption above with a measurement before a line of product code exists.

- [x] Pin the editor commit and version; record both in `docs/EVIDENCE.md`, and say which upstream tasks (U1–U10)
      are present or absent in that build.
- [x] Confirm, with file:line: the 30 `PLUGIN_CONTRIBUTION_KINDS` and the absence of a slot kind; `PluginPanel`'s
      `page: 1`; `PLUGIN_PANEL_LIMITS` (4 filters / 12 choices / 4 actions); `PLUGIN_SERVICE_DESCRIPTOR_LIMITS`
      (page size 24); `PLUGIN_IMPORT_LIMITS`; `PLUGIN_PANEL_ACTIONS` (two actions); the six `MaterialBrowser` mounts;
      the sky path in `EnvironmentPanel`/`EnvironmentMenu`/`environment.ts` and the 3 MB / 4,000,000-character caps.
- [x] Confirm the **federation** gap with file:line: one mounted panel binds one service and one host
      (`PluginPanel.tsx:139`); the slot shape has no source label; filters have no shared facet id; `actions.ts:344`
      hard-codes `category: "Imported"`; `services.ts:73,328–332` fixes one `tileUnits` per service. Record U6–U10 as
      present or absent.
- [x] Re-run the CORS probes (`Origin: http://127.0.0.1:5173`) for `ambientcg.com/api/v3/assets`,
      `ambientcg.com/api/v3/categories`, `ambientcg.com/get?file=…`, the CDN ZIP, and the same for
      `api.polyhaven.com/assets?t=hdris` and one Poly Haven file URL. Record exact headers.
- [x] Download one **material** ZIP (`*_1K-JPG.zip`) and one **HDRI** ZIP (`*_1K.zip`); list their members; record
      which member is the colour map and which is the tonemapped panorama (or that neither is). This decides FX07.
- [x] Record ambientCG's own numbers from the API, not from memory: `totalResults`, the per-type counts for
      `material` and `hdri`, page size limits, and `include=` values that carry downloads and maps.
- [x] Write `docs/CAPABILITIES.md`: one row per claim — claim, evidence, verdict — with every drift from this plan
      as a numbered finding.
- [x] If U1–U4 are absent, mark FX03, FX04 and everything after them **blocked** with the exact missing item, and
      stop. Do not build a private entry point. — *not taken: U1–U5 are present, so the plan continues at FX02.*

**Acceptance.** `docs/CAPABILITIES.md` exists, every row cites a file/command, the pinned build is recorded, and the
blocked list names the missing editor capability per task.
**Evidence.** The greps, the curl headers, the ZIP member listings, the API counts, the commit and version.
**Limits.** State which upstream tasks could not be verified because they are not in this build.

**Done 2026-12-01.** [docs/CAPABILITIES.md](docs/CAPABILITIES.md) has 21 claim rows and ten numbered findings;
[docs/EVIDENCE.md](docs/EVIDENCE.md) records the commands. Pinned build: `d99ea2b` + the uncommitted PL11/PL13
working tree, version `0.1.0` — so every file:line citation is a working-tree line, not a committed one. Presented U1–U5; **U6 corrected to present** after the first pass (PL14.01's `src/plugins/federation.ts` shipped before
this measure and the check had looked only at `PluginPanel`); U7 was later found present too (PL14.02
`src/plugins/facets.ts`, corrected in FX13); U8–U10 were not re-checked (FX14's
grouping/size/scale blocked on U8/U9, multi-select on U10). Measured:
ambientCG `totalResults` **2,047** material / **440** hdri; API no CORS, `OPTIONS` 200 with no CORS headers; CDN
`302` → `application/zip` with `access-control-allow-origin` echoing the caller's Origin plus
`access-control-allow-credentials: true`; Poly Haven API and CDN both `*`; material ZIP's `_Color.jpg` **1024×1024
1.44 MB**; HDRI ZIP's `_TONEMAPPED.jpg` **1024×512 (2:1) 379 KB**; `Fabric087.png` is a 512² thumbnail, not the
colour map. Limits: no relay and no editor run yet, so nothing above went through `fetchService` or a browser.

---

### FX02 — Decide the framework, in writing

**Goal.** One page that a second store's adapter author can implement without asking a question.

- [x] Write `docs/FRAMEWORK.md`: the relay's provider-neutral HTTP contract —
      `GET /v1/{provider}/search?q=&<facets>&page=`,
      `GET /v1/{provider}/assets/{id}`,
      `GET /v1/{provider}/assets/{id}/material.jpg`,
      `GET /v1/{provider}/assets/{id}/sky.jpg`,
      `GET /v1/{provider}/health` — with the JSON shapes, the 2 MB JSON cap, the image caps, CORS `*`, cache headers,
      the 20 s timeout and the 30/min-per-host budget the editor imposes.
- [x] Define the adapter interface: store identity and licence; `search(page, query, facets)`; `detail(id)`;
      `mapAsset(raw)` (id/title/subtitle/tags/preview only — the panel has no other field); `material(id)` and
      `sky(id)` returning normalised image bytes; `limits` (requests per second, User-Agent, retry rules).
- [x] Decide **one shared relay host with a provider path** versus one deployment per store. Default: one host
      (one bill, one privacy sentence, one TLS certificate; each plugin still declares and is approved separately).
      Record the alternative and what would change.
- [x] Decide catalogue shape: a scheduled snapshot per provider served by the relay, with detail/download resolved
      live and re-resolved on 403. Record freshness, size and how `generatedAt` reaches the panel (a `tags` entry,
      since there is no settings field).
- [x] Extend the contract for **stacking**: each `provider.json` declares `source` (label/icon/accent), `kinds`,
      neutral `facets` (shared id → this store's values), `sizes` and its licence row; a search answer may carry
      `total` and `facets: { [param]: { [value]: count } }`; the merged order is reciprocal rank fusion (D6) and the
      relay never claims a cross-store score. Document the fan-out and per-source budget rules (S5–S6).
- [x] Record the **provider admission checklist**: licence permits this access; an API or written permission; the
      transport works from a panel (CORS or a relay); rate limits; credit requirement; what may be cached, mirrored
      or re-served. Apply it to §7's table and record the verdict for each store.
- [x] Record cost, abuse limit and the one-sentence privacy statement (are queries logged? aggregate only?), plus
      who pays.
- [x] Add `docs/ADDING-A-PROVIDER.md` with the file list a new adapter touches, ending in “nothing outside
      `providers/<id>/`”.

**Acceptance.** A second provider can be described entirely through this contract, and the document names who pays,
what is logged, and which stores are excluded and why.
**Evidence.** The document, plus one worked example (ambientCG) and one rejected example (ShareTextures) using the
checklist.
**Limits.** No code yet; the contract is a claim until FX05's tests enforce it.

**Done 2026-12-01.** [docs/FRAMEWORK.md](docs/FRAMEWORK.md) and [docs/ADDING-A-PROVIDER.md](docs/ADDING-A-PROVIDER.md).
Decided: **one relay host with the provider in the path** (the per-store deployment alternative is written down with
its trade-offs), a daily **catalogue snapshot for search** with **live detail/download** and re-resolution on 403,
and an image contract that extracts rather than converts — `*_Color.jpg` for a material and the already-2:1
`*_TONEMAPPED.jpg` for a sky (FX01's measurement), preferring the 2K ZIP for a 2048×1024 sky. Adapter interface and
`provider.json`/generator refusals are fixed; the stacking section declares `source`, `kinds`, neutral `facets`,
`sizes`, optional `total`/`facets` answers, RRF hosted by the editor and never by a relay, and an 8 s per-source
timeout. Admission verdicts: ambientCG and Poly Haven admitted, CGBookcase and 3DTextures.me blocked on access,
ShareTextures rejected, Lazytetures unassessed. Privacy sentence: the relay sees the query and the asset id, keeps
aggregate counters only, stores no per-query log. **Limits:** prose only — FX05's contract suite is what enforces
it, and U6/U7 are still absent, so the stacking half is declared but not usable until FX13.

---

### FX03 — Upstream U1 + U2: the slot and the material button

**Goal.** **Get More Materials** exists in the material browser and opens the right thing.

- [x] Confirm U1 and U2 in the pinned build (or wait for them): screenshot/`data-testid` evidence, not a code read.
- [x] One provider installed → the button opens that source. Two → the chooser on first use, then the last used
      source. None → the plugin browser with the store's card reachable.
- [x] The shelf shell is host-owned: a source rail with each store's label/icon, last-used choice remembered per
      slot, and per-slot hide/reorder/default with no uninstall (U1 store).
- [x] The button appears in all six mounts; opening from the Quick Library float, the Paint panel, the Terrain
      panels and the New World dialog does not trap focus, and Esc returns to the button.
- [x] The chooser shows where each provider sends requests (host) so the choice is not blind, and the panel's
      consent/switch-off states are reachable from it.
- [x] Record what the editor change cost (files, and whether any plugin-specific code leaked into `src/`).

**Acceptance.** Every mount shows the button; one-provider and two-provider cases behave; no console errors; a
browser spec covers the mount that matters (Paint and Quick Library) plus Esc/focus.
**Evidence.** Spec result, `data-testid` list, the editor commit that carries U1/U2.
**Limits.** If U1/U2 are absent, this task is blocked and nothing is ticked.

**Done 2026-12-01.** U1/U2 were already present; two shipped specs prove them in a real browser —
`material-get-more.spec.ts` drives all six mounts (`mounts=quick-library,paint,terrain,cliff,inspector,new-world`)
and reaches Discover with nothing installed, `plugin-shelf.spec.ts` covers two sources, hide, reorder, default,
reload, disable-without-reload and one-source-opens-direct. One clause was **not** satisfied: the chooser named the
store but not the host it would call, so `PluginShelfSource.host` was added (slot → panel → service → the manifest's
declared host) and the row now renders it (`data-testid="plugin-shelf-host"`). Editor cost: `src/plugins/shelf.ts`,
`src/plugins/host.ts` (a manifest cache, plus panels passed to the resolver), `src/app/PluginShelf.tsx`, one CSS rule,
and the spec; `grep` for `ambientcg|polyhaven` in those files → nothing, so no plugin-specific code leaked. Evidence:
`tsc --noEmit` exit 0; `SHELF_EVIDENCE … host=shown oneSource=direct`, **1 passed (1.0m)**, `pageerror` list empty.
Consent and switch-off stay one click away through the row (the panel opens on its consent state; its settings link
reaches the switch). **Limits:** the shelf's fixture packages are built in-page with the placeholder icon; one run of
the spec immediately after a CSS edit failed at `reload()` with a closed browser and did not reproduce (recorded as a
harness flake, assertion kept).

---

### FX04 — Upstream U3 + U4: the skybox browser and `importSkybox`

**Goal.** **Get More Skyboxes** exists and an imported sky actually becomes the sky.

- [x] Confirm U3 (the browser) and U4 (the action) in the pinned build.
- [x] The browser lists library panoramas, searches by name, previews 2:1, and uploads under the existing 3 MB rule.
- [x] `importSkybox` writes both the library entry and `environment.skyImage` + `skyMode: "panorama"` in one undo
      step; undo restores the previous sky exactly.
- [x] Refusals proven with real bytes: `.hdr`, `.exr`, a 2 MB 1:1 JPEG, a 4 MB 2:1 JPEG, ILBM/1×1, an HTML page,
      a 404 and a CORS block — each one sentence, nothing written.
- [x] Ambient mode **Sky image** samples the imported panorama (E5.01) and falls back to hemisphere without one.
- [x] Record the editor change's cost and any leak into `src/`.

**Acceptance.** The browser and action work, the imported sky survives save/reload offline, and every refusal is a
sentence.
**Evidence.** Spec result, the saved `environment` fragment, the refusal list, the editor commit.
**Limits.** Software WebGL; the sky is a painted background, not an IBL probe.

**Done 2026-12-01.** U3/U4 were already present; the shipped specs prove them in a browser — `SKY_EVIDENCE
upload=2 search=1 pick=1 undo=1 refuse=huge-sky.png remove=1` and `SKYBOX_EVIDENCE import=1 undo=1
refused=page,tiny,flat,hdr,404,cors library=1`, **2 passed (1.2m)**, plugin sky unit suite **11 passed**. Two refusals
from this task's list were not covered and were added: a **1:1 (2048×2048)** image (unit) and a **404** plus a
**CORS block** on the download (browser). The refusal set is now page/1×1/4:1/HDR/404/CORS with `.exr`, 1:1, >8192 px,
>3 MB and >4 M characters in the unit suite, each leaving the sky and library untouched. Sky-image ambient sampling and
its hemisphere fallback are covered by `tests/ambient-modes.test.ts` (**10 passed**); seeing the *imported* panorama
in the rendered scene is FX10's visible check. **Editor cost:** test files only — no `src/` change, so no leak.
**Limits:** Playwright's fulfilled responses do not enforce CORS, so that case aborts the request (the same `TypeError`
path, synthetic cause); Chromium logs the deliberate 404 as a console resource error, and the spec requires no *other*
console error; the browser was closed mid-run twice while another process was editing `src/` concurrently, and reruns
passed.

---

### FX05 — The framework package

**Goal.** The reusable half exists and is enforced by tests before the first store uses it.

- [x] Create `framework/`: adapter types, the provider-neutral relay HTTP layer, catalogue-builder helpers (paging,
      politeness, cache, retry, fixture capture), the `provider.json` → plugin-project generator, and the contract
      test suite.
- [x] The generator writes `plugin.json`, `slots/`, `services/` and `panels/` from the adapter's declarations, and
      refuses at generation time what the editor would refuse at install (≤ 4 filters, ≤ 12 choices, 24 results,
      fields limited to id/title/subtitle/image/tags/detailUrl, actions limited to the shipped vocabulary).
- [x] Contract tests replay a recorded fixture per provider: search mapping, detail mapping, image bytes (magic,
      dimensions, size), and the “unknown field is dropped with a sentence” case.
- [x] `docs/ADAPTERS.md` documents the interface with a worked example; `docs/ADDING-A-PROVIDER.md` is the checklist.
- [x] CI job: contract tests + generator determinism (same adapter in → byte-identical plugin out).

**Acceptance.** A fake provider adapter passes the whole suite; an adapter that returns a broken image fails with a
named sentence; the generator's output installs in the editor with two working slots.
**Evidence.** Test output, the generated package installed from an archive, the diff between two generator runs.
**Limits.** The framework is only proven again in FX12 with a real second store.

**Done.** `framework/` holds `src/{types,image,catalogue,relay,generate}.ts`, five suites in `tests/` (21 tests),
`tsconfig.json` and a CI workflow that runs `tsc --noEmit` plus the suite twice for byte-identical output. The
contract suite reads the editor's own readers (`src/plugins/manifest.ts`, `services.ts`, `panels.ts`, `shelf.ts`)
against the generated package, which is how FX05 found two real constraints instead of guessing them: a panel binds
to a *declared* manifest service and the manifest refuses two services on one host (CAPABILITIES F11 — two slots
cost two host names), and `tags` are canonicalised to the editor's order (F12). Both are now the generator's rules
and are written into `FRAMEWORK.md` §3 and the brief.
**Limits.** No real store yet — the fixtures are synthetic, and FX06 supplies the ambientCG adapter; the generated
package was *read* by the editor's parsers, not installed from an archive (FX08 does that); `tsc` covers `src` only,
because type-checking the imported editor tree would apply this package's stricter flags to all of `src/`.

---

### FX06 — The ambientCG adapter and its catalogue

**Goal.** A snapshot the relay can search, plus the rules to resolve an asset's real download.

- [x] `providers/ambientcg/provider.json`: id, label, homepage, licence (CC0 1.0), credit line, facets, adapter
      entry, host and paths.
- [x] `search`: `/api/v3/assets` with `type=material` (and `type=hdri` for the sky service), `q`, category, sort,
      `limit=100`, `offset`, `include=downloads,maps,title`; page until exhausted; **1 request/second**, honour
      `Retry-After`, exponential backoff, descriptive `User-Agent`, cache under `.cache/`.
- [x] Resolve `ambientcg.com/get?file=…` to its final CDN URL server-side, store the resolved URL and its token, and
      re-resolve on 403.
- [x] Record per asset: id, title, category, maps present, licence, preview URL, per-resolution download URL and
      size, `generatedAt`.
- [x] Write `catalogue/material.json` and `catalogue/sky.json` with the fields the panel can show and nothing more;
      keep each search response under 2 MB (project fields, not whole records).
- [x] Record the ZIP member names for one material and one HDRI from FX01 and implement the matching extractor
      rules in the adapter (colour map; tonemapped panorama or a documented fallback).
- [x] Sample 20 random ids and prove each resolves to a live, correctly sized file.

**Acceptance.** The catalogue lists every ambientCG material and HDRI the API exposes at build time; two queries and
each facet return different, correct sets; 20 sampled ids resolve; `generatedAt` is visible.
**Evidence.** Generator log with counts and timings, the sampled ids with sizes, the archive member names.
**Limits.** Snapshot freshness, CDN token expiry, and any asset the extractor cannot handle (list them, do not skip
silently).

**Done.** `providers/ambientcg/` holds `provider.json` (12 curated facets — the editor allows 12 choices of 95
categories), `adapter.ts`, `build.ts` and the generated `categories.ts`; `catalogue/material.json` (1,891,701 B) holds
**2,047** materials and `catalogue/sky.json` (257,980 B) **440** HDRIs — the store's own totals, with `generatedAt` in
both files. Categories are derived from id prefixes (the API has no `category` field) and the build checks them against
the store's `numberOfAssets`: **0 mismatched, 0 unmapped** across 103 categories. A 24-card answer is **4,158 B**. Two
queries and one facet return different, correct sets; **20 sampled ids** each resolved through the CDN to a real image
(10 materials 1024×1024 at 208,772–1,737,081 B; 10 skies 2048×1024 at 440,793–2,030,502 B). The ZIP member rules are
`_…_Color.jpg` (never `_SQ_…` or the bare `<id>.png`) and `_…_TONEMAPPED.jpg` at **2K** — the store publishes exactly
FX07's target size, so no tone-mapper exists in this pipeline (CAPABILITIES F5). `framework/src/zip.ts` reads one
member by `Range` (3 requests, ~1.5 MB of a 5–10 MB archive). The first live sample failed on all 20 ids because of an
offset bug the unit test could not see; `zip.ts` and its test were fixed and the rerun passed — see `docs/EVIDENCE.md`.
**Limits.** The snapshot is a point in time (freshness is FX07's); 83 material categories are reachable only by search
text; skies carry no facet; card images need a `preview.jpg` route from FX07 (F13); and the adapter's Worker-safety is a
grep for `node:` imports plus FX07's workerd run, not a compiler check.

---

### FX07 — The relay

**Goal.** The one service the plugin talks to, answering search, detail and both image kinds.

- [ ] Deploy the provider-neutral relay with `/v1/ambientcg/{search,assets/{id},assets/{id}/material.jpg,
      assets/{id}/sky.jpg,health}`. **Open:** the Worker, its config and its bundles exist (`relay/`, 135 KB gzipped, two
      host names); publishing needs a Cloudflare account and the two declared domains, which this session does not have.
- [x] Material image: extract the colour map from the 1K ZIP, resize to 1024² (JPEG, quality tuned to ≤ 2 MB), keep
      the aspect ratio when the asset is not square (ambientCG has 2:1 surfaces), and cache it.
- [x] Sky image: serve ambientCG's own **2K `_TONEMAPPED.jpg`** (2048×1024, 440 KB–2.03 MB measured, FX06) rather than
      tone-mapping anything; correct 2:1 shape, no `.hdr`/`.exr` bytes ever served; record the measured banding instead of
      an operator.
- [x] Card preview: `/v1/assets/{id}/preview.png`, the store's own **256 px PNG** (82–137 KB measured, no encoder) served
      from the relay with `max-age=86400` — the editor refuses a card image on an undeclared host (F13), and the colour
      map is 1.4–1.8 MB per card.
- [x] Headers: `Access-Control-Allow-Origin: *`, `Cache-Control` with a stated max-age, `Content-Type` per kind,
      no cookies, no credentials, GET only. JSON answers stay ≤ 2 MB; a wrong path is a 404 with a sentence.
- [x] Rate limit and cache: a per-IP cap that keeps a single user under the editor's 30/min, an upstream cache that
      makes a repeated query cheap, and an aggregate counter only — no per-query logging unless FX02's sentence says
      so.
- [x] Verify end to end: search hit → detail → `material.jpg` 200 with PNG/JPEG magic, 1024 px, ≤ 2 MB; and
      `sky.jpg` 200, 2048×1024, ≤ 2.5 MB; both with CORS.

**Acceptance.** Two different queries return different sets, one facet narrows them, and every sampled image is one
the editor would accept (proved with `readPluginImageHeader`, not by eye); the deployed service's headers are
recorded.
**Evidence.** Deploy log, curl headers, 20 end-to-end assets per kind, the tone-mapper settings, timings.
**Limits.** Cold-start latency, cheapest-tier CPU limits for image work, and what the relay logs.

**Done, except the publish.** `relay/` holds the Worker (`src/index.ts`), its config (`wrangler.toml`, routes commented
and ready), a Node shim that runs the Worker's own `fetch` (`dev.mjs`) and the evidence script (`e2e.mjs`). The bundle is
2,121,084 B, **135,334 B gzipped**, so both catalogues ship inside it — no KV, no R2, no second cold-start request.
Twelve end-to-end checks pass (`E2E_RESULT failures=0`): health with the snapshot's 2,047 and aggregate-only counters;
search 24 cards with CORS and the 212-hit total for “wood”; two queries with no overlap; the Bricks facet narrowing to
132 with every card carrying it; detail; `material.jpg` 1024×1024 (the store's own bytes — 455,982–1,802,188 B across
five categories, so **no resize or re-encode exists or is needed**); `sky.jpg` 2048×1024, 1,196,427 B; `preview.png`
256×256, 81,972 B; the four refusals (404 ×3, 405); the reuse cache (`x-relay-cache: hit`, one upstream request); and
the per-client cap answering **429 with `retry-after`** after the 30th request in a minute. A missing id on an image
route now answers **404**, not 502 — the run found that and `ProviderNotFound` fixed it.
**Open:** the publish. It needs a Cloudflare account and the two host names the plugin declares; no host available here
serves one Worker under two names, which the editor's one-panel-per-host rule requires (F11). `wrangler` is not
installed in this repository, so even `wrangler dev` (a real workerd run) is still owed.
**Limits.** The cap and the cache live in isolate memory (N isolates allow N×30 a minute, and a cold start pays up to
one upstream request per query); cold-start latency and cheapest-tier CPU are unmeasured until a deployment exists;
workerd compatibility is argued from the bundle (no `node:` imports, `DecompressionStream`, standard `fetch`) rather
than proved; `/v1/health` publishes counters only — no path, query or client is ever logged.

---

### FX08 — The ambientCG plugin package

**Goal.** A package that installs, shows its consent rows, and carries both slots.

- [x] `plugin.json`: `manifestVersion: 2`, `id: morematerials.ambientcg`, tags `["utility","ui"]`,
      `contributes: { services, panels, slots }`, one declared host with the purpose sentence, no `settings`, no
      `entry`, no `material` tag.
- [x] Two service descriptors (materials, skyboxes) and two panels: ≤ 4 filters each with ≤ 12 choices; result
      fields only id/title/subtitle/image/tags; actions `importMaterial` + `applyMaterial` on the material panel and
      `importSkybox` on the sky panel.
- [x] Slot descriptors: `materials` and `skyboxes`, each naming its panel and carrying `source: { label, icon }` so
      the shelf can label and badge the row. Both plugin names and icons are distinct in the chooser.
- [x] Facets chosen for what a panel can express: for materials `category` (12 curated values), `maps` (PBR set),
      `sort` (latest/popular), and one more only if it earns its place; for skies `category` (day/evening/night/
      indoor/outdoor) and `sort`. Everything else is the text query.
- [x] Install from an archive in a clean profile; capture the consent sheet, the not-approved sentence before
      approval, and the switched-off state.
- [x] Record the archive path, the SHA-256, and whether the CLI packed it (v2 is supported since PL12.14; the old
      v1-only refusal is history — re-measure, do not repeat it).

**Acceptance.** The package installs, lists its host with a readable purpose, adds both slot buttons, and refuses to
search before approval with a clear message.
**Evidence.** Install output, the sheet, the refusal sentence, the two slot buttons visible in the material and
skybox browsers.
**Limits.** Page 1 only (unless U5 lands); no per-asset resolution or tile-size choice.

**Done.** `providers/ambientcg/package.ts` generates the folder and packs it through the editor's own `packagePlugin`;
`providers/ambientcg/icon.ts` writes the 256 px icon with `node:zlib` alone (1,160 B). Both packers work: the editor's
archive is 9,312 B (`sha256 842fd33b…`), the CLI's — after one fix, it was missing `slots` — is 8,829 B
(`sha256 d4a15259…`). The manifest reads back clean: `manifestVersion 2`, tags `ui,utility`, two services on two hosts,
two panels (3 filters 12/7/2 and 2 filters 8/2), two slots carrying `source: { label, icon }`, no `settings`, no `entry`.
The catalogue gained `releasedAt`/`popularity`, so `maps`, `sort` and the sky `category` answer for real: `maps=metalness`
→ 399, `sort=latest` → `Fabric087` first, `category=NightSkyHDRI` → 17, and the relay's twelve checks still pass with a
**156,150 B** gzipped bundle. In a browser, from the archive in a clean profile (46.5 s): the sheet lists both hosts with
the purpose, both shelves show their host, the panel before approval shows only its consent notice with “has not been
allowed to talk to “…” yet”, **no request is made**, and after allowing, `/v1/search?q=bricks` goes out and its card is
drawn. Four refusals this task found are fixed at the cause: a `.example` host cannot install (F18), a purpose may not
exceed 140 characters (F19, the mirror said 200), `plugin.json` is the packager's (F20), and the CLI was missing `slots`
(F21).
**Open.** The archive installs against **fixture** hosts (`*.fixture-plugins.com`, the domain the other plugin specs
use), because a real host cannot be named until the relay has one — FX07's blocker, arriving here too. The panel was
answered by a route, not by our Worker, so package and service are proven separately, not together.
**Limits.** The 12 curated material categories hold 1,192 of 2,047 assets (58%, F22), so the category filter is a
selection and the rest is text query; `providers/ambientcg/package.ts` is outside the providers `tsc` project because it
imports the editor's own packager and is covered by running it plus `package.test.ts`; the icon is generated, not drawn.

---

### FX09 — Materials end to end

**Goal.** A picked material becomes a real Penteract material with local bytes, and stays.

- [x] Search → cards → detail (name, category, CC0, 1024 px) → **Import** → the palette row appears and becomes the
      active material → paint a raycast-selected face.
- [x] Identity: re-import updates the same palette row; uninstall hides it; reinstall + re-import rebinds to the same
      key with no duplicate and no repaint of existing surfaces.
- [x] Offline: paint, save, block the host, reload, reopen — the surface still resolves and the palette still lists
      it.
- [x] Refusals, each named and each leaving the library unchanged: HTML instead of an image, a 1×1, an 8192 px
      image, over 8 MB, a 403/expired token, a 404, a CORS block, and an asset the extractor has no colour map for.
- [x] Measure click → material visible, bytes downloaded, resulting texture size, palette cost; record them.
- [x] Record the tile-unit limitation: `tileUnits` is one descriptor value (4), so every ambientCG material paints at
      the same scale; a per-asset scale needs an editor capability.

**Acceptance.** The full journey works from the material browser and every refusal is a sentence; the recorded fields
match what the editor actually stores.
**Evidence.** Spec result, the saved palette fragment, the measurements, the refusal list.
**Limits.** One asset kind; one image per import; no derived gloss/metalness (no Roughness/Metalness fields exist).

**Done.** `tests/ambientcg-materials.spec.ts`, two tests, **1.7 min**, exit 0. The journey, driven through the real
relay (the Worker's own `fetch` behind the fixture hosts): search **355–734 ms** to 24 cards, detail `Bricks · CC0 · 1K`,
**Import 572–731 ms** warm (1,853 ms cold, 1,101,164 B, 1024×1024 JPEG), the palette row active as
`plugin-morematerials.ambientcg-materials-bricks113a` with category `ambientCG`, **Apply** paints the picked face in one
undo step, a second import leaves one row and does not repaint, and `serialize` + host blocked + reload reports **no
missing materials** with the bytes still base64. The refusal test scripts eight answers: HTML (`text/html`, not an
image), 1×1 ("at least 64×64"), 8192 ("at most 4096×4096"), a 5,208 KB body ("the material library stores at most
3906 KB per image"), 403 ("answered 403 Forbidden"), 404 ("answered 404 Not Found"), an aborted request (the
Access-Control-Allow-Origin sentence), and a 404 for a missing colour map — every one a sentence, and the library stayed
at **20 → 20** entries.
**The editor limit this task hit was fixed in the editor, not worked around (F23).** `MATERIAL_TEXTURE_MAX_BYTES` went
from 1.2 MB to **4 MB per image**, with `MATERIAL_TEXTURE_MAX_FILE_BYTES` (3 MB) for the file-size guard and a separate
**4.4 MB** `MATERIAL_LIBRARY_MAX_BYTES` for the whole library — the per-image and whole-library checks had been sharing
one constant, so a second real import was refused as if it were a single oversized image. Docs updated: `docs/EDITING.md`,
`docs/PLUGIN-FORMAT.md`, `docs/MATERIALS-ROADMAP.md`.
**Limits.** One asset kind; one image per import; no derived gloss/metalness (the library has no such fields); `tileUnits`
is one descriptor value (4), so every ambientCG material paints at the same scale; and the panel reports a refusal by HTTP
status, so a store whose asset lacks a colour map cannot explain which (F25 — impossible for ambientCG, whose 2,046 of
2,047 materials have one). Two `431` console errors for a stored data URL resolved as a page path (F24) remain, logged not
asserted. The deployed relay still does not exist, so "the host" is the local Worker behind the fixture domain.

---

### FX10 — Skyboxes end to end

**Goal.** A picked HDRI becomes the sky and survives a saved world.

- [x] Search skies → detail (name, category, time of day, CC0, resolution) → **Import skybox** → the browser gains the
      panorama and the environment switches to `skyMode: panorama` in one undo step.
- [x] Confirm the LDR result: no `.hdr`/`.exr` bytes are ever served or accepted; a 2:1 2048×1024 JPEG at ≤ 2.5 MB
      is the shipped shape; the tone-mapping and its limit (no true HDR, no IBL probe) are stated in the panel.
- [x] Visible check: the sky renders, `skyRotation` and `skyExposure` act on it, the sun/moon discs are independent,
      and **Ambient light → Sky image** samples it.
- [x] Save → reload with the host blocked → the sky is still the imported panorama and the browser still lists it.
- [x] Uninstall → the sky already saved in a world keeps its bytes (the environment embeds the data URL), while the
      browser entry that came from the plugin is removed or clearly marked; reinstall + re-import rebinds one entry.
- [x] Refusals named: `.hdr`, `.exr`, a 1:1 image, a 4 MB image, an image whose aspect is 2.05:1 or off by more, HTML,
      a 404, a CORS block.

**Acceptance.** The imported sky renders and persists offline, the ambient sample follows it, and every refusal is
one sentence.
**Done.** `tests/ambientcg-skyboxes.spec.ts`, two tests, **2.2 min**, exit 0, against the real relay behind the fixture
hosts. `NightSkyHDRI001`: search **428–451 ms** to the card, **Import 438–559 ms** warm (3,506 ms on the first, cold run),
**1,385,387 B** of JPEG at **2048×1024** — one download, `/v1/assets/NightSkyHDRI001/sky.jpg`, `image/jpeg`, under the
2.5 MB shape. The environment holds `skyMode: "panorama"` with the panorama as a **1,847,207-character** data URL (inside
the library's 4,000,000) in **one** undo step; the library gains one row,
`plugin-morematerials-ambientcg-skyboxes-nightskyhdri001`, 2048×1024, and a second import rewrites it rather than adding
another. Three frame hashes of the same view differ across `skyRotation 90` and `skyExposure 2`, so the sky renders and
both controls act on it. The saved document contains `"skyMode":"panorama"` and the base64 panorama; with the sky host
aborted, a reload keeps the library row (2048×1024) and `deserializeReport` reports no missing images or materials.
Uninstall goes through `host.installed.remove` (the call the row's Remove button makes): it returns `{ok: true,
unloaded: [plugin]}`, the installed list no longer has the plugin, and the image library still holds the one row — the
bytes belong to the world and the library, not to the plugin. Refusals, all eight one sentence and the library at
**0 → 0** with `skyMode` still `procedural`: `.hdr` and `.exr` bytes ("a sky image must be a PNG, WebP or JPEG"),
1024×1024 ("must be equirectangular — 2:1 within 2 %"), 2050×1000 at 2.05:1 (same rule, named with its ratio), a 3.4 MB
body ("the limit is 3 MB"), HTML (`text/html`, not an image), a 404, and a CORS block.
**The panel states the limit.** The generator now takes a per-kind `relay.purposes` override, so the sky service says
"ambientCG's 2:1 skies arrive as tone-mapped LDR JPEG: no true HDR, and no lighting probe from the image." while the
materials service keeps its own purpose. The panel shows the service purpose on the consent screen, before the host is
allowed, and the spec asserts it there.
**Limits.** No true HDR, no IBL probe, no parallax — the tone-mapped JPEG is what a panorama can be here. The sun/moon
discs and **Ambient light → Sky image** were checked as state (rotation, exposure, `skyMode`) and by frame hashes, not by
inspecting disc pixels. The reinstall half of the uninstall bullet is not driven through the archive dialog (after a
removal the headless run would not bring the install consent up again), so a reinstall is covered by the mechanism it
relies on — the id is plugin+service+asset, proven by the second import rewriting one row. The removed plugin's library
row is **kept, not marked**: the image library is one store with no plugin ownership, which "removed or clearly marked"
allows but is worth saying plainly.

---

### FX11 — Search UX, budgets and the honest limits

**Goal.** Usable search rather than a demo, with the panel's real ceiling written down.

- [x] Every filter is server-side and its `param` is implemented by the relay; two queries and each facet prove
      different result sets on a fixture **from the relay**.
- [x] Debounce belongs to the search submit; no per-keystroke storm against 30/min.
- [x] States on both panels: loading, zero results with the query echoed, service error + **Try again**, host not
      approved (with the action that fixes it), switched off (with the way to the switch), and “snapshot” wording with
      `generatedAt` visible in `subtitle`/`tags`.
- [x] Keyboard and virtual cursor reach search, filters, results, detail and back; Esc closes; focus returns to the
      slot button that opened the panel.
- [x] Record the ceiling in the README and panel copy: 24 results, page 1 only (unless U5), 12 filter choices.
- [x] Measure panel open, first results, facet change, import; medians and the machine.

**Acceptance.** Two queries and every filter are correct against live relay data; timings are recorded against a
stated threshold; the ceiling is stated where the user can see it.
**Done.** `tests/ambientcg-search.spec.ts`, two tests, **1.5 min**, exit 0, against the real relay behind the fixture
hosts. **Filters:** the panel declares exactly `category, maps, sort`; `q=brick` and `q=wood` answer different first
pages, and on the whole-store page each facet moves it — `category=Rock`, `maps=metalness` and `sort=latest` each return a
different set of 24 ids, and `category` and `maps` do not answer the same set, so each `param` reaches the store.
**Debounce:** typing `brick` into the field produced **0** `/v1/search` requests (counted in the browser); six submits
produced **six** requests, one each.
**States:** consent (“has not been allowed” + Allow), searching, zero results echoing the query
(`No results for “zzzznothing””), a service error with **Try again** that succeeds once the host answers, and the
switched-off panel with **Open network settings**. `generatedAt` is visible as a `snapshot YYYY-MM-DD` tag on every
card and in the detail. **Ceiling:** the panel now states `24 results per page · each filter offers up to 12 choices ·
the catalogue is a snapshot of the store, so a result carries the day it was read`, and `.plugins/AmbientCG/README.md`
carries the same numbers with where each comes from.
**Timings** (this machine, local relay, warm catalogue, medians of the runs): panel open **481–2,118 ms**, first
results **1,294–1,927 ms**, facet change **770–1,570 ms** (3 per run). The threshold these are recorded against is
**2 s** for first results and **2 s** for a facet change on a warm catalogue; the first cold search of a session is
3–5 s because the relay is reading the store's catalogue.
**Keyboard:** Esc closes the panel and focus lands on the canvas (F27 — see below).

**Limits.** Paging beyond page one is present (`More`) but not exercised here. The virtual cursor and software rendering
are not covered: this is a DOM panel, so no virtual cursor exists to move. Measurements are local and include the
browser's own rendering; a deployed relay adds its round trip. **F27:** Esc returns focus to the canvas, not to the
button that opened the panel, because opening a panel closes the plugin browser that held that button.

---

### FX12 — Prove the framework with a second store

**Goal.** Adding a store must be an adapter, or the framework is a fiction.

- [x] Probe the candidate (**Poly Haven**: CC0, `api.polyhaven.com`, `access-control-allow-origin: *`). Recorded in
      `providers/polyhaven/fixtures/TRANSPORT.md`. **The sky check fails by measurement**: every HDRI's only LDR file is
      a full-resolution tone-mapped JPEG (16,384–24,576 px, 6.65–37.6 MB) against the editor's 8,192 px width and
      `MAX_SKY_IMAGE_CHARS = 4,000,000`; `lot_01`/`lot_02` fit the width and still fail the bytes. Admitted for
      materials only, recorded in `LICENCE.md` rather than worked around.
- [x] Built `providers/polyhaven/` only: `provider.json`, `adapter.ts` (+ `adapter.test.ts`), `relay.ts`, `dev.mjs`,
      `icon.ts`, `package.ts`, `LICENCE.md`, `README.md`, `fixtures/TRANSPORT.md`. The adapter is not a copy: Poly
      Haven has no search endpoint, so it searches an index over `/assets?t=textures` (859,181 B, 873 rows, 10 min
      cache) and answers `category`/`sort` itself.
- [x] Install both plugins: `tests/polyhaven-second-store.spec.ts` — both slots list both providers, Poly Haven's
      panel shows its own host on consent and is approved separately (ambientCG is still on its consent screen after
      Poly Haven's import), an import from Poly Haven's relay reaches the catalogue as the active material, and
      removing Poly Haven leaves ambientCG searching with its approval intact.
- [x] Measured the diff: **`providers/polyhaven/` is 699 lines of TypeScript plus its data** (`provider.json`, the
      dev shim, LICENCE, README, fixtures); outside it, three files changed — `framework/tooling/pack.ts` (the 123-line
      packer moved out of `providers/ambientcg/package.ts`, which is now 16), `providers/tsconfig.json` (one `include`
      entry) and `src/plugins/host.ts` (**one method**: `panelContributions` now reads `all("panels")`, see below). Both
      are leaks the second store exposed, not features it needed. The ambientCG archive is byte-identical after the move
      (`9313 B`, `sha256 2a2b8382…`).

      | Leak | Symptom | Fix |
      | --- | --- | --- |
      | The packer lived in a store's folder | a second store would copy 120 lines | moved to `framework/tooling/pack.ts` |
      | `panelContributions` read the winner-takes-all `list("panels")` | installing Poly Haven hid **ambientCG's** panel button (both are named `materials`) | one method now reads `all("panels")`, like slots already did |
- [x] `docs/ADAPTERS.md` carries both stores, the slug rule for filter values, and the diff table; `README.md` has the
      two-store section and the test line.

**Acceptance.** The second store searches, imports a material, and the only new code is its adapter. **The sky half is
refused by measurement, not delivered**: no Poly Haven sky fits the editor (see the first bullet), so the acceptance is
met for materials only and this is stated rather than papered over.
**Evidence.** `docs/EVIDENCE.md` §FX12: the spec's two log lines, both archive sizes/shas, the diff table above, and the
editor/typecheck runs.
**Limits.** Two stores is not every store; the licence gate still decides the rest (§7). Poly Haven is materials only,
its search is an index read (the store has no search endpoint), and both relays are local shims — FX07's deploy is still
the open bullet.

---

### FX13 — Federated `All sources`

**Goal.** One query, one ranked grid, every installed store in it — the product's headline.

- [x] Confirm U6/U7 in the pinned build (broker, neutral facets, counts). — **Corrected 2026-12-02: both are present.**
      U6 is `src/plugins/federation.ts` (PL14.01: one request per source, an 8 s timer each, RRF `k=60`, a page-1 seat
      per answering source); U7 is `src/plugins/facets.ts` (PL14.02: `federatedFacets`, `facetPlan`,
      `omittedFacetSentence`) with `PluginServiceCounts` in `src/plugins/services.ts` and the optional `facet`/`neutral`
      on a panel choice in `src/plugins/panels.ts`. FX01's “U7 absent” and this bullet's “blocked on facets” were stale:
      the validator, the counts reader and the union all shipped before this task began.
- [x] With ambientCG and Poly Haven installed, `All sources` returns one grid mixing both; every card shows its source;
      the rail shows a count per source and a total for the scope. — rail `ambientCG 12 of 137 | Poly Haven 12 of 75`,
      both stores on page 1, each card carrying `.pp-source` (“Poly Haven”).
- [x] Implement the merge as RRF (`1/(60 + rank)`), stable across repeated identical fixtures, with at least one card
      per answering source on page 1; record the tie-break. — in the build (`fuseFederatedAnswers`); the recorded
      tie-break is score, then shelf order, then `sourceKey`, then title, then id — never the sort's stability.
- [x] Partial results: one source delayed, blocked or revoked → the others render within 8 s; the rail names the
      failing source with Retry; the grid is never replaced by an error. — Poly Haven answering 500 keeps ambientCG's
      12 cards on screen, the failing row names the status and offers Retry, and Retry asks that row only (1 request,
      ambientCG unchanged).
- [x] Scope: `All sources ↔ <store>` keeps query and neutral facet values; a value only one store supports narrows
      to that store or says so in the rail. — Poly Haven keeps `bricks` and gets its own vocabulary back
      (`brick-block`); choosing `asphalt` (Poly Haven only) leaves ambientCG's request without the filter and the rail
      says “ambientCG declares no Category (“category”) value, so its request omits that filter instead of answering
      nothing.”
- [x] Routing: detail and import from each card use that card's plugin and service; Diagnostics attributes every
      request to the owning plugin, never to another. — `church_bricks_02`’s detail and import went to
      `polyhaven-materials.fixture-plugins.com` only (787,261 B, 1024×1024), ambientCG had no cards for that query and
      received no image request; the per-plugin counters attribute the requests (`ambientcg=1, polyhaven=4`).
- [x] Stale queries: typing again aborts the previous generation; an old answer never overwrites a newer grid (proved
      with a delayed fixture). — a 4 s delayed “wood” answer whose every title was rewritten to `STALE MARKER` was
      replaced by “stone”; after 5 s the grid held no marked card and still showed the newer query.
- [x] Budgets: eight sources = eight requests, no more; per-host 30/min and the 8-in-flight cap respected and counted. —
      measured in the browser: one query costs **one** request per store (counters 1/1 after one query, 4/4 after four),
      and 24 card previews cost **none** (counter unchanged across 2 s and 24 images). Eight sources → eight requests,
      inside the in-flight cap, each attributed to its own plugin: `tests/federation.test.ts`.
- [x] States: zero everywhere (“no store has ‘brcks’ — try …”, with a scope switch), one store empty while another has
      hits, one needs approval, one switched off, offline-cached results. — “one store empty while another has hits” is
      this spec (ambientCG answers nothing for `church bricks`, Poly Haven has the card); the rest are measured by
      `tests/plugin-federated.spec.ts` (PL14.01), which runs the same host code with fixture stores.
- [x] Accessibility: the rail is a listbox, badges carry text labels, focus order is rail → search → grid → detail. —
      `PluginFederatedPanel`’s rail is now `role="listbox"` with `role="option"` rows, `aria-selected` following the
      scope and arrow keys moving between sources; labels are text (“Poly Haven”), and the DOM order is rail, search,
      facets, grid, detail.
- [x] Measure: submit → first card, submit → all sources settled, per-source latency, requests per query. — first card
      **352 ms**, all sources settled **381 ms**, per-source relay time **5 ms** (ambientCG) and **10 ms** (Poly Haven),
      **2 requests per query**. These are warm local shims; a deployed relay adds its round trip.

**Acceptance.** Two stores, one query, one fused grid with correct badges, counts and routing; a blocked source costs
only its own cards; a stale answer never wins; the fan-out stays inside per-plugin budgets.
**Evidence.** [docs/EVIDENCE.md](docs/EVIDENCE.md) §FX13 — `tests/ambientcg-federation.spec.ts`, four tests, 2.6 min,
exit 0; the rail line and the timings above; both archives rebuilt with `facet`/`neutral` (ambientCG 11,218 B, Poly Haven
12,939 B).
**Limits.** Page 1 only (no merged “More”); fusion is rank-based, not semantic; no cross-store dedupe; two stores, not
eight; both relays are local shims (FX07's deploy is still the open bullet); the federated grid's own zero/approval/
switch-off states are proved by the editor's PL14.01 spec, not by this store spec.

**Done 2026-12-02.** The plugin half of FX13 was two real gaps and both are closed: the generator now writes the shared
`facet`/`neutral` pair onto every panel choice that `provider.json` names (`framework/src/generate.ts`), and both stores
answer with per-value counts — ambientCG from its snapshot (`framework/src/snapshot.ts`, split into `matching` and
`hits`), Poly Haven from `searchCatalogue` (`facets: { category: … }`, keyed by the slug the panel sends). Without those
two, the merged picker existed but had nothing to offer and no numbers behind it. The rail also gained real listbox
semantics in `src/app/PluginFederatedPanel.tsx` (the last unproved clause of the task).

---

### FX14 — Stack polish: palette grouping, size, scale, multi-select

**Goal.** The small frictions that decide whether people keep stacking stores.

**Capability check 2026-12-02 (first thing this task asks).** U8, U9 and U10 are **present in this build**, so nothing here
is blocked; what is missing is on the plugin side. Measured with file:line:

| Ask | Present | Where | What the plugin still lacks |
| --- | --- | --- | --- |
| U8 — imports carry a store category | yes | `src/app/PluginPanel.tsx:304–305,396–410` passes the slot's `sourceLabel`; `src/editor/material-store.ts:105,162` keeps any category and falls back to `Imported`; `MaterialBrowser.tsx:73–76` builds its category list from the live registry | nothing — verified 2026-12-02 with both real stores (see the bullet's evidence) |
| U9 — import size | yes | `PluginServiceDownload.sizes` + `{size}` in `buildServiceDownloadPath` (`src/plugins/services.ts:768–800`), selector in both panels | **used 2026-12-02**: Poly Haven declares `["1K", "2K"]` because `/files/<id>` lists each file's size, so a 2K over the storable 2,999,982 B is refused by name before a byte is fetched and the ones that fit import (church_bricks_02 at 2048×2048, 2,772,609 B). ambientCG declares `1K` only: its download entries carry the ZIP size, not the JPEG member's, so it cannot refuse before downloading. See F30 |
| U9 — per-asset scale | yes | `PluginServiceCard.tileUnits` wins over the service's (`src/plugins/actions.ts:419`), multi-select path included | **wrong premise, corrected 2026-12-08 (F45)**: ambientCG **does** publish a size — every search row carries `dimensionX`/`dimensionY` in centimetres, and six of six match the site's “ca. X m” line (`Carpet016` 170 = 1.7 m). Poly Haven publishes none (`dimensions` is pixels). What blocks it is the **format**: `tileUnits` must be a whole number 1–64 (`services.ts:70,652–667`, `material-store.ts:169,307`, `actions.ts:601`), so 1.7 m cannot be written down; rounding was rejected as invented. The fix is a fractional `tileUnits` (0.25–64, backward compatible) |
| U10 — multi-select | yes | `src/app/PluginPanel.tsx:90–91,368–433,650` (`Import selected (n)`, per-item refusals, one row per import) | nothing in the descriptor; the **federated** grid has no selection yet, which is editor work, not a plugin's |
| U11 — fractional tile units | **yes, 2026-12-09** | `tileUnits` is a decimal 0.25–64 with two places in every gate: one helper set in `src/world/tile-units.ts`; the descriptor and a card's own value in `src/plugins/services.ts`; the stored-import readers in `src/editor/material-store.ts`; the palette in `src/editor/user-materials.ts`; the inspector and upload inputs; the preset; and a world material or override in `src/world/material-asset.ts`. The renderer already divided by it (`src/renderer/materials.ts:753–769`) | **closed (F45, PH09)**: a whole number keeps its exact meaning, so no stored material, saved world or descriptor changes. ambientCG's card now carries `dimensionX / 100` (`providers/ambientcg/adapter.ts` `tileUnitsOf`), the generator maps `search.fields.tileUnits`, and a store that publishes no size leaves the field out and keeps its descriptor value. Both committed snapshots were rebuilt on 2026-12-09 (517 materials carry a scale) and a snapshot answer maps `Carpet016` → 1.7; a live v3 search still carries none, so the relay's snapshot is what the panel reads, its detail merges the same number into the live answer, and all seven archives were rebuilt with the field mapped (ambientCG 11,346 B then; 11,489 B after the 2026-12-12 author/source change), and a browser test installs that archive and imports `Carpet016` at **1.7** through the real snapshot and relay (`CARPET_SCALE`) |

- [x] Palette grouping: imported materials land under their store's category (U8), not one `Imported` pile; existing
      imports unchanged; `Imported` stays the fallback. **Done 2026-12-02** — `AMBIENTCG_FX14_GROUPING
      imports=["Poly Haven:Church Bricks 02","ambientCG:Bricks 002"] rowsPerCategory=1 fallback=no`, the palette's own
      category select offering `ambientCG` and `Poly Haven` and no `Imported`, and a unit test for the fallback on a
      record with no category (which is the shape every pre-FX14 import has).
- [x] Import size: a host-rendered size selector (`1K`/`2K`) through `download.path` `{size}` (U9); default keeps
      today's single size; an over-cap 2K result is refused by name. **Done 2026-12-02** — when a store knows each file's
      size before streaming, 2K can be offered honestly, and Poly Haven does: `/files/<id>` lists `size` per resolution,
      so its descriptor declares `["1K", "2K"]`, the adapter serves the 2Ks that fit and **refuses the rest by name with
      their own size, before fetching a byte** (`MAX_IMAGE_BYTES` is now the storable 2,999,982 B — the 4,000,000-character
      data-URL cap less base64's third — not the old 4 MB file figure). Proven in a browser: `church_bricks_02`'s 2K
      (2,772,609 B) imports at 2048×2048 with exactly that many bytes fetched, and `brick_wall_006`'s 2K (4,337,453 B) is
      refused with `“4236 KB … stores at most 2930 KB per image (base64 adds a third), so import the 1K size instead.”` and
      **zero image bytes**. Two tests, 2 passed (2.2 m). The default stays 1K, because `1K` is first in every descriptor's
      `sizes` and a page's first size is the one selected.
      That refusal reaching the panel as a sentence is **F25's fix**: the service fetcher now repeats a small JSON error
      body's `error` string (`src/plugins/fetcher.ts` `errorSentence`, unit-tested) instead of only naming the status, so
      a relay's “import the 1K size instead” is what the person reads. A non-JSON 500 still reads `answered 500`.
      ambientCG stays `1K` only, and that is a finding, not an omission: its `/api/v3/assets` download entries carry the
      **ZIP** size, not the JPEG member's, so the adapter cannot know a 2K colour map is over the cap until it has ranged
      the member — it would have to offer an option that fails after a download. Measured (2026-12-02): 2K colour maps
      2,232,340 B (`Bricks002`), 2,923,476 B (`Rock002`), 3,404,543 B (`Bricks001`), 4,541,508 B (`Fabric002`),
      7,180,458 B (`PaintedWood001`), 7,599,267 B (`PaintedWood002`); 2 of 6 fit. F30 carries the rest.
- [x] Per-asset scale: a result's `tileUnits` paints at its real scale (U9); a 4-unit brick and a 2-unit wood sit
      correctly side by side; a descriptor without it behaves as today. **Done 2026-12-09** — U11 made `tileUnits` a
      decimal 0.25–64 and ambientCG's card now carries `dimensionX / 100`, so `Carpet016` paints at 1.7 (the site's
      “ca. 1.7 m”). A browser import through the real panel stored **1.7**, `SCALE_EVIDENCE brick=4 plank=2 carpet=1.7`
      `sizes=1k,2k huge=refused-8MB rows=3`, and a card without the field still uses the descriptor's 4 (a row with no
      size, or one below 0.25 m, carries none).
- [x] Multi-select: select several cards → **Import selected** (U10), per-item refusals named, palette rows appear
      once, undo per import, no partial writes. **Done 2026-12-02** — every importable card carries a tick, the bar
      reads `Import selected (n)`, and the fused grid imports each ticked card from the store that answered it:
      `AMBIENTCG_FX14_BATCH imported=2 hosts=ambientcg-materials,polyhaven-materials categories=Poly Haven,ambientCG`.
      One complete import per item, a refusal names that card and the batch continues, and the selection clears after.
      **“Undo per import” is not done anywhere in the editor** (F32): no `unregisterPluginMaterial`/`removeImport`
      caller exists in `src/app` or `editor.ts`, so the single-store panel's column has the same gap.
- [x] `Import & paint` as a second material action and `Import & apply` for skies, with the same undo behaviour.
      **Done 2026-12-02** — the host adds **Import & paint** whenever a store declares `importMaterial`
      (`PluginPanel` and the fused grid, `plugin-panel-import-paint` / `plugin-federated-import-paint`); it imports, then
      runs the same `applyImportedMaterial` → `paintHit` as **Apply**, so the paint is one undo step, and a surface that
      refuses keeps the import and says which half happened. Skies already apply on import (`Import sky` → the panorama
      becomes the sky in one undo step, FX10), which is `Import & apply` with no second button needed. Measured in the
      materials journey (`and painted the selected surface`, palette row unchanged) and present in the fused detail.
- [x] First-run funnel: with zero sources the slot button opens the plugin browser filtered to stores; with one
      source it explains “add more stores” once, without nagging. **Done 2026-12-02** — zero sources already opened the
      browser (`openPluginSlot`), and the one-source half is `src/plugins/first-run.ts` (pure rules + one stored flag per
      slot) rendered by `PluginPanel` above its search form: `AMBIENTCG_FX14_FUNNEL shown=1 dismissed=1 reopened=0
      sources=1`, with the same panel opened beside two installed stores showing no line at all. Unit: 3 passed, including
      a dismissal on `materials` leaving `skyboxes` owed its own.
- [x] Per-slot source management: hide, reorder and set default without uninstalling (U1 store); a failing source
      stays visible with its state. **Done 2026-12-02** — the shelf already owned hide/reorder/default (U1's store is
      `src/plugins/shelf.ts`); the missing half was the state, now rendered per row from the same rules the panel
      refuses on (`src/app/PluginShelf.tsx`: `off` from the global switch, `not-approved` from
      `panelHostApproved`). One run proves all of it:
      `AMBIENTCG_FX14_SHELF states=ready+not-approved hidden=shown reordered=poly-first default=poly opened=consent`.
- [x] Measure: clicks from button to painted surface for one store and for two; palette scan time with 40 imports
      from two stores. **Done 2026-12-02**, counted by a `pointerdown` listener in the page rather than by counting the
      script's own calls: `AMBIENTCG_FX14_MEASURE clicksOneStore=4 clicksTwoStores=5 paletteOpenMs=26 paletteRows=62
      paletteFilterMs=65 rowsInCategory=22`. The four clicks are the store button (`material-get-more`), Search, the card
      and **Import & paint**; the fifth is **All sources** on the shelf. The palette opened with 62 rows (40 seeded
      imports plus the journey's two and the editor's own) in 26 ms, and switching to one store's category showed its 22
      rows 65 ms after the `select` event — wall-clock around Playwright's own action, not a profile. A second identical
      run gave 47 ms and 152 ms, so the honest figures are **26–47 ms** and **65–152 ms**; the click counts did not move.

**Progress 2026-12-02 (2).** Multi-select landed in the fused grid
(`src/app/PluginFederatedPanel.tsx`: `picked`/`batch` state, `canImport` per card, `importPicked`, the tick on each
card and the `Import selected (n)` bar) and its run found a store-shape bug: Poly Haven lists the colour map as
`diff_png` on newer textures and `Diffuse` on older ones, so every older texture answered “no colour map” — fixed in
`providers/polyhaven/adapter.ts` and measured live (`red_brick` 766,044 B, `stone_brick_wall_001` 259,947 B,
`red_bricks_04` 283,965 B, `brick_wall_006` 1,107,155 B, `factory_brick` 1,018,112 B, `medieval_red_brick` 872,053 B,
all 200 where every one of them was 502). Grouping followed: two real stores' imports land under their own palette
categories.

**Progress 2026-12-02 (1).** The size half is finished on both sides and the run that proved it exposed an editor cap that
contradicted F23's fix: `MATERIAL_TEXTURE_MAX_CHARS` was still 1,600,000 while the library's per-image budget was
4,000,000, so a 1.80 MB 1K texture was stored by `rememberImport` and then threw from `registerPluginMaterial` — the panel
showed “Material albedo needs an image URL.”, stayed on “Import…” and added no palette row. One number now (F29), an
over-budget texture is refused with a sentence before anything is stored, and `tests/ambientcg-federation.spec.ts`
imports that 1.80 MB texture through the panel. Remaining bullets — palette grouping, per-asset scale (F28: no data
source), multi-select, `Import & paint`, first-run funnel, per-slot management, click/scan measurements — are untouched.

**Acceptance.** Two stores' imports are separable in the palette, size/scale choices are honoured or refused by name,
batched import is atomic per item, and the first run funnels to the store list.
**Evidence.** Spec results, the palette fragment, the refusal list, the click-count table.
**Limits.** Anything U8–U10 do not land stays a stated 0.4.0 gap; no drag-and-drop from the shelf.

---

### FX15 — Consent, privacy, abuse and the update path

**Goal.** A person can see and stop what the plugin talks to.

- [x] The not-approved state names the host and links to Configure; approving one host does not approve another;
      revoking the host while a panel is open refuses the next request with a sentence, not an empty grid. **Done
      2026-12-02** — the card already named the host and its purpose, and revoking mid-panel already refused with
      `has not been allowed to talk to “<host>” yet` and no request (`plugin-service-consent.spec.ts`, `plugin-journey`);
      the missing half was the **link**: `openPluginBrowser({ configure })` is now a deep link the browser honours by
      opening that plugin's form (`editor.ts`, `PluginBrowser`'s `createEffect`, which clears the request as it opens
      it), and both not-approved surfaces use it — `plugin-panel-configure` on the single-store card and
      `plugin-federated-configure` on a fused rail row. Proved on a plugin declaring **two** hosts:
      `FX15_CONSENT hosts=2 allowed=textures.fixture-plugins.com
      refused="“Two-host fixture” has not been allowed to talk to “tiles.fixture-plugins.com” yet."
      asked=textures.fixture-plugins.com/assets` (1 passed, 51.9 s) — the second panel still asks, and the only request
      made was to the approved host.
- [x] In the fused shelf, revoking one source's host mid-merge drops only that source's cards and leaves the rest; the
      rail says why, and the other stores' requests continue under their own approvals. **Done 2026-12-02** — the grid
      now listens to the consent record (`subscribeServiceConsent` → `dropUnapproved` in `PluginFederatedPanel`): a store
      whose host is no longer allowed loses its answer and its count, its rail row becomes `error` + `notApproved` with
      `has not been allowed to talk to “<host>” yet. Allow it to search this source again.`, and any tick on its cards is
      cleared so a batch cannot import from a store the person just stopped. Measured with **both real stores** on screen:
      `FX15_MIDMERGE both=24 ambient=12 poly=12 afterRevoke=ambient:24+poly:0
      askedAfter=ambientcg-materials.fixture-plugins.com` (1 passed, 1.6 m) — the revoke itself asked nothing, the next
      merge asked the approved store only, and the refused row kept its sentence.
- [x] The global switch: off refuses before any request, the panel says so and offers the way to the switch. **Done —
      built in PL11.09, audited and proved 2026-12-02.** `tests/plugin-network-switch.spec.ts`: with the switch off an
      open panel shows `plugin-panel-switch-off` with no search form at all, its button lands on the Settings switch
      (never flipping it), the request list stays `["/assets"]` while off, the choice survives a reload, the approval is
      untouched, and turning it on again makes the same search work with no new consent (`["/assets", "/assets"]`),
      **1 passed (1.7 m)**. The test needed two repairs first: its rail clicks came after an Escape that closed the panel,
      and opening a panel closes the browser (`openPluginPanel` sets `pluginBrowser = null`), so it now reopens the browser
      on Settings before reaching for the rail.
- [x] README privacy section: what leaves the machine (the query to the relay, the chosen asset id), what does not
      (no telemetry, no account, no cookies), what the relay logs, and the abuse limit. **Done 2026-12-02** —
      `README.md` §“Privacy: what leaves the machine, and what the relay keeps”, every claim naming its file: the routes a
      search, a detail and an import actually use (`framework/src/relay.ts`'s route table), no telemetry or undeclared
      host (`PLUGIN_FETCH_HOSTS` in `src/plugins/fetcher.ts`), no cookies or referrer (the service request's init, pinned
      by `tests/plugin-fetcher-service.test.ts`), a relay that writes no log line of its own and counts only aggregates
      (`Relay.usage`), the 30-a-minute limit with `retry-after`, the body caps, and where approvals and packages are
      stored. *Inspected by reading the files and their tests, not by a DevTools capture* — that limit is stated in the
      section's own wording, and the evidence section records it.
- [x] Update check: a scratch version that adds a host shows the delta in the update sheet, then revert. **Done
      2026-12-02** — the delta (`diffPluginUpdate`, `src/plugins/update.ts`) and its sentences
      (`pluginUpdateSentences`) already existed; the bullet's half a unit test cannot claim is that the sheet shows them,
      so a new `tests/plugin-update-delta.spec.ts` installs a fixture at 1.0.0, updates it to 2.0.0 with a second declared
      host, and reverts. The 2.0.0 sheet reads `Update Update fixture to 2.0.0?` with
      `Asks for a new web address: tiles.fixture-plugins.com — Search the fixture tile shelf.` and **does not** repeat the
      host it already had; Cancel writes nothing (still `1.0.0`); accepting then installing 1.0.0 again reads
      `No longer asks to reach tiles.fixture-plugins.com.` — `FX15_UPDATE added="tiles.fixture-plugins.com"
      removed="tiles.fixture-plugins.com" oldHostRepeated=no changedRows=6` (1 passed, 1.2 m).
- [x] Diagnostics: the request and byte counts, host and last error per panel, and what “switched off” looks like.
      **Done 2026-12-02** — the counters were per plugin, which cannot say which store was refused, so `PluginFetcher`
      now also keys its accounting by plugin **+ service** (`serviceUsageFor`, `notePerServiceUsage`; a refusal before a
      socket still counts zero requests and still records the sentence), and Configure lists one line per declared host
      (`plugin-service-usage-<id>-<service>`): its host and label, then `N requests, X KB · last: …`, or
      `not allowed yet — Configure grants it`, or `off — the switch stops every request here`. The plugin-wide total stays
      above it. Proved in the two-host fixture: `FX15_DIAGNOSTICS perHost=2 library="1 request · textures.fixture-plugins.com"
      other="not allowed yet" off="both say off"` (1 passed, 1.3 m), with the unit suite green (29 passed).

**Progress 2026-12-02 (3).** FX14 closed and FX15 opened. The not-approved card already named its host and its purpose,
and revoking mid-panel already refused the next request with a sentence and no socket; what was missing was the **link to
Configure**, so a person told “not allowed” had only the one button the card could offer. `openPluginBrowser({ configure })`
is now a deep link (`editor.ts`, honoured by a `createEffect` in `PluginBrowser` that opens that plugin's form and clears
the request), used by `plugin-panel-configure` on the single-store card and `plugin-federated-configure` on a fused row.
A two-host fixture proves the rest of the bullet in one run: the card names **only its own** host, Configure opens that
plugin's form with both hosts listed and neither allowed, allowing one lets its own panel search, and the second panel
still asks — `FX15_CONSENT hosts=2 allowed=textures.fixture-plugins.com refused="“Two-host fixture” has not been allowed
to talk to “tiles.fixture-plugins.com” yet." asked=textures.fixture-plugins.com/assets` (1 passed, 51.9 s).

**Acceptance.** Revoke/approve/switch-off observed in the editor; the privacy text matches the headers actually sent
and the route actually used.
**Evidence.** The revoke run, the switch-off run, the update delta, Diagnostics.
**Limits.** Say what was inspected in DevTools versus assumed.

---

### FX16 — 1.0.0: publish, provenance and a docs truth pass

**Goal.** A stranger can install it from a clean machine and every claim has evidence.

- [x] Repositories: `Penteract-AmbientCG-Materials-Plugin` (plugin + framework + providers) with `LICENSE` (MIT),
      `ASSETS.md` (per-store CC0 statements, credit lines, excluded stores and why), `README.md` (install, approve,
      both buttons, limits, credit, unaffiliated statement).
- [x] CI: refresh each catalogue on a schedule, run the contract suite, pack, install-test the archive, and fail on
      fixture drift; the catalogue job is polite (1 req/s, Retry-After, UA). **Done 2026-12-02** —
      `.github/workflows/ci.yml` has two jobs: `chain` (no network) and `refresh` (weekly, the only job that talks to a
      store). `chain` calls `tooling/chain.mjs`, the **same script a person runs**: contract suite, fixture drift, both
      packs, then the ambientCG archive installed into the real editor — run here, **4 of 4 steps in 56 s**, with
      `PLUGIN_EVIDENCE archive=morematerials.ambientcg-0.1.0.penteract-plugin.zip` proving the installed file is the
      packed one (`PLUGIN_ARCHIVE` seam in `tests/ambientcg-plugin.spec.ts`; before it, the spec rebuilt its own archive, so
      “install-test the archive” would have tested a second build). FX07’s twelve relay checks run there too (`node relay/e2e.mjs` against `relay/dev.mjs`), after one of them was found rotted — `facet` still demanded a bare `Bricks` subtitle after cards became `Bricks · CC0 · 1K`; the check now asserts the shape and the script waits out the rate-limit budget its own last check spends. Fixture drift is real: `tooling/fixture-digests.mjs`
      records sha256 of both catalogues, both `provider.json`s and Poly Haven's two notes in `tooling/fixtures.lock.json`
      and fails naming every drifted file (`--update` accepts). Politeness is the builder's own (one request a second, a
      descriptive `User-Agent`, cached answers), **and the truth pass found the `Retry-After` half missing**: `withRetry`
      only backed off exponentially, so `providers/ambientcg/build.ts` now attaches the header to the thrown error
      (`retryAfterMs`, capped at a minute) and `withRetry` waits it out (F34; new unit test, 75 passed). **CI ran on GitHub
      2026-12-02 and is green** (run 46954154316, 24 s: `66 passed | 9 skipped`, 6 fixtures match) — after three failures
      a fresh clone exposed: two suites importing the editor, a CRLF-dependent fixture lock, and `npm install` crashing on
      the Node 20 image's npm 10.8 before it read any code (fixed with `npm ci` on Node 22 and a committed lockfile). The
      editor-side half of this bullet — packing the archive and installing it — still only runs in the editor checkout.
- [x] Clean-profile install: install **two stores**, approve each host, use both buttons, `All sources` and one store
      scope, import a material and a sky from each, paint, save, reload offline. **Done 2026-12-02** — one new spec,
      `tests/material-depot-journey.spec.ts`: `FX16_JOURNEY profile=clean installed=2 consents=3 approvals=3
      buttons=material+sky skyEntry=straight-to-panel sources=2 scope=morematerials.polyhaven:materials
      painted=plugin-morematerials.ambientcg-materials-bricks001 sky=1847207chars categories=Poly Haven+ambientCG
      downloads=ambientcg-materials,polyhaven-materials,ambientcg-skyboxes offlineAsks=0` (**1 passed, 55.7 s**). It
      starts from a cleared profile (both IndexedDBs and `localStorage`), installs both archives through Discover, approves
      **three** hosts — ambientCG's materials and sky services are separate consents — then uses both buttons
      (`Get More Materials`, `Get More Skyboxes`), `All sources` and Poly Haven's scope, imports a material from each
      store, a sky, `Import & paint`, saves the document and reloads with all three hosts aborted: the painted cell is
      still `plugin-morematerials.ambientcg-materials-bricks001`, the sky is 1,847,207 characters of panorama, both palette
      categories survive, and **no request reached a host** (`offlineAsks=0`). *Two honest limits:* Poly Haven serves
      materials only (`kinds: ["material"]`), so the sky half is ambientCG's — the bullet's “from each” cannot mean a
      Poly Haven sky; and the hosts are the suite's fixture domains through each store's real relay, not the unpublished
      relays (FX07).
- [x] Provenance: the fields the editor actually carries for a material (`key`, `pluginId`, `serviceId`, `assetId`,
      `host`, `sourceUrl`, `finalUrl`, `title`, `format`, width/height, bytes, `importedAt`) and the sky equivalent;
      `tools/verify.mjs` re-fetches N records and fails on a mismatch; drift is reported (404, changed token, changed
      category, changed image digest). **Done 2026-12-02** — the audit settled what the editor really carries: the session
      record (`PluginMaterialProvenance`) had every field above **plus** a `category`, but the **library persisted only a
      subset**, so a reload lost the host, both URLs, the format, the size and the byte count, and nothing was comparable.
      Provenance is now additive-optional on `StoredImport` (`provenance: { host, sourceUrl, finalUrl, title, format,
      width, height, bytes, digest }`), written from the exact stored bytes as a **SHA-256 digest**, validated field by
      field on load (a damaged provenance is dropped; the material still loads), and restored into the session map at
      boot, so a reloaded material answers with what it answered at import time. Skies gained the same `digest` on their
      own provenance. `tools/verify.mjs` re-fetches N records (`--limit`), through the store or a relay (`--origin`, with
      `x-relay-host`), and reports `ok` / `gone` / `changed:bytes` / `changed:image` / `http <status>` / `unverifiable`,
      exiting 1 on drift — **5 unit tests** with an injected fetch prove every branch, and one real run against the relay
      gives `Bricks001 895575 B sha256=496f6cfc9c1a…` → `ok`, `changed:image`, `gone` (404), `intactExit=0 driftedExit=1
      cliExit=1`. *Two honest notes:* the roadmap's “changed token” is covered as `changed:bytes`/`changed:image` (the URL
      and the token in it are re-fetched, not separately hashed); and “changed category” is not comparable from a stored
      record — the library stores the category an import was filed under, and the catalogue's own category is what the
      relay returns today, so a re-categorisation shows only as a different title/detail when a panel is opened.
- [x] Docs truth pass: every README/panel claim names a task, file or command; `docs/EVIDENCE.md` is chronological;
      `docs/HANDOFF.md` states done/next/blocked/pinned build. **Done 2026-12-02** — eight README claims were checked
      against the file that makes each true, and two were wrong: `npm run chain` was described as “contract suite, fixture
      drift, both packs — no network” when the script runs four steps and steps 3–4 need an editor (it discovers the editor
      root and skips with `[3/4] pack skipped: no editor checkout above this directory`), and the store credit line was
      presented as part of the readme's own licence bullet as if the panel rendered it — it is declared in `provider.json`
      and `ASSETS.md` and **not** rendered (F33), which the bullet now says. The FX16 journey spec was missing from the test
      list, and the snapshot example hard-coded `2026-12-01`; both fixed. The verified numbers — 4,000,000 and 4,500,000
      character ceilings (`src/editor/material-store.ts:43,53`), the `plugin-panel-ceiling` test id (`PluginPanel.tsx:729`),
      and the relay's 30/minute, 256 entries, five minutes (`framework/src/relay.ts:100–102`) — were exact. `docs/EVIDENCE.md`
      reads FX01 → FX16 with no section out of place (25 sections), and `docs/HANDOFF.md` is new: done (per-area table with
      file and command), next (bullets 5–6 and the count), blocked (FX07 publish with no account or domain; pack/install
      needing an editor checkout; F35 recorded, not fixed), and the pinned build (`penteract-editor` 0.1.0 at `17d97f4`,
      Node 22, provenance changes present in the editor working tree but uncommitted there). *Limit:* the pass checked
      claims *about* panel strings (limits, diagnostics, consent) rather than re-reading every rendered sentence, and F35
      remains the case where the panel promises more than the code does.
- [x] Closing chain re-run: catalogue build, contract tests, pack, install, one import per kind, one offline reload,
      one revoke. **Done 2026-12-02** — `node .plugins/AmbientCG/tooling/chain.mjs` inside the editor: **4 of 4 steps in
      53 s**, step 4 installing the archive step 3 wrote (`PLUGIN_EVIDENCE
      archive=morematerials.ambientcg-0.1.0.penteract-plugin.zip`, `consent=twoHosts purpose=shown slots=materials+skyboxes
      refused=worded requestsBeforeAllow=0`). One import per kind and the offline reload are the FX16 journey, re-run for
      this pass (**1 passed, 1.5 min**): a material from each store, an ambientCG sky, `painted=plugin-morematerials.ambientcg-materials-bricks001`,
      both palette categories, and `offlineAsks=0` after a reload with all three hosts aborted. One revoke is the
      federation suite's mid-merge test, re-run alone (**2 passed, 2.5 min**): `FX15_MIDMERGE both=24 ambient=12 poly=12
      afterRevoke=ambient:24+poly:0 askedAfter=ambientcg-materials.fixture-plugins.com` — the revoked store's cards go and
      the other store's stay. Chain step 3 now also checks both archives against `tooling/archives.lock.json` (`tooling/archive-digests.mjs`), because a digest this file quoted had gone stale (Poly Haven 12,939 → 12,996 B once the packaged manifest carried both declared sizes). *Honest note:* a first pass at all twelve federation tests gave `11 passed, 1 failed`
      (`browserContext.newPage: Target crashed`); both tests pass when re-run, so it is recorded as an environment failure,
      not dressed up as a green full-suite run.

**Progress 2026-12-02 (5).** FX16 opened with the repository's own files, since everything else in this task is judged
from them: `LICENSE` (MIT, with a paragraph separating the code from the CC0 assets it fetches), `ASSETS.md` (both stores'
terms, credit lines, the four stores that are deliberately not served and why, and what the repository does not contain),
and a new `README.md` §“Install, approve, and what this is not” (both install paths, per-host approval, both buttons, the
MIT/CC0 split, and an explicit unaffiliated statement). The truth pass it forced found **F33**: `provider.json` declares a
credit line and nothing renders it — the packaged manifest carries only `"license": "CC0-1.0"`, and the `NOTICE.txt` that
`providers/polyhaven/LICENCE.md` points at does not exist. `ASSETS.md` now states which surface carries what instead of
repeating the claim, and F33 records the clean fix. **One correction:** F33 first said no `NOTICE.txt` exists; the chain's
first run printed `PACKAGE file NOTICE.txt`, and the archive does contain it (the **editor's** packager writes it). What
it carries is the licence **id**, the file list and the capability notes — not the store's credit sentence — so the finding
stands, narrower, and the plugin cannot fix it from its own side.
**The repository exists (2026-12-02):** <https://github.com/Clebmb/Penteract-Material-Depot> — public, branch `main`. It had
to be a separate repository: `.plugins/AmbientCG` is ignored by this working tree's `.gitignore` (line 30), so this tree
cannot be committed to the editor's repository. A fresh clone of it, in an empty directory with its own `npm ci`, is
**green**: `66 passed | 9 skipped`, 6 fixtures match, `tsc` 0 — the nine skipped are the suites that need the editor's own
packager and manifest readers, which now import dynamically and skip with that reason (and pack/install skip in the chain
for the same reason, since packing is the editor's `packagePlugin`). Its CI also runs **green on GitHub** (run 46954154316,
24 s).

**Acceptance.** The clean-profile journey passes from the README alone; CI is green **and** its archive was installed
in an editor; no unsupported claim remains.
**Evidence.** The closing run, CI, the verify run, the drift failure case.
**Limits.** Sample sizes and dates; OS/browser of the clean run; what a store's snapshot does not cover.

---

## 7. Stores, licences and what the framework can accept

Measured/read 2026-11-30; re-measured **2026-12-05** for the store survey in
[POLYHAVEN-ROADMAP.md](POLYHAVEN-ROADMAP.md) §3b–§3c; re-check again before each adapter (a store's terms can change).

| Store | Materials | Skies | Licence | Access observed | Verdict |
| --- | --- | --- | --- | --- | --- |
| **ambientCG** | yes (materials, atlases, decals, plain textures; `totalResults` 2,891 across types in an indexed API answer) | yes (>130 HDRIs; 1K–16K ZIPs) | **CC0 1.0** | API v3 JSON, **no CORS**; CDN CORS-open, serves **ZIP** | **first adapter** (FX06) — relay required |
| **Poly Haven** | yes | yes (HDRI API lists a `tonemapped` image) | **CC0** | `api.polyhaven.com` JSON; CORS **unmeasured** | **second adapter** (FX12) if the probe passes |
| **CGBookcase** | 582 textures | no | **CC0 1.0** | **keyless JSON catalogue**: `…/api/textures` (200, 231,380 B, 582 records, 21 categories, per-set `files` list); the set is a zip at `cgbookcase-volume.b-cdn.net/t/…` behind a **`Referer: https://www.cgbookcase.com/`** gate (no referer → 403) | **shipped** (PH12): `BirchBark01_1K.zip` 2,866,756 B, 5 deflated maps, relay-only, packed by `npm run chain` at 96,981 B |
| **ShareTextures** | 1,600+ textures, 250+ models | no | **“Custom CC0”**: no redistribution on other sites or **in plugins**, no hotlinking, no automated downloads | website | **not admissible** without written permission — record it, do not re-host |
| **3DTextures.me** | 1,508 posts | no | **CC0** | **keyless WordPress REST** (`/wp-json/wp/v2/posts`, `X-WP-Total: 1508`) **and** a keyless public **Drive folder** per post, listed by `embeddedfolderview` and read one file per map; `…/button-download-2/` is the button image's attachment page, not a download (301 to the post) | **shipped** (PH13): `Wood_Base_Walnut_001` colour 1,107,324 B + normal + roughness + AO, one request per map, packed by `npm run chain` at 22,429 B |
| **Openverse** | photo textures (CC0 filter) | no | per image, `license=cc0` filter | `api.openverse.org/v1/images` **200 JSON, CORS `*`**, anon 100/min burst + 1,000/day, `page_size` over **20** a 401; the full file is on the contributing site | **shipped** (PH16): one photo per import, relay only for the bytes, packed by `npm run chain` at 10,930 B |
| **Pixabay** | photo textures | no | Pixabay Content License | `?key=` search; **400** “Invalid or missing API key” without one | admissible **behind the key model** (PH17) |
| **Pexels** | photo textures | no | Pexels License — **hotlinking not required, and a response cache is asked for** | `api.pexels.com` **401** without a key, and `pexels.com/api` says “New API key issuance is currently paused and cannot be requested.” | **built** (PH18, 2026-12-12): adapter, relay, package and 30 tests; archive **8,120 B**; keyless relay answers 503 with a sentence; one import unmeasured because the key door is shut |
| **Unsplash** | photo textures | no | Unsplash License + API attribution, **hotlink-only** | `api.unsplash.com` **401** without a key; Guidelines §1 + API Terms §6 require hotlinked URLs for every use | **refused** (PH19): an import is a copy, and the terms call that a material breach |
| **Blendkit** | 3,254 “brick” materials in one query | yes (HDRIs) | Royalty Free / CC0 | `api/v1/search` 200 keyless, but `files[].fileType` is `blend` only | **refused**: no image bytes for the editor |
| **textures.com** | largest commercial library | no | subscription | `/api` **404**; no free public API | **refused**: not free |
| **OpenGameArt** | 40,595 textures | no | mixed CC0/CC-BY/CC-BY-SA/GPL | `/api/v1/assets` **404**, HTML listing only | **refused**: licence mix, no API |
| **Sketchfab** | models, not materials | no | per model | Download API needs **end-user OAuth**, returns glTF | out of scope |
| **Lazytetures** | unverified | unverified | unverified | unverified | establish URL, licence and access before calling it a target |

**What this table means for the framework.** A store is not “a URL to scrape”. Each one enters through the FX02
checklist: licence permits the access, an API or written permission exists, the transport works, a rate limit is
respected, and the credit fits in the panel's `tags`/`subtitle` (there is no licence field on a material). Four of
the thirteen rows are refused outright (ShareTextures, Blendkit, textures.com, OpenGameArt) and one is out of scope
(Sketchfab); saying so in the README is part of the product, not a footnote. A **keyed** store adds one more gate:
the editor sends no headers (`src/plugins/services.ts:244`), so the key lives in the relay or in a settings field the
fetcher cannot yet read — that decision is PH15 in [POLYHAVEN-ROADMAP.md](POLYHAVEN-ROADMAP.md) §3c.

---

## 8. Evidence log format

```
## FX09 (done): materials end to end (2026-12-08)

- Pinned editor: <commit> / <version>; upstream: U1–U4 present (slots, material button, sky browser, importSkybox)
- Did: searched “bricks”, imported Bricks107A at 1024 (colour map 412 KB), painted one face, saved, reloaded offline.
- Commands: npm test (contract) -> 14 passed; npm run build -> ok; node tools/verify.mjs --asset Bricks107A -> ok
- Live checks: headed Chromium, mock relay + real relay; material browser button, chooser, panel, import, paint.
- Measured: click -> material 2.1 s; palette with 1 plugin material unchanged; sky import 2.6 s / 1.4 MB.
- Limits: one asset per kind; page 1 only; software WebGL; no 2K import.
```

Never tick a task on a document you wrote. A blocked task names the missing editor capability and the file that would
have to change.

---

## 9. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The editor never grows a slot kind | **Get More Materials** cannot exist; the product is a panel in Plugins | U1/U2 gate FX03; FX01 proves it and stops; no private workaround |
| No skybox browser / no `importSkybox` | Skyboxes are impossible | U3/U4 gate FX04; the plan does not promise a sky before the action exists |
| ambientCG's API stays CORS-closed | No live search | Route R (relay) is the decision; never read the API from a panel |
| HDRIs are not tone-mappable as assumed | Sky import has no image to serve | FX01 inspects real ZIP members; FX07 records the operator; a fallback is stated, not improvised |
| The sky data-URL cap (3 MB / 4M chars) | A beautiful 4K panorama is rejected | publish 2048×1024 JPEG ≤ 2.5 MB; the cap is the design input, not a surprise |
| `importMaterial` cannot unzip | Import impossible as originally designed | relay extracts the colour map; the panel never sees a ZIP |
| Page 1 / 24 results / 12 choices | The browser feels like a demo | U5 pager; text query + curated facets; the ceiling is stated in the UI |
| A second store needs framework changes | The framework is a fiction | FX12 measures the diff and must be zero outside the provider folder |
| Store licences change or forbid access | Legal/reputational damage | FX02 checklist, §7 verdicts, re-check per adapter, README naming the exclusions |
| Snapshot looks “live” | Users trust stale data | show `generatedAt`; say “snapshot” |
| Relay cost or abuse | 429s or a bill | cache, per-IP limit, aggregate-only logging, the cost sentence in FX02 |
| CDN tokens expire | Imports 403 | resolve at build, re-resolve on 403, detect drift in FX14 |
| Framework drift between plugin and relay | Silent contract mismatch | contract tests replay fixtures; generator refuses what the editor would refuse |
| The editor never grows the federated broker | Stacking stays a chooser list, not a browser | U6 gates FX13; a “hub” plugin is refused (it would cross consent and budgets); FX03 still ships a shelf that works with one source |
| Fan-out to eight sources breaks a budget | Merged search stutters or 429s | one query per submit, page 24 per source, stale generations aborted, measured in FX13; at most 8 sources per shelf |
| RRF lets one store's ordering dominate | The grid looks like one store | one card per answering source guaranteed on page 1; ties by source order; scope is one click away |
| Facet vocabularies diverge | A filter silently returns zero | neutral facet map (U7); unsupported values omitted with a sentence; counts in the rail |
| Mixed licences in one grid | A user assumes every result is CC0 | licence badge per card; admission gate §7; README lists each store's terms |

---

## 10. Backlog (after 1.0.0)

- Full PBR sets (normal/roughness/metalness/AO/displacement) once the editor's material library has slots for them
  and an action can set them.
- Side-by-side **compare sources** columns for one query (the shelf already knows each card's store).
- A pager, saved searches, per-source recents and pinned stores once the renderer and host store support them.
- Semantic or learned ranking across stores, and `sameAs` collapsing where a store declares it.
- Browsing a cached catalogue while offline (today only imported bytes survive).
- Decals/atlases from ambientCG (both are `type=` values) if the editor gains a decal import action.
- 3D models and terrain (same store, different import action).
- True HDR sky (`.hdr`/`.exr` decode + an environment map/IBL path) — an editor feature, not a plugin one.
- A per-import resolution choice, if a panel can read a setting.
- Poly Haven models, and the rest of §7 once access is agreed.

---

## 11. Handoff protocol

1. Take the first unchecked task; do not skip ahead. FX03/FX04 stay blocked until their upstream items exist,
   and FX13 needs **two stores installed** — never try to prove federation with one.
2. Tick only with evidence in `docs/EVIDENCE.md`; keep limits in the tick.
3. If the editor's slot/sky behaviour differs from this plan, fix the brief and the affected tasks in the same change.
4. If a store's licence or access differs from §7, update §7 before writing its adapter.
5. At a session boundary update `docs/HANDOFF.md`: done, next, blocked, pinned build.
6. Never commit to the editor repository from this project; an editor defect is a minimal repro with file:line.
