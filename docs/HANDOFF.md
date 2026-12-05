# Handoff

Where this project stands, for whoever picks it up next. Every claim below names the file or command that makes it true.

**Last updated:** 2026-12-03, after PH11: TextureCan is the **third** provider and the first that ships a set as one
archive. `providers/texturecan/` (adapter, `unzip.ts`, `provider.json` with `materialArchive`, icon, package, relay, 8
offline tests, an opt-in live tripwire, LICENCE and README) is packed by `tooling/chain.mjs` as
`morematerials.texturecan-0.2.0.penteract-plugin.zip` (109,292 B) beside the other two. Its relay answers live: `set.zip`
634,565 B for `paper_0037`, `material.jpg` 177,220 B from that archive, and `tests/texturecan-archive-store.spec.ts`
imports that set in Chromium from **one** request (1 passed, 48.2 s, four maps on one row). That journey found an editor
bug worth naming: the panel's channel boxes came from `download.maps` only, so an archive store offered no maps. §3b of the
roadmap is where the store survey and PH12/PH13 (still blocked on their own measurements) live.

## Done

| Area | State | Where it lives |
| --- | --- | --- |
| Framework | catalogue, relay routes (images, maps, `set.zip`), image/size checks, zip and generator; contract suite **102 tests** | `framework/`, `npm test` |
| Providers | ambientCG, Poly Haven and **TextureCan** (first archive store); three archives packed by `npm run chain` | `providers/`, `tooling/chain.mjs` |
| ambientCG store | adapter, catalogue builder, packer, 2047 materials + 440 skies snapshotted | `providers/ambientcg/`, `catalogue/` |
| Poly Haven store | adapter with a **live** search (ten-minute cache), materials only | `providers/polyhaven/` |
| Relay | one Cloudflare Worker, two declared hosts, 30 req/min, 256-entry reuse cache | `relay/src/index.ts`, `framework/src/relay.ts` |
| Install path | both archives built by the editor's packager and installed through Discover | `tooling/chain.mjs` steps 3–4 |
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

Nothing in the roadmap is waiting. Three named items are open, and each is somebody's decision rather than a missing
implementation:

1. **Publish the relay (FX07).** Needs a Cloudflare account and the two real host names; then the fixture names in
   `provider.json` become the real ones and the browser suites can point at a public host.
2. **Per-asset scale (F28).** A stated 0.4.0 gap: neither store publishes a physical size, so a per-asset `tileUnits`
   would be invented. Revisit if a store starts publishing one.
3. **Poly Haven below the store line.** [POLYHAVEN-ROADMAP.md](../POLYHAVEN-ROADMAP.md) (2026-12-03) plans PH01–PH09:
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
   account and two host names), PH08 (0.2.0) and PH09 (per-asset scale, blocked on data no store publishes).

## Blocked, and honestly

- **FX07 publish.** The relay Worker, its config and its bundles exist (`relay/`, 135 KB gzipped, two host names), but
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
