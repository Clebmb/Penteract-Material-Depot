# Handoff

Where this project stands, for whoever picks it up next. Every claim below names the file or command that makes it true.

**Last updated:** 2026-12-02, at the end of FX16 — the roadmap is complete, 16 of 16 tasks.

## Done

| Area | State | Where it lives |
| --- | --- | --- |
| Framework | catalogue, relay routes, image/size checks, zip and generator; contract suite **80 tests** | `framework/`, `npm test` |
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

## Next

Nothing in the roadmap is waiting. Three named items are open, and each is somebody's decision rather than a missing
implementation:

1. **Publish the relay (FX07).** Needs a Cloudflare account and the two real host names; then the fixture names in
   `provider.json` become the real ones and the browser suites can point at a public host.
2. **Per-asset scale (F28).** A stated 0.4.0 gap: neither store publishes a physical size, so a per-asset `tileUnits`
   would be invented. Revisit if a store starts publishing one.
3. **F35.** `Import & paint` loses its paint when the editor's selection is gone by the time the import resolves. It
   belongs to the panel work, not to a new task.

## Blocked, and honestly

- **FX07 publish.** The relay Worker, its config and its bundles exist (`relay/`, 135 KB gzipped, two host names), but
  publishing needs a Cloudflare account and the two declared domains, which this environment does not have. Until then
  every host in `provider.json` is a fixture name (`*.penteract.example`) and the browser suites reach the relay through
  `relay/dev.mjs`.
- **Pack and install only run inside Penteract.** `.plugins/` is git-ignored in the editor's tree (`.gitignore` line 30),
  so this repository cannot ship the editor's packager or its Playwright specs. `tooling/chain.mjs` discovers the editor
  root and skips steps 3–4 with a stated reason when there is none — that is a documented boundary, not a defect.
- **F35 (recorded, not fixed).** `Import & paint` silently degrades to a plain import when the editor's selection is gone
  by the time the import resolves. The material is stored and announced; it is simply not painted. `docs/CAPABILITIES.md`
  carries it; the fix belongs to FX14's panel work.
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
