# Penteract Material Depot
This is the official Penteract materials and texture depot plugin, part of Penteract, the voxel world editor.

The depot adds **Get More Materials** and **Get More Skyboxes** to the editor. Each button opens a shelf of stores. Pick a
material and it becomes a palette row you can paint with. Pick a sky and it becomes the sky your world renders. With two or
more stores installed, **All sources** asks each one and shows one ranked grid.

Nothing is fetched until you allow a store's host. Only the image you choose is downloaded. There is no account and no
tracking.

## What it does

- Searches eight free libraries: ambientCG, Poly Haven, TextureCan, cgbookcase, 3DTextures.me, Openverse, Pixabay and
  Pexels.
- Imports one image, or a whole PBR set when the store publishes one: colour, normal, roughness and AO in one palette row.
- Keeps the scale the store publishes, so a 1.7 m carpet tiles at 1.7 m.
- Keeps each import's provenance, and can check it later against the store (`tools/verify.mjs`).
- Shows what a card costs before you import it, because four maps of one set can be most of the library budget.

Each store is its own plugin with its own host, its own consent sheet and its own request budget.

## Install

1. In Penteract, open **Plugins**.
2. Choose **Add Plugin via Archive**.
3. Pick `morematerials.ambientcg-0.2.0.penteract-plugin.zip`.
4. Read the sheet. It lists every host the plugin asks for, with the reason, and says that nothing is fetched yet.
5. Choose **Install**.
6. Open **Plugins → Installed → Configure** on the plugin and allow each host.

Install each further store the same way.

## What it needs from you

The plugin is the part inside Penteract. The stores are reached through a small relay that you run: one Cloudflare Worker.

**Cloudflare hosts.** The editor binds one panel to one host. So the depot needs two host names for the one Worker:

- one for materials, for example `ambientcg-materials.example.org`
- one for skyboxes, for example `ambientcg-skyboxes.example.org`

Set the two names in `relay/wrangler.toml`, pack again with the same names, and deploy. `node tooling/deploy-check.mjs`
lists every placeholder still in the files and the five steps in order. It exits 1 until no placeholder remains.

Without a deployed relay, the plugin installs and lists, but a search has nowhere to go. The panel says the host is not
allowed yet, or that it cannot be reached. Nothing fails silently.

**Pixabay key.** Pixabay needs a free key. Put it on the relay with `npx wrangler secret put PIXABAY_API_KEY`. Without
it the relay answers **503** and the panel shows one sentence: set `PIXABAY_API_KEY` on the relay and search again. Nothing
is sent, so no quota is spent.

**Pexels key.** Pexels works the same way, with `PEXELS_API_KEY`. Pexels has paused new keys, so this store is built and
packed but its import is not measured. An old key works today; `api@pexels.com` is the other route.

A store without its key is not hidden and not broken. It opens, it lists, and it explains what is missing.

## The archive

Built by Penteract's own packager, so the archive that is tested is the archive that ships.

| | |
| --- | --- |
| File | `morematerials.ambientcg-0.2.0.penteract-plugin.zip` |
| Entries | **9** (`plugin.json`, `NOTICE.txt`, `icons/icon.png`, 2 panels, 2 services, 2 slots) |
| Size | **11,489 B** |
| SHA-256 | `d844f108baae…` (`tooling/archives.lock.json` holds the full value) |

The `NOTICE.txt` inside names **Penteract** as the author and **ambientCG** as the source, with its address. It does not
call the store the owner of the plugin.

The plugin has no tools and no keybinds. It adds panels, services and slots, which is what a library needs.

### Install proof

`tests/material-depot-install.spec.ts` in the Penteract repository installs this archive, Physics Playground 0.1.0 and
GMod Convergence 0.1.0 into a clean browser profile, reloads, and reads the stored packages back:

```
DEPOT_INSTALL before=0 after=3 reloaded=3 enabled=3 depotFiles=7 icon=1160B hosts=2
1 passed (2.4m)
```

Three plugins installed, three still listed and enabled after the reload, the depot's icon a real PNG inside the stored
archive, and `0 conflicts` on all three.

## Build and check

From this folder, with Penteract one level up:

```
npm install
npm test                 # the contract suite
node tooling/chain.mjs   # suite, fixture drift, eight packs, install test
npm run fixtures         # fail if a committed fixture drifted
node tooling/deploy-check.mjs   # what a deployment still needs
```

The browser specs live in Penteract's tree (`tests/ambientcg-*.spec.ts`), because they drive a running editor.

## Limits you will see

- **24 results a page.** **More** loads the next page.
- **12 choices per filter.** The store's own facets narrow the search.
- **A material image up to 4,000,000 data-URL characters**, and **4,500,000** for this plugin's imports together.
- **A sky up to 3 MB**, 2:1, 1024–8192 px wide. Skies are tone-mapped JPEG. The plugin does not decode HDR.
- **A catalogue snapshot, not a live index.** Cards carry the day the catalogue was read.

The panel states these limits, so a refusal is a sentence and a number, not a surprise.

## Docs

- [ROADMAP.md](ROADMAP.md) is the depot's own roadmap: the stores, the relay and the tooling, phase by phase.
- [POLYHAVEN-ROADMAP.md](POLYHAVEN-ROADMAP.md) covers the Poly Haven store in detail.
- [ASSETS.md](ASSETS.md) holds each store's licence, its credit line and its admission verdict.

## Planned features

The roadmap holds 16 tasks and **all 16 are done (100%)**. What remains is small and named.

- **The relay's publish.** The Worker and its catalogues are built and checked here. It needs a Cloudflare account and two real host names, one for materials and one for skyboxes. Until then a search has nowhere to go.
- **Pixabay and Pexels.** Both stores read and import once their keys are on the relay. Pixabay needs a free key. Pexels has paused new keys, so its import is built but not measured.
- **Per-asset scale.** Neither store publishes a physical size, so a per-asset tile size would be invented. The set's own scale holds until a store publishes one.
- **Import & paint with no selection.** The button falls back to a plain import when the selection is gone, and says so.

## Privacy

A search sends your words to your relay. Opening a card sends its id. An import sends the same id for the one image. That
is all.

No account. No telemetry. No cookies. No referrer. The relay keeps a catalogue snapshot, a five-minute answer cache and a
one-minute counter per address. It writes no per-query log. The editor's fetcher refuses any host the plugin did not
declare.

## Licences

The code in this folder is **MIT** ([LICENSE](LICENSE)). Each store's licence, credit line and admission verdict is in
[ASSETS.md](ASSETS.md). The assets stay the stores': ambientCG, Poly Haven, TextureCan, cgbookcase, 3DTextures.me and
Openverse are CC0 1.0; Pixabay and Pexels use their own licences, credited on every card.

Nothing here redistributes an asset. A saved world holds the images you chose, on your machine.
