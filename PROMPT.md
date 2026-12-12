# AmbientCG Materials — build brief for the implementing agent

> **Name (2026-12-01):** the project is **Penteract AmbientCG Materials Plugin**, repository
> `Penteract-AmbientCG-Materials-Plugin`, manifest id **`morematerials.ambientcg`**, display name “AmbientCG
> Materials”. Only the name and the repository moved: the id namespace stays `morematerials` so the identity strings in
> `ROADMAP.md` G6 do not move. The plan lives at `.plugins/AmbientCG/` (moved from `.plugindev/FindTextures/` on
> 2026-12-01), which Penteract ignores because the plugin becomes its own public repository.
>
> **Written against (2026-11-29):** Penteract commit **`d99ea2b`** (2026-11-26) **plus the uncommitted
> PL11.01–PL11.12 working tree** this brief was checked against on 2026-11-29. Editor version `0.1.0`. The phase is
> not on a commit yet, so re-pin the commit and re-check §2 when it lands; `ROADMAP.md` FX01 records the same pair.
>
> **Scope change (2026-11-30):** the product now has two entry points — **Get More Materials** in the material
> browser and **Get More Skyboxes** in the skybox browser — plus skyboxes, plus a provider-neutral framework so a
> second store is an adapter. None of the three exists in the 2026-11-29 build: there is no slot contribution kind, no
> skybox browser and no sky import action. `ROADMAP.md` §3 lists the gap with file:line and §4 lists the upstream
> tasks (U1–U5). Read `ROADMAP.md` first; it supersedes the material-only framing of §1, §5 and §11 below.
>
> **Re-measured 2026-12-01 (FX01, [docs/CAPABILITIES.md](docs/CAPABILITIES.md)).** The editor now has **U1–U5**: the
> `slots` kind (`src/plugins/manifest.ts:144`, 31 kinds), **Get More Materials** on all six mounts, `SkyBrowser`,
> `importSkybox` (`src/plugins/panels.ts:26`) and panel paging. **U6 shipped too** (`src/plugins/federation.ts`:
> one request per source, 8 s each, RRF, a first-page seat per source), so a merged `All sources` is buildable once
> **U7** (neutral facets and counts) exists — U7–U10 are still absent. ambientCG answers with `totalResults` **2,047** materials and **440** HDRIs; its HDRI ZIP
> already carries a **tonemapped 1024×512 JPEG**, so §5's tone-mapping step is an extraction, not an operator.
>
> **Stacking decision (2026-11-30):** the two buttons and the menu they open belong to the **editor**, not to the
> first plugin installed. Every store plugin is a **source**; with two or more installed, **All sources** is one
> merged, ranked grid (reciprocal rank fusion) with source badges, per-source counts and a rail that narrows to one
> store. A plugin may never host the menu, own the entry point, or query another plugin's host — federation is host
> behaviour (ROADMAP D1–D6, S1–S10, upstream U6–U7).

You are building **Penteract AmbientCG Materials Plugin**, a public Penteract plugin that puts **online, searchable
ambientCG catalogues inside the editor**: **Get More Materials** on the material browser and **Get More Skyboxes** on
the skybox browser. A user clicks one, searches ambientCG's CC0 library, previews a result, imports it, and paints
with it or makes it the sky — without leaving Penteract and without downloading a pack first. The same code is the
framework for later stores: one provider adapter per plugin, no forks.

**Tag: `utility`** (plus `ui`, which the panel contribution requires). It is a workflow plugin, not a content
pack: it ships no materials of its own.

This is the fourth revision of the brief. The first described bundled, pre-packed materials because the plugin
system had no network and no plugin UI; the second assumed a static catalogue could answer a panel's search box; the
third added the two browser entry points, skyboxes and the provider framework. This one adds **stacking**: a host-owned
shelf, one source per store, and a fused `All sources` grid. It depends on upstream capability that does not exist yet
(items 7–8 above). If PL11 is not in the editor build you are working against, **stop** — you cannot build this
product by reverting to packs.

`ROADMAP.md` beside this file is the ledger. Read it and §2–§5 before writing code.

---

## 1. Mission in one paragraph

