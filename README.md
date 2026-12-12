# Penteract Material Depot

One depot for CC0 materials inside Penteract: **Get More Materials** opens a shelf whose sources are installable store
plugins, and **All sources** fuses them into one ranked grid. Today the shelf carries [ambientCG](https://ambientcg.com)'s
materials and skyboxes and [Poly Haven](https://polyhaven.com)'s textures; each store is its own plugin with its own host,
consent prompt and request budget, so adding a third is an adapter rather than a fork.

Pick a material and it becomes a palette entry you can paint with; pick a sky and it becomes the panorama your
environment renders. No account, no tracking, and only the image you choose is downloaded.

- Licence: **CC0 1.0** (`https://docs.ambientcg.com/license`), with the store's credit line — "Created using assets from
  ambientCG.com, CC0 1.0." — declared in `providers/ambientcg/provider.json` and repeated in [ASSETS.md](ASSETS.md).
  **It is declared, not rendered:** the packaged manifest carries only the licence id and the editor draws no credit
  surface, so a person sees the line in these files, not in the panel (recorded as **F33** in `docs/CAPABILITIES.md`).
- Two network hosts, one per kind — `ambientcg-materials.*` for materials, `ambientcg-skyboxes.*` for skies. The editor
  allows one service per host, so the plugin declares two services on the one relay.
- One relay (`relay/`) is a Cloudflare Worker: it holds a snapshot of the store's catalogue, answers search, detail,
  previews and one image per asset, and is the only thing the editor ever talks to.

## This repository

This is the plugin's own repository — the sources, both catalogue snapshots, the relay, the docs and the tooling that
packs and checks them. The one thing it does **not** contain is the browser suite: those specs live in Penteract's tree
(`tests/ambientcg-*.spec.ts`, `tests/polyhaven-second-store.spec.ts`) and drive a running editor, so they run there, not
here.

```
npm install
npm run chain        # four steps: suite, drift, both packs, install-test — the last two need an editor above this directory
npm test             # the same contract suite on its own
npm run fixtures     # fail if a committed fixture drifted (npm run fixtures:update to accept)
npm run verify:demo  # re-fetch one real asset through the relay and report drift
```

### Verify what a document carries

An imported material records where it came from (`host`, `sourceUrl`, `finalUrl`), what it was (`format`, `width`,
`height`, `bytes`, `digest` — a SHA-256 of the stored image) and when. An imported sky records the same, minus the
palette category. `tools/verify.mjs` takes those records and asks the store again:

```
node tools/verify.mjs --records library.json             # the store itself
node tools/verify.mjs --records library.json --origin http://127.0.0.1:8821   # a relay, for fixture runs
```

It prints one line per record — `ok`, `gone` (404/410), `changed:bytes`, `changed:image`, `http <status>`, or
`unverifiable` for a record stored before digests existed — and exits 1 if anything drifted. `library.json` is the
editor's material-library JSON (`penteract.materials.v1` in `localStorage`), or a plain array of records. The verifier
never edits a record.

`npm run chain` always runs four steps (`tooling/chain.mjs`): the contract suite, fixture drift, both packs, and the
archive the third step packed installed into the real editor. It **discovers** the editor root — the nearest ancestor
holding `tests/ambientcg-plugin.spec.ts` — and, from a clone with no editor above it, prints `[3/4] pack skipped: no editor
checkout above this directory` and skips steps 3–4 with that reason instead of failing a checkout that could never run
them. Packing is deliberately **Penteract's own packager** (`framework/tooling/pack.ts` calls it), so the archive tested is
the archive the editor would install.

## What a person can do here, and the ceiling

**The ceiling is real and is stated in the panel** (`plugin-panel-ceiling`):

| Limit | Value | Where it comes from |
| --- | --- | --- |
| Results per page | **24** | the default `limits.pageSize`; the panel pages through the rest with **More** |
| Filter choices per filter | **12** (the default `limits.choices`); this store serves 12 categories for materials, 8 for skies | `PROVIDER_LIMITS.choices` |
| Filter choices per store | a ready-made list in `provider.json` — every one is applied **server-side** as a query parameter | FX11 |
| Tags on a card | 8, including the `snapshot YYYY-MM-DD` tag | the default `limits.tags` |
| Material image | a 1K colour map, ≤ 4,000,000 data-URL characters (3 MB file) | the default `limits.material.imageChars` |
| Material library | 4,500,000 characters of this plugin's imports | the default `limits.material.libraryChars`, itself capped by the browser's `localStorage` capacity |
| Sky image | a 2:1 panorama, 1024–8192 px wide, ≤ 3 MB, ≤ 4,000,000 characters | the default `limits.skybox` |

Since 2026-12-03 a version-2 plugin declares these itself, in a `limits` block in `plugin.json` (Penteract's
`docs/PLUGIN-FORMAT.md` §2.5): the editor enforces the declared numbers and keeps only structural rules. This store
declares none, so it gets the defaults above — they are its own numbers now, not a ceiling the editor forces on it, and
raising one is a change to this package, not to the editor.

**With one exception: the library.** `limits.material.libraryChars` is the one number in that table this plugin does not
own outright. Imported materials have to survive a reload, the library persists in the browser's `localStorage`, and that
capacity is a browser fact rather than a plugin default — so the editor keeps it as its own constant, written apart from
the default it hands to an undeclared package. A declaration above it (4,500,000 characters in the editor measured today)
is held to the browser's figure, and an import past it is refused naming that figure rather than one this store chose.
Every other number in the table is this store's to raise; this one is this store's to raise only as far as a browser can
keep it.

**The catalogue is a snapshot, not a live index.** The relay reads the store once, keeps the result in memory for the life
of the isolate, and stamps every card with the day it was read (`snapshot YYYY-MM-DD`), so "17 night skies" means "17 in
that day's catalogue". A search still asks the store for its own totals; the page of results comes back through the relay.

**No true HDR.** ambientCG ships its skyboxes as `.hdr`/`.exr` as well as tone-mapped JPEG; this plugin serves the
tone-mapped JPEG, so there is no HDR decode, no environment-lighting probe and no parallax. The panel says so on the
consent screen before the host is allowed.

## Six stores ship, a seventh packs, one framework

| Store | Plugin id | Kinds | Where |
| --- | --- | --- | --- |
| ambientCG | `morematerials.ambientcg` | materials and skyboxes | `providers/ambientcg/` |
| Poly Haven | `morematerials.polyhaven` | materials only — no Poly Haven sky fits the editor | `providers/polyhaven/` |
| TextureCan | `morematerials.texturecan` | materials, a whole PBR set per import | `providers/texturecan/` |
| cgbookcase | `morematerials.cgbookcase` | materials, a whole PBR set per import, behind a referer-gated archive | `providers/cgbookcase/` |
| 3DTextures.me | `morematerials.3dtextures` | materials, a whole PBR set per import from the post's Drive folder — one request per map | `providers/3dtextures/` |
| Openverse | `morematerials.openverse` | photos, CC0 only, one flat image per import and no maps | `providers/openverse/` |
| Pixabay | `morematerials.pixabay` | photos, one flat image per import, **needs a key in the relay** — the archive builds, the import is not yet measured | `providers/pixabay/` |

Each is an adapter plus a `provider.json`; the full comparison is [docs/ADAPTERS.md](docs/ADAPTERS.md). Poly Haven is the
proof that the framework is not ambientCG-shaped: FX12 added it inside `providers/polyhaven/`, and the two changes it
forced elsewhere are leaks it exposed, both recorded in the roadmap — the packer moved to `framework/tooling/pack.ts` (a
second store would otherwise copy it), and `panelContributions` in `src/plugins/host.ts` now reads `all("panels")`,
because both stores name their panel “materials” and the winner-takes-all lookup hid the first store's button.
TextureCan is the proof of the other half: it ships a set as **one archive**, and the only addition it needed outside its
own folder was one additive contract field (`materialArchive` → `download.archive`), measured in
[docs/ADAPTERS.md](docs/ADAPTERS.md). cgbookcase is the fourth and the cheapest so far: the same archive shape, no new
contract field, and the one thing peculiar to it — the volume host answers only `Referer: https://www.cgbookcase.com/` —
lives in its adapter, because the relay is what sends it. 3DTextures.me is the fifth and the first with **no archive at
all**: a post links a public Google Drive folder, so a set is one file per map (colour, normal, roughness, AO) and the
plugin uses PH03's `materialMaps` path, which the editor already understood. Openverse is the sixth and the first photo
library: CC0 only, one flat image per import, no maps and no size choice — and the first where the search could be called
directly, because the API is CORS-open, yet the file still travels through the relay because it lives on the contributing
site.

**A shelf asks at most eight stores.** One search is one request per store, so eight is eight requests per page turn (ROADMAP
§9). The editor's broker enforces the cap: the first eight rows of the shelf are asked, and every installed store past them
stays on the shelf with the label **not asked** and one sentence naming it, plus **Ask only <store>** to search it alone.
Nothing is dropped without a word.

**The default four.** Install these first: **ambientCG**, **Poly Haven**, **3DTextures.me** and **TextureCan**. They declare
the most filter values (29, 14, 12 and 11), and filters are what make **All sources** narrowable. cgbookcase ties at 11 and
is the runner-up; Openverse declares no filter. A fifth or sixth store still fits under the cap of eight.

**Stores this plan refused, and why** — each checked on 2026-12-08 and quoted in [docs/CAPABILITIES.md](docs/CAPABILITIES.md) F41 and F43:

- **Blendkit** — the search works (200 JSON, 10,000 “brick” hits, big thumbnails) but one asset's files are a `.blend` and a
  thumbnail. A card with no import is a tease, and its licence is `royalty_free`, not CC0.
- **textures.com** — `/api` is a **404** HTML page, and the library is a subscription.
- **OpenGameArt** — `/api/v1/assets` is a **404** HTML page, and 40,000+ assets mix CC0, CC-BY, CC-BY-SA and GPL.
- **Sketchfab** — the download endpoint wants end-user OAuth (`401 {"detail":"Authentication credentials were not provided."}`)
  and serves `glb`/`gltf` archives, not image maps.
- **Unsplash** — a free key, and the key would be fine: the guidelines say to use a proxy. The images are not. Technical
  guideline 1 says “All API uses must use the hotlinked image URLs returned by the API”, and API Terms §6 calls a failure to
  do so “a material breach”. An import is a copy stored in the project, so this store cannot be carried.

ShareTextures and FreePBR were refused before these, for their terms (F37). No code in `providers/` names any of the six.

Two more stores this survey found — Pixabay and Pexels — want a free API key, and the editor cannot send one. So **the relay holds the key** (PH15): it reads `env.<STORE>_API_KEY` in one place, refuses with a sentence that names
the variable instead of the store's own 401, and the store says whose key and whose quota on the consent screen and on each
card. A per-user key needs an editor feature that does not exist yet, and that ask is F40 in
[docs/CAPABILITIES.md](docs/CAPABILITIES.md). **Both keyed stores are built this way:** Pixabay (PH17) and Pexels (PH18) each
pack an archive, and a relay without its key answers **503** with a sentence naming the variable and sends nothing. Their rules
allow exactly this shape — no hotlinking rule, and the cache is asked for — but no Pixabay key exists in this project and
`pexels.com/api` says “New API key issuance is currently paused and cannot be requested.”, so neither import is measured.

With two or more installed, **All sources** in the materials shelf asks each store once and fuses the answers into one grid
(reciprocal rank fusion, `1/(60 + rank)`, with a page-1 seat for every store that answered). Each card is badged with the
store that answered it, the rail carries that store's own count and the scope's total, and a shared category —
`bricks`, which is ambientCG's `Bricks` and Poly Haven's `brick-block` — is translated back into each store's own
parameter. Detail and import go to the owning store's service and host. The generator writes the shared `facet`/`neutral`
pair onto every choice `provider.json` names, and each relay answers with per-value counts; a store that never declared
the chosen value is asked without it and the rail says so in one sentence rather than showing an empty shelf.

## Install, approve, and what this is not

**Install.** Build the archive with the two commands in [Layout](#layout) (§*the archive is built by the editor's own
packager*), then in Penteract: **Plugins → Discover → Add Plugin via Archive** and choose the `.penteract-plugin.zip`. The
sheet lists every web address the plugin asks for, with the purpose sentence, and says nothing is fetched until a host is
allowed. Install each further store the same way.

**Approve.** **Plugins → Installed → Configure** on each plugin, then **Allow** beside each host: `ambientcg-materials.*`
and `ambientcg-skyboxes.*` for ambientCG, `polyhaven-materials.*` for Poly Haven, `texturecan-materials.*` for TextureCan,
`cgbookcase-materials.*` for cgbookcase, `3dtextures-materials.*` for 3DTextures.me, `openverse-materials.*` for
Openverse. Approval is per plugin and per host, in
this browser only, and revoking one leaves the other alone. Nothing is fetched by installing.

**Use.** **Materials → Get More Materials** opens the shelf: a row per store, or **All sources** for the fused grid. A
material's card offers **Import** and **Import & paint**; a sky's **Import sky** turns the panorama into the sky in one
undo step.

**What this is not.** An independent, unofficial plugin. It is **not affiliated with, endorsed by or supported by**
Penteract, ambientCG or Poly Haven; those names belong to their owners and appear here only to say where the assets come
from. No asset is redistributed — see [ASSETS.md](ASSETS.md).

**Licences.** The code in this repository is **MIT** ([LICENSE](LICENSE)). The assets it fetches are **CC0 1.0** from
each store, with each store's terms, credit line and admission verdict in [ASSETS.md](ASSETS.md).

## Privacy: what leaves the machine, and what the relay keeps

This is the section FX15 asks for, and each claim below names the file that makes it true.

**What leaves the machine, and only when you ask for it.** A search sends your query text to your store's relay
(`/v1/search`); opening a result sends that asset's **id** (`/v1/assets/{id}`); importing sends the same id again through
`/v1/assets/{id}/material.jpg` (or `sky.jpg`) for the one image you chose, and a preview is `/preview.png`. Nothing else
travels: no world, no edits, no file names, no list of what you already imported.

**What does not travel.** No account and no sign-in (there is none in the editor). No telemetry, analytics, crash
reporting or "check for updates" ping: the plugin declares exactly two services, one host each, and the editor's fetcher
refuses any host it did not declare (`src/plugins/fetcher.ts`, `PLUGIN_FETCH_HOSTS`). No cookies and no referrer: the
service call is built with no credentials and no body, which `tests/plugin-fetcher-service.test.ts` pins. No local
address or machine name either — the relay's rate-limit key is the connection address Cloudflare reports
(`cf-connecting-ip`), used only to count a minute.

**What the relay keeps.** Its own state is three in-memory things: a catalogue snapshot, a five-minute response cache
(256 entries, keyed by host + path + query, thrown away with the isolate), and a one-minute counter per client. It writes
**no log line of its own** — there is no `console.*` in `framework/src/relay.ts` — and its only counters are aggregates:
`requests`, `searches`, `details`, `images`, `refused`, `rateLimited`, `cacheHits`, with no path, query or client
recorded (`Relay.usage`'s own doc comment says so). What the hosting provider's edge records around it (IP, status,
timing) is outside this code; nothing here adds to it.

**The abuse limit.** 30 answers a minute per client address, refilled by the clock, then `429` with `retry-after` (`framework/src/relay.ts`). Bodies are also capped by size (2 MB JSON, 8 MB image, 3 MB sky, 512 KB preview)
and the relay serves only the routes it defines: `/v1/search`, `/v1/assets/{id}`, the two image slots, the preview and
`/v1/health`. The editor has its own, smaller budget of 30 requests a minute per host, shown in
Diagnostics, so a person usually sees the editor's limit before the relay's.

**Where your choices live.** Host approvals, the shelf's order and its default live in this browser's `localStorage`; the
installed plugin packages live in IndexedDB. Both are local, both can be cleared by turning the plugin off or uninstalling
it, and neither is sent anywhere. Running the `relay/` Worker at all is the one thing that publishes an address.

## Layout

```
providers/<id>/        provider.json (the declaration), adapter.ts (store → cards), package.ts (build), icon.ts
providers/polyhaven/   also relay.ts and dev.mjs, because its search is live rather than snapshotted
framework/src/         catalogue, relay routes, image checks, zip, generator
framework/tooling/     the packer both providers call
relay/                 the Worker, its local shim (dev.mjs) and the 12-check script (e2e.mjs)
```

The archive is built by the editor's own packager, so the thing that is tested is the thing that ships:

```
cd .plugins/AmbientCG
npx esbuild providers/ambientcg/package.ts --bundle --platform=node --format=esm --outfile=.cache/build/package.mjs
node .cache/build/package.mjs --host <materials-host> --sky-host <skies-host>
node tooling/archive-digests.mjs   # compare every packed archive against tooling/archives.lock.json
```

## Tests

The first line runs here (`npm test`); the browser specs below run in Penteract's checkout, from its root.

```
npx vitest run --root .plugins/AmbientCG                      # framework, adapter, generator, relay
npx playwright test tests/ambientcg-plugin.spec.ts            # install, consent, slots
npx playwright test tests/ambientcg-materials.spec.ts         # FX09: materials end to end + refusals
npx playwright test tests/ambientcg-skyboxes.spec.ts          # FX10: skyboxes end to end + refusals
npx playwright test tests/ambientcg-search.spec.ts            # FX11: filters, states, keyboard, ceiling, timings
npx playwright test tests/polyhaven-second-store.spec.ts      # FX12: two stores side by side, separate approvals
npx playwright test tests/ambientcg-federation.spec.ts        # FX13: one fused grid, counts, routing, failure, stale
npx playwright test tests/material-depot-journey.spec.ts       # FX16: clean profile → both stores → paint → offline reload

`POLYHAVEN_LIVE=1 npx vitest run --root . providers/polyhaven/live.test.ts` asks the real Poly Haven API whether
the shape this adapter relies on still holds (it is skipped in `npm test`, and runs in CI’s `refresh` job).

The relay’s own twelve checks need a relay listening first — `node relay/dev.mjs`, then `node relay/e2e.mjs` (they also
run in CI’s `refresh` job). The script waits out its own rate-limit budget, so it can be run twice in a row.
```

The browser specs build the package, run the Worker locally (`relay/dev.mjs`) and proxy the two fixture hosts to it, so
the bytes in the browser come from ambientCG through this relay. The published relay is FX07's open bullet: it needs a
domain and credentials.

`tooling/catalogue-diff.mjs` (`npm run catalogue:diff`) answers the question the drift gate leaves open: after a refresh,
it names every field that differs from the committed snapshot — added or removed asset ids, and which asset fields changed
— instead of making a reviewer read a megabyte of JSON. It is a diagnostic and always exits 0; `npm run fixtures` remains
the gate.
