# Stores this plugin ships

Two stores are built from this project, and each is a folder under `providers/`. The framework, the relay and the editor
are the same for both: if a store needs a change outside its own folder, that is a framework leak and the bug is the leak
(ROADMAP G14). FX12 measured it — see [EVIDENCE.md](EVIDENCE.md).

| Store | Plugin id | Hosts | Kinds | Search | Import | Licence | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **ambientCG** | `morematerials.ambientcg` | `ambientcg-materials.*`, `ambientcg-skyboxes.*` | material, sky | the store's own `/api/v3/assets` filtered into a bundled snapshot | a 1K ZIP ranged for its `_Color` member; a 2K ZIP ranged for `_TONEMAPPED` | CC0 1.0 | 2,047 materials, 440 HDRIs; tokenised CDN links cached ten minutes |
| **Poly Haven** | `morematerials.polyhaven` | `polyhaven-materials.*` | material | an index over the store's whole catalogue (`/assets?t=textures`, 874 rows on 2026-12-02, cached 10 min) | one CDN file: `diff_png[…].jpg`, or `Diffuse[…].jpg` on older textures (F31), at `1K` or `2K` — 2K only while the listed size fits the storable 2,999,982 B, refused by name otherwise (F30) | CC0 1.0 | textures only — no sky fits the editor (measured: `providers/polyhaven/LICENCE.md`) |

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

## Adding a third

[ADDING-A-PROVIDER.md](ADDING-A-PROVIDER.md) is the checklist: admission first (a store that fails is recorded, not worked
around), transport measured with `curl -D -`, the bytes found by name and by measured dimensions, then `provider.json`,
`adapter.ts`, fixtures, generate, pack, install, and the merge check.