Add **Get More Materials** to the material browser and **Get More Skyboxes** to the skybox browser; each button opens
an in-editor catalogue that searches a store through a relay this project operates, previews a result, and turns the
one the user picks into a real Penteract material or sky with its bytes stored locally and its provenance recorded.
ambientCG is the first store; every store-specific line lives under `providers/<id>/`, so a Poly Haven, CGBookcase or
3DTextures.me plugin is an adapter plus a licence row, not a fork. The first store installed creates the shelf; every
later store **stacks** onto it, and `All sources` fuses their results into one ranked grid while the rail still
separates them by store. Search is online — the editor cannot read ambientCG's API (§3) — and imported bytes survive
offline. No editor-side JavaScript ships in the plugin, and the plugin never handles credentials.

---

## 2. The editor capability you are building on (PL11)

Read these before anything else, in a Penteract checkout pinned to a recorded commit:

| Path | Why |
| --- | --- |
| `docs/PLUGIN-NETWORK.md` | The measured CORS map, consent model, GET-only rule, SSRF guards, budgets |
| `docs/PLUGIN-FORMAT.md` §5–§6 | Manifest v2: `services`, `panels`, their payload shapes and limits |
| `docs/PLUGIN-TRUST.md` | What the consent sheet promises, and what is still not contained |
| `docs/PLUGIN-AUTHORING.md` | Commands and the generated types for a v2 project |
| `src/plugins/services.ts` | The descriptor reader and JSON mapping |
| `src/plugins/panels.ts` (or `src/app/PluginPanel.tsx`) | The declarative panel schema the renderer accepts |
| `src/plugins/actions.ts` | The closed action vocabulary, including `importMaterial` |
| `src/app/MaterialBrowser.tsx`, `src/app/EnvironmentPanel.tsx`, `src/app/DecalPanel.tsx` | The surfaces the two buttons must appear in, and the only searchable image browser (`DecalBrowser`) to model a skybox browser on |

PL11 shipped through PL11.12 on 2026-11-29 (`d99ea2b` plus the uncommitted PL11 tree). If a file above is missing
or has a different shape in the build you pinned, record the exact gap in `docs/EVIDENCE.md` and mark every task
blocked on it. Do not implement a private variant in the plugin repository — the editor owns the fetch,
the consent and the material registration.

### Hard constraints, as shipped (match [PLUGIN-NETWORK.md](../../docs/PLUGIN-NETWORK.md) N1–N12)

1. **The editor fetches; the plugin declares.** Up to **8** https hosts per manifest, each
   `{ id, host, label, purpose }`; the `host` is a bare public name (no port, path, userinfo, `localhost`, IP literal
   or single label). The person allows each host per scope/plugin/host; a revoke refuses the **next** call. One
   global **Plugins → Settings → “Plugins may use the network”** switch (default On) refuses every call before a URL
   is parsed, aborts requests in flight and never changes an approval.
2. **GET only.** No body, no `Authorization`, no cookie, no custom header (`Accept` is the only one set),
   `credentials: "omit"`, `referrerPolicy: "no-referrer"`, `cache: "no-store"`. A host that needs a key or a
   header is out of scope.
3. **Budgets are hard stops:** 20 s per request; **2 MB** for a JSON answer and **8 MB** for an image, counted as
   they stream; **30 requests/minute per host** (burst 5, one shared bucket); **4 in flight per plugin, 8 in all**;
   at most **3** redirects, same host only. There is **no** session-wide request or byte cap — Diagnostics counts
   them, it does not refuse.
4. **Answers are data.** JSON only when the content type is `application/json`, `text/json`, `text/plain` or `+json`
   and the body parses as an object/array (depth ≤ 32); markup is refused by name, and panel text is rendered as
   text nodes. An import accepts only **PNG, WebP or JPEG by magic bytes**, 64×64–4096×4096 px. A CORS block is one
   named sentence, never a bare `TypeError`.
5. **No downloaded editor JavaScript.** No `entry`, JSX, HTML, CSS or script hook; the action vocabulary is exactly
   `importMaterial` and `applyMaterial`. A package's `scripts/` has no network and cannot drive the panel.
