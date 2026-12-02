# Handoff

Where this project stands, for whoever picks it up next. Every claim below names the file or command that makes it true.

**Last updated:** 2026-12-02, at the end of FX16 bullets 1–4 (repository, CI, clean-profile journey, provenance).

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

Roadmap arithmetic: **FX01–FX15 are done** (15 of 16 tasks; FX14 closed with one stated gap and FX07's publish bullet
open), and **FX16 is in progress at 4 of 6 bullets** — see `ROADMAP.md` §FX16 for each bullet's evidence.

## Next

1. **FX16 bullet 5 — docs truth pass.** Every README/panel claim names a task, file or command; `docs/EVIDENCE.md` reads
   in task order; this file states done/next/blocked/pinned build. The pass already corrected the chain description (it
   runs four steps and skips 3–4 with a reason outside an editor checkout), added the FX16 journey spec to `README.md`, and
   cited the drift diagnostic (`tooling/catalogue-diff.mjs`).
2. **FX16 bullet 6 — closing chain re-run.** From inside the editor: catalogue build, contract suite, both packs, install
   into the real editor, one import per kind, one offline reload, one revoke — `node tooling/chain.mjs` plus the browser
   specs, with the output pasted into `docs/EVIDENCE.md`.
3. Then tick FX16 and update the task count at the top of `ROADMAP.md` (14 → 16).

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