6. **What a panel can actually do:** one search field, up to **4** filter selects (≤ 12 choices each, ≤ 4 actions),
   results → one detail pane. The renderer pages through **More results** (one page at a time, ≤ 24) and has **no
   access to settings**;
   descriptors cannot read a setting. Query text and filter values become query parameters, so **the server must
   implement search and filtering** — a static file is returned unchanged and cannot.
7. **Missing capability this brief depends on (measured 2026-11-30).** No contribution kind puts a button on an editor
   browser (`PLUGIN_CONTRIBUTION_KINDS` has 30, none of them a slot); `PLUGIN_PANEL_ACTIONS` is exactly
   `importMaterial`/`applyMaterial`; the sky is a data URL chosen from the image library, with no browser. Upstream
   tasks U1–U5 in `ROADMAP.md` §4 add a `slots` kind, the material-browser button, `SkyBrowser`, `importSkybox` and a
   pager. They are **proposed, not queued**. If the pinned build lacks them, the plan stops at FX02.
8. **No federation in the panel renderer (measured 2026-11-30).** A panel is bound to exactly one service and one host
   (`PluginPanel.tsx:139` builds a single search path), filters are provider `param`s with no shared facet id, and
   import hard-codes `category: "Imported"` (`src/plugins/actions.ts:344`). One plugin therefore cannot show another
   store's results. The merged **All sources** view is host work (U6/U7); a “hub” plugin that queries other plugins'
   hosts is forbidden — it would cross their consent, hosts and budgets (D1, G19, S5).

---

## 3. The CORS reality that decides your data source

Measured 2026-11-29 with `Origin: http://127.0.0.1:5173`:

| Endpoint | Result | Consequence |
| --- | --- | --- |
| `https://ambientcg.com/api/v3/assets` | `200`, **no** `Access-Control-Allow-Origin`; `OPTIONS` returns no CORS headers | A browser **cannot read the API**. Do not design a direct live search against it. |
| `https://ambientcg.com/get?file=…` | `302` to the CDN, no CORS header on the redirect | Not fetchable from the page either. |
| `https://acg-download.struffelproductions.com/…` | `200`, `access-control-allow-origin: http://127.0.0.1:5173` | Asset **bytes are readable**, once you know the final URL. |
| CDN token in that URL (`PavingStones070_rcHX4DAB`) | identical across two requests | Resolved URLs can be stored and reused, subject to expiry. |

**HDRIs are in the same API and the same ZIP world.** `type=hdri` is a valid API value and ambientCG's HDRI assets
appear in `/api/v3/assets` with `1K`–`16K` downloads (for example `DaySkyHDRI069A_1K.zip`). The 2025-10-18
repackaging moved HDRI deliveries into ZIPs, so a skybox needs the same server-side unpacking as a material, plus
tone-mapping to an LDR equirectangular image the editor's `Image`-based sky path can decode (§5).

So there is exactly one supportable route for **search**, and one that is browse-only:

- **Route R — project-owned server (required for search).** A small stateless service (a Cloudflare Worker is the
  obvious shape) answers `/search?q=…&category=…` from a catalogue it holds, adds CORS and caching, and serves (or
  points at) the **image** an import fetches. Query reaches code, so search and filtering are real. The costs are
  hosting, an abuse limit and one privacy sentence saying whether queries are logged.
- **Route S — a committed static catalogue (browse only, not the product).** A scheduled job can read ambientCG's
  API server-side and commit `catalogue/index.json` to this repository, and `raw.githubusercontent.com` is a
  perfectly readable declared host. But the editor appends `?q=…` to the host and a static file ignores it: **the
  panel's search box would return the same page for every query**, and the filters would do nothing. That fails G1.
  Route S is a good **source** for Route R, not a delivery route.

Do **not** attempt: `no-cors` reads, JSONP guessing, scraping the gallery HTML from the page, a browser extension,
or proxying through a third-party CORS service.

**Bytes, as shipped.** ambientCG's download URLs are **ZIPs** (`…_1K-JPG.zip`), and the editor's `importMaterial`
accepts **one image** — it never unzips, and the plugin ships no code that could. So the project's server must
extract the `Color` map and publish a PNG/JPEG (≤ 4096 px, ideally ≤ 2 MB) at the URL the descriptor's
`download.path` names, on a host the manifest **declared**. If the project cannot run a server at all, stop and
ask: the shipped editor cannot import ambientCG's ZIPs, and the fix would be an editor action, not a plugin.

Two hosts are the normal shape only when the search JSON and the images live on different names: `ambientcg-materials…`
for search and `raw.githubusercontent.com` for published images. One host serving both is simpler and one approval.

---

## 4. What the plugin declares

Manifest v2, roughly:

```json
{
  "format": "penteract-plugin",
  "manifestVersion": 2,
  "id": "morematerials.ambientcg",
  "name": "AmbientCG Materials",
  "version": "0.1.0",
  "summary": "Search ambientCG's CC0 materials and skyboxes inside Penteract and use them.",
  "author": { "name": "…" },
  "license": "MIT",
  "icon": "icons/icon.png",
  "tags": ["utility", "ui"],
  "services": [
    {
      "id": "materials",
      "host": "ambientcg-materials.example.com",
      "label": "AmbientCG Materials",
      "purpose": "Search AmbientCG Materials and fetch what you choose to import."
    },
    {
      "id": "skyboxes",
      "host": "ambientcg-skyboxes.example.com",
      "label": "AmbientCG Materials",
      "purpose": "Search AmbientCG Materials and fetch what you choose to import."
    }
  ],
  "contributes": { "services": "services/", "panels": "panels/", "slots": "slots/" }
}
```

Rules you must respect:

- **One declared host per panel** (measured in FX05): a panel's `service` must be a manifest service id, the
  service descriptor's `id` must equal it, and the manifest refuses two services on one host — so materials and skyboxes are
  two host names pointing at the one relay. A single host cannot carry both panels.
- `id` is `morematerials.<store>`; `penteract.*` is reserved. The `morematerials` segment is the id namespace, not the
  display name (renamed to “AmbientCG Materials” on 2026-12-01), so it stays put. One
  plugin per store, so `morematerials.ambientcg` and `morematerials.polyhaven` can coexist in one profile.
- **`utility` first, `ui` second.** `ui` is required because `panels` is a `ui` contribution; do not try to ship a
  panel under `utility` alone. Do not declare `material` — you ship no `materials/` payloads.
- Do not declare a `requires.penteract` range that excludes the build you tested (the editor is `0.1.0` today;
  omit the field or use a verified range).
- `entry` must be absent or `null`.
- The purpose sentences are shown to the user verbatim. Write them as what the request does, not as marketing.
- The editor has one global **Plugins may use the network** switch that overrides every host you declare
  (`PLUGIN-NETWORK.md` §N4). An approved host is not a guarantee a request happens: design the panel's
  switched-off state separately from its not-approved state.
- **No settings in 0.1.0.** `settings` is legal in a v2 manifest (≤ 32), but only plugin code can read one
  (`ctx.plugin.settings`) and this package ships no code — a panel and its descriptor have no access. So a
  “resolution” or “default category” setting would render a Configure form that changes nothing. An import size is
  fixed by the image the server publishes; a per-import choice needs an editor task first.

### Panel and service payloads

These are the shipped schemas (`docs/PLUGIN-FORMAT.md` §5). `services/index.json`:

```json
{ "id": "index", "service": "relay",
  "search": { "path": "/search", "query": "q", "page": { "param": "page", "size": 24 },
              "resultPath": "assets",
              "fields": { "id": "id", "title": "name", "subtitle": "category",
                          "image": "preview", "tags": "tags" } },
  "detail": { "path": "/assets/{id}", "fields": { "id": "id", "title": "name", "subtitle": "category" } },
  "download": { "path": "/assets/{id}/color.png", "tileUnits": 4 } }
```

`panels/index.json`:

```json
{ "id": "index", "title": "AmbientCG Materials", "service": "index",
  "search": { "label": "Search ambientCG", "placeholder": "bricks, rock…" },
  "filters": [{ "id": "category", "label": "Category", "param": "category",
                "choices": [{ "value": "Bricks", "label": "Bricks" },
                            { "value": "Rock", "label": "Rock" }] }],
  "actions": [{ "id": "import", "label": "Import", "action": "importMaterial" },
              { "id": "apply", "label": "Apply to selection", "action": "applyMaterial" }] }
```

Rules the reader enforces:

- A panel descriptor is `{ id, title, service, search: { label, placeholder? }, filters, actions }`; `filters` and
  `actions` are required arrays (possibly empty).
- A service descriptor's keys are `id`, `service`, `search`, `detail?`, `download?`. `search` is
  `{ path, query?, page?: { param, size }, resultPath, fields }`; `path` starts with `/` and may contain `{query}`
  and `{page}`; `detail.path` and `download.path` may contain `{id}`. `page.size` is a budget of at most 24.
- `fields` may name only **`id`, `title`, `subtitle`, `image`, `tags`, `detailUrl`, `tileUnits`** — `id` and `title` are
  required. `tileUnits` is a card's own scale, so a store that publishes a physical size can say so per asset. There is **no category or licence field**: put the category in `subtitle` and the licence in `tags`
  (for example `CC0-1.0`), or the detail line silently loses it.
- `image` and `detailUrl` must be absolute `https` URLs on a host the manifest declared. ambientCG's own page is
  **not** declared, so either omit `detailUrl` or serve an asset page from your relay; do not declare
  `ambientcg.com` just to satisfy a link.
- `download.path` is the only place import bytes come from, and it must answer with an image. `tileUnits` is a
  number 0.25–64 with two decimals (4 when omitted); a card's `fields.tileUnits` wins over it, so a brick and a plank
  can paint at their real scales.
- A filter's `param` is a query parameter the **server** must honour, and `search.query` names the text parameter.
  The renderer asks for one page at a time and shows **More results** when the descriptor declares `search.page`
  (shipped in PL13.05), so a store may promise paging.
- A slot descriptor is `{ id, slot, panel, source: { label, icon } }`: `slot` is `materials` or `skyboxes`, `panel`
  names a panel in the same manifest, and `source` is the label/icon the shelf shows. Several plugins may claim one
  slot by design: the **editor** owns the button, chooser, rail, merge, last-used memory and per-slot
  enable/order/default, and supplies the label (**Get More Materials**/**Get More Skyboxes**). A plugin never owns the
  menu. U1 (kind) and U6 (federated broker) in `ROADMAP.md` §4 own this.
- Federated filtering needs **neutral facets**: a filter choice may carry `facet` (shared id, e.g. `category`) and
  `neutral` (shared value, e.g. `bricks`), and a search answer may carry `total` and
  `facets: { [param]: { [value]: count } }`. Until U7 ships, filters are provider-specific and the shelf can offer
  them only in single-store scope.
- Import gets the card's `title` as the material name, the descriptor's `tileUnits`, and the editor's own
  `category: "Imported"`, `gloss: 0.2`, `metalness: 0`. There is no field for a licence, a category, a gloss or a
  metalness value on the material: show them in the panel, and record them in your provenance notes. Import hard-codes
  `category: "Imported"` at `src/plugins/actions.ts:344,358`, so every store's imports pile up together; U8 lets the
  category carry the store label. Never rename titles to fake grouping.

---

## 5. Import pipeline, budgets and what “online” means

1. Search is one GET to the relay (`/search?q=…&category=…`), a JSON answer capped at 2 MB. The **server** does
   the matching and filtering; the panel only supplies the text and the filter values.
2. The user opens one result: `detail.path` (`/assets/{id}`) returns the preview, category and licence text the
   panel can show.
3. **Import is one image, never a ZIP.** `download.path` (`/assets/{id}/color.png`) must answer with PNG, WebP or
   JPEG bytes, 64–4096 px, inside the 8 MB cap. The relay extracts the `Color` map from ambientCG's ZIP
   server-side (1 request/second, `Retry-After`, backoff, descriptive `User-Agent`), resizes it (start at 1024 px;
   512 if measurements say so), caches it and serves it. The panel cannot unzip anything and the plugin ships no
   code that could.
4. The editor builds the material itself: name from the card's `title`, `category: "Imported"`, `gloss: 0.2`,
   `metalness: 0`, `tileUnits` from the descriptor, plus provenance (host, source URL, final URL, bytes, dimensions,
   time). **Derived gloss/metalness from Roughness/Metalness maps is not possible in v2** — do not promise it; it
   needs an editor action first. Show the licence and category in the panel instead.
5. Imported bytes are stored locally by the editor, so the material keeps working offline and across reloads.
   **Verify that** with a real save → reload → reopen and with the network blocked; if it fails, that is an editor
   defect to report with a repro, not something to paper over here.
6. Never call the panel a live view of ambientCG unless the relay queries it live. If it serves a snapshot, show
   its `generatedAt` (in `subtitle`/`tags` if nowhere else) and say “snapshot” in the README.

**Identity and reinstall.** The material's palette key is `plugin-morematerials.ambientcg-<serviceId>-<assetId>`
(`PLUGIN-NETWORK.md` §7, where `serviceId` is the service **descriptor's** `id`, e.g. `index`): derive it from the
catalogue's asset id, never from the display title or the rotating
CDN URL. A re-import of the same asset must land on the same palette row and keep its index (`Updated`, not a
second entry); after an uninstall plus reinstall the same key must rebind, or a saved world shows a
missing-material notice where the user painted. Test that, do not assume it.

Per-import budget: one image per click, inside the editor's 8 MB cap — aim under 2 MB by publishing 1024 px JPEGs.
No batch import in v1.0 of this project.

**Skyboxes are a second kind of download, not a second pipeline.** A sky import fetches `download.path`
(`/assets/{id}/sky.jpg`) and needs an **equirectangular LDR** image: PNG/JPEG/WebP, 2:1 within ~2 %, 1024–8192 px
wide, ≤ 3 MB and ≤ 4,000,000 data-URL characters (the sky is stored in `environment.skyImage` as a data URL). The
relay tone-maps ambientCG's HDRI to a 2048×1024 JPEG at ≤ 2.5 MB; `.hdr`/`.exr` is never served, because the editor's
sky path decodes through `Image` and cannot read either. The `importSkybox` action (U4) writes the panorama to the image library and sets `skyMode: "panorama"` in one undo step.
True HDR, IBL and `.hdr` decode stay non-goals (§11).

**Stacking is host behaviour, not plugin behaviour.** With two stores installed, the editor calls each store's
search once, under that plugin's own consent, host and 30/min budget, and fuses the answers with reciprocal rank
fusion (`1/(60+rank)`), streaming partial results and routing detail/import to the card's owning plugin (U6/U7).
Your plugin contributes a panel, a slot with a `source` label/icon, and neutral facet mappings; it never sees another
store's query or bytes, and it must not try to reproduce the merged view itself. A result's size (`{size}`) and
per-asset `tileUnits` (U9/U11) shipped on 2026-12-09: a descriptor may declare sizes, and a card or descriptor may carry
a decimal 0.25–64, so a store need not paint every asset at one scale.

---

## 6. Licensing, credit and conduct

- ambientCG assets are **CC0 1.0**; redistribution and commercial use are allowed with no permission and no
  required credit (`https://docs.ambientcg.com/license`). Ship `LICENSES/CC0-1.0.txt` and state the licence in the
  panel's detail line for every asset.
- Use their suggested credit in the README and `ASSETS.md`: *Created using <asset name> from ambientCG.com,
  licensed under the Creative Commons CC0 1.0 Universal License.*
- Fetch server-side (the catalogue job) at a polite rate: one request per second, `Retry-After` honoured,
  exponential backoff, a descriptive `User-Agent` on the job (the *plugin* cannot set one — the editor's fetcher
  owns headers, and that is a deliberate limit).
- Naming the store in the product name (“AmbientCG Materials”) is fine, but do not use ambientCG's logo and do not
  imply that ambientCG makes or endorses the plugin. Say plainly in the README, the plugin summary and the panel that
  the plugin is Penteract's, and that ambientCG is the source of the materials.
- No telemetry. Search queries go to your catalogue/relay; if you run a relay, its privacy statement must say
  that queries are logged or not, in one sentence a user can read.
- **Access is a licence question, not a scraping question.** A store enters only if its terms allow the planned
  access: CC0 alone is not enough. ShareTextures' “Custom CC0” forbids redistribution in plugins, hotlinking and
  automated downloads, so it is excluded without written permission; CGBookcase and 3DTextures.me publish no API and
  need an agreed access route first. Record each verdict in the README and in `ROADMAP.md` §7 before writing an
  adapter.

---

## 7. Repository

Its own public repository, **`Penteract-AmbientCG-Materials-Plugin`** — that is the GitHub repository name as
requested on 2026-12-01, not a slugified suggestion. Suggested shape:

```
Penteract-AmbientCG-Materials-Plugin/
  README.md                 what it is, install, first search, limits, credit
  LICENSE                   MIT (plugin + tools)
  ASSETS.md                 CC0 statement, credit, per-asset provenance policy
  framework/                adapter contract, relay HTTP layer, catalogue builder, generator, contract tests
  providers/<store>/        provider.json, adapter, fixtures, licence row, generated plugin output
  plugin/                   the generated plugin project
    plugin.json             manifestVersion 2, tags ["utility","ui"], services, panels, slots
    icons/icon.png
    services/*.json         request descriptors (materials, skyboxes)
    panels/*.json           panel schemas (materials, skyboxes)
    slots/*.json            { id, slot, panel, source } — the two browser entry points
    LICENSES/CC0-1.0.txt
    types/                  optional declaration generated by `npm.cmd run plugin:types`
  relay/                    Route R: the shared, provider-neutral search/JSON/image service (a Worker)
  tools/                    catalogue generator, image extractor, verify script, pack wrappers
  docs/EVIDENCE.md          commands, outputs, limits, dates
  docs/SCREENS.md           the panel states: loading, empty, results, detail, error, not-approved
  .github/workflows/        schedule for the catalogue, validate/pack on PR
```

Tooling comes from the Penteract checkout (there is no standalone packer):

```powershell
npm.cmd run plugin:new -- "Browser" --root ..\Penteract-AmbientCG-Materials-Plugin\plugin --id morematerials.ambientcg
npm.cmd run plugin:validate -- ..\Penteract-AmbientCG-Materials-Plugin\plugin
npm.cmd run plugin:pack -- ..\Penteract-AmbientCG-Materials-Plugin\plugin --out ..\Penteract-AmbientCG-Materials-Plugin\dist\morematerials.ambientcg-0.1.0.penteract-plugin.zip
```

The project's own generator (`framework/`) writes `plugin.json`, `slots/`, `services/` and `panels/` from
`providers/<store>/provider.json`, so the CLI is a check on generated output, not the authoring surface.
```

**The CLI accepts v2 in this build (re-measure, do not repeat the old refusal).** On `d99ea2b` both commands were
v1-only (`manifestVersion must be 1, not 2.`), and PL11.13 recorded that. Plugin API 2 / CLI v2 shipped after it
(PL12.14), so `plugin:validate` and `plugin:pack` should accept this manifest — FX01/FX08 confirm it and record the
exact output. If a pinned build still refuses, say so in `docs/EVIDENCE.md` and install-test a store-only archive
(`plugin.json` at the root) rather than pretending the check ran.

Install in the editor with **Get Plugins → Add Plugin via Archive**, then approve each declared host on the consent
sheet before the panel can search. That consent step is part of the product, not an obstacle: design the empty
state around it (“Approve AmbientCG Materials' host to search ambientCG”). One host serving both JSON and images needs
one approval; two hosts each need their own.

---

## 8. Evidence rules

- Run the command; paste the real output and exit code. Never describe a spec you did not run as passing.
- Say whether a service was a mock or a real host, whether input was synthetic, and whether graphics were software
  WebGL.
- A panel that renders is not a panel that works: prove search, an empty result, an error, a refused host, an
  import, a paint, a save/reload with the network disabled, and a revoke.
- If a PL11 behaviour is missing or differs from this brief, fix the brief and the roadmap in the same change, and
  report the drift. Do not quietly build a workaround.
- Do not touch the editor repository from this project. Editor defects are separate, minimal repros with file:line
  and the exact command.

---

## 9. Definition of done

**0.1.0 — a working material browser.** **Get More Materials** appears in the material browser; search returns real
ambientCG assets from the relay; a result shows preview, category and licence (in `subtitle`/`tags`); one import
produces a material in the palette; it paints; it survives save/reload offline; revoking the host makes the panel
explain itself instead of failing silently; README covers install, consent, the archive and limits.

**0.2.0 — skyboxes and usable search.** **Get More Skyboxes** appears in the skybox browser; an imported HDRI becomes
the sky and survives a saved world offline; server-side filters (category, PBR set, sort) work; import time and
palette cost are measured in `docs/EVIDENCE.md`. Paging is available (U5 shipped as PL13.05: `search.page` plus
**More results**), so a store with more than 24 results may promise it.

**0.3.0 — stacking is real.** With two stores installed, **All sources** is one fused, ranked grid with source badges
and per-source counts; scope narrows to one store and keeps the query; a blocked store costs only its own cards;
detail and import route to the owning plugin; RRF order is stable and measured.

**0.4.0 — stack polish.** Imports group by store in the palette; import size and per-asset scale are honoured or
refused by name; multi-select import; `Import & paint`; a zero-source first run funnels to the store list.

**1.0.0 — publishable.** Public repo with the framework and per-store adapters, CI refreshing each catalogue and
validating the pack, a clean-profile install on a machine that has never seen it, provenance for every imported
asset (material and skybox), and no claim the evidence does not support.

---

## 10. First hour

1. Pin the editor commit; confirm PL11 exists (`docs/PLUGIN-NETWORK.md`, `services.ts`, `actions.ts`,
   `PluginPanel.tsx`). If not, write the gap and stop.
2. Run the CORS checks yourself (`curl -H "Origin: http://127.0.0.1:5173" …`) and compare with §3. Record what you
   measured, not what this file says.
3. Install a v2 sample or the editor's own test service plugin; approve a host; open a panel. You must see the
   consent and the fetch before designing the AmbientCG Materials panel.
4. Confirm the two entry points exist (U1–U4): a `slots` kind, a **Get More Materials** button on all six
   `MaterialBrowser` mounts, a skybox browser and an `importSkybox` action. Open each and see it. If any is missing,
   record the gap and stop — a panel in **Plugins** is not this product. For stacking, confirm U6/U7 as well: the host
   can fan the same query out to two panels and fuse the answers, and a filter choice carries a neutral facet id. If
   only U1–U4 exist, build 0.1.0–0.2.0 and stop before FX13.
5. Build the smallest thing that can answer a query (Route R: one Worker with 20 assets in a JSON file, 20 published
   material JPEGs and 20 tone-mapped sky JPEGs), then generate the plugin from a provider definition. Prove two
   queries and one filter. Import one material and one skybox. Paint, save, reload offline. If you only have a static
   catalogue, stop: its query box cannot work.
6. Only then start `ROADMAP.md` at FX01.

---

## 11. Non-goals

- Download-once material packs as the product. This brief applies only on a build with PL11 present; if PL11 is
  unavailable there is nothing to build here, and a pack is not a substitute.
- Editor-side JavaScript, `entry`, JSX/HTML/CSS in the package, or a private downloader.
- A “hub” plugin that owns the Get More menu or queries other plugins' hosts. Stacking is editor behaviour (D1, S5).
- A cross-store relevance score invented from titles. Merging is rank fusion over each store's own order (D6).
- API keys, accounts, OAuth or any credentialed host (v2 carries no credentials).
- Bulk import, a queue, or “download the whole library”.
- True HDR skies: `.hdr`/`.exr` decode, an environment map/IBL path and tone-mapped exposure are editor features.
  Skyboxes here are tone-mapped **LDR** panoramas by design (U4, and G9/G10 in `ROADMAP.md`).
- Re-hosting ambientCG's files, or a mirror.

---

## 12. Stop and ask when

- PL11 is absent, partial, or its payload schema differs from this brief.
- The pinned build has no `slots` kind, no material-browser button, no skybox browser or no `importSkybox` action.
  Those are upstream tasks (U1–U4); stop and report, never fake an entry point.
- The host has no federated broker (U6). Do not emulate `All sources` by having one plugin call another store's
  host, and do not ship a merged catalogue that hides which store an asset came from.
- Search is expected but the intended delivery is a static file — the editor's query is ignored by a static host,
  so that is a product decision, not a detail to paper over.
- Choosing Route R (a hosted relay) — that is a cost/privacy decision for the project owner.
- The installed CLI cannot validate or pack the package, or CI cannot check the archive that actually installs.
- A host you need refuses CORS and cannot be reached through the catalogue route.
- Imported materials do not survive a reload, and the fix is in the editor.
- ambientCG's terms or API change in a way CC0 does not cover.
