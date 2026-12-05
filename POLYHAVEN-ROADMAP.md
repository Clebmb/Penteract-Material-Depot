# Poly Haven: what "fully implement" still means

**Created:** 2026-12-03. **Status:** **PH01 done** (2026-12-03); PH02–PH09 planned, none started.
**Read with:** [ROADMAP.md](ROADMAP.md) (the 16/16 store plan), [docs/CAPABILITIES.md](docs/CAPABILITIES.md) (findings
F1–F35), [providers/polyhaven/README.md](providers/polyhaven/README.md).

---

## 0. The audit first: Poly Haven already ships

The request was to "fully implement Poly Haven as a secondary available place to get materials from". The store is
**already there**, and has been since FX12 (2026-12-02). Measured by reading the tree, not by memory:

| Already shipped | Where |
| --- | --- |
| Adapter, live search over `/assets?t=textures` (874 textures, 860,103 B, ten-minute cache), 12 slug categories with neutral facet values, `popular`/`latest` sort | `providers/polyhaven/adapter.ts`, `provider.json` |
| Materials imported as one CDN file, 1K and 2K, with a 2K refused **by name** before a byte is fetched when it exceeds the storable 2,999,982 B | `pickDiff`, `MAX_IMAGE_BYTES` (`adapter.ts:58,223`) |
| Both colour-map spellings (`diff_png` for newer, `Diffuse` for older records) — finding F31 | `adapter.ts:216` |
| Its own relay entry, declared host, consent screen, icon, packer entry, LICENCE, README, fixtures | `providers/polyhaven/`, `relay/` |
| Stacking: both slots list both stores, **All sources** fuses them (RRF) with per-store badges, multi-select import, palette grouping by store (U8), provenance | `tests/polyhaven-second-store.spec.ts`, `tests/ambientcg-federation.spec.ts` |
| A measured, stated refusal for skies (no LDR sky fits the editor) | `LICENCE.md`, `fixtures/TRANSPORT.md` |

So "full" cannot mean "build it". What is missing is narrower and harder, and every item below was found by reading the
editor and the store's API rather than by assuming:

1. **A Poly Haven texture is a set of maps and the editor only takes one.** The material model has slots for a normal,
   a roughness and an AO map (`src/renderer/materials.ts:11–12`), the inspector lets a person import a normal map by
   hand (`src/app/MaterialInspector.tsx:221`), yet an **import** — `StoredImport` (`src/editor/material-store.ts:65`)
   and `readImportRecord` (`:165`) — carries `albedo` and nothing else. Every Poly Haven import today is a colour map
   only, so bricks arrive flat.
2. **A full set does not fit in the library, and 2K sets do not fit at all.** Measured below: four 1K maps are
   **3.46 M characters of the 4.5 M library** for one brick; a 2K normal map is 4.52 M characters against a 4 M
   per-image envelope. This is a design constraint, not a bug to paper over.
3. **The credit is declared and rendered nowhere** (F33).
4. **Both relays are local shims** (FX07): every host in `provider.json` is still a fixture name.
5. **Per-asset scale is absent** (F28): neither store publishes a physical size.

---

## 1. Measurement: what a Poly Haven texture actually is (2026-12-03)

`GET https://api.polyhaven.com/files/<id>` for four ids, reading each map's resolutions and byte sizes:

```
node -e '...fetch files/<id>, print map -> { resolutions, jpg bytes } ...'   # output kept in /tmp/ph-measure.log
```

| Id | Map keys present | Resolutions | 1K jpg | 2K jpg |
| --- | --- | --- | --- | --- |
| `church_bricks_02` | `diff_png`, `nor_gl`, `nor_dx`, `rough_ao`, `arm`, `AO`, `Rough`, `Displacement` (+`blend`,`gltf`,`mtlx`) | 1k–8k | diff 787,261 · nor_gl 924,550 · Rough 369,775 · AO 516,013 · arm 261,147 | diff 2,772,609 · nor_gl 3,391,297 |
| `red_brick` | `Diffuse`, `nor_gl`, `nor_dx`, `arm`, `AO`, `Rough`, `Displacement` — **no `rough_ao`** | 1k–**16k** | diff 766,044 · nor_gl 1,052,038 · Rough 178,614 · AO 749,544 · arm 701,031 | diff 3,169,072 · nor_gl 4,327,452 |
| `rock_wall_02` | `Diffuse`, `nor_gl`, `nor_dx`, `rough_ao`, `arm`, `AO`, `Rough`, `Displacement` | 1k–8k | diff 303,985 · nor_gl 198,730 · Rough 254,824 · AO 112,221 | diff 1,209,071 · nor_gl 760,923 |
| `bricks_07` | — | — | **HTTP 404** (not a texture id; the 404 sentence is the contract) | — |

What that means for the work, stated rather than assumed:

- **The map set is not uniform.** `diff_png` vs `Diffuse` is already handled (F31). Fresh here: `rough_ao` (packed)
  exists on some textures and not others, `arm` exists on all three that loaded, and `Rough`/`AO` exist as separate
  maps alongside both packs. The API documents **no channel order** for `rough_ao` or `arm`, so this plan uses the
  separate `Rough` and `AO` maps and treats the packs as a later optimisation that must be measured pixel-first.
- **Resolution keys are lowercase** (`1k`, `2k`) and one texture reaches `16k`; `pickDiff` already looks up `"1k"`.
- **The normal map is `nor_gl`** (glTF / OpenGL, Y up) — `nor_dx` is DirectX and is not what the renderer's tangent
  basis expects. Both are listed; the adapter must name which it serves.
- **1K fits the per-image envelope; 2K generally does not.** The envelope is `imageChars` 4,000,000 =
  `MATERIAL_TEXTURE_MAX_FILE_BYTES` 3,000,000 B of JPEG (`src/editor/material-store.ts:50`). 1K jpgs run
  112 KB–1.05 MB: every sampled map fits. 2K colour fits for `church_bricks_02` (2.77 MB) and **not** for `red_brick`
  (3.17 MB); 2K normal maps (3.39 MB and 4.33 MB) fit **nowhere**. A 2K set is therefore out of reach without an
  editor change, which is why PH02 scopes sets to 1K.
- **Cost in data-URL characters** (`ceil(bytes/3)*4`), against `libraryChars` 4,500,000:

  | Set | colour + normal | + roughness | all four maps |
  | --- | --- | --- | --- |
  | `church_bricks_02` 1K | 2.28 M (51 %) | 2.78 M (62 %) | 3.46 M (77 %) |
  | `red_brick` 1K | 2.42 M (54 %) | 2.66 M (59 %) | 3.66 M (81 %) |
  | `rock_wall_02` 1K | 0.67 M (15 %) | 1.01 M (22 %) | 1.16 M (26 %) |

  One bricks set with all four maps leaves a quarter of the library for everything else. **The colour map alone is not
  representative**, and a silent "import the set" button would be a way to fill somebody's library in one click.

---

## 2. Tasks

Ordering is a dependency chain, not a menu: PH01 records the numbers, PH02–PH04 are the one real feature, PH05 is a
decision that can close as a refusal, PH06–PH08 finish the store, PH09 is blocked on other people's data.

### PH01 — Put the measurement where the project keeps findings

**Goal.** The numbers above stop living in a planning document and become citable.
**Steps.** Add a finding to `docs/CAPABILITIES.md` (next free number) with the map-set table, the data-URL cost table,
the 3,000,000 B file envelope and the "2K normals fit nowhere" line; cross-reference F31; add one sentence to
`providers/polyhaven/README.md` that a texture is a set and the plugin currently serves its colour map.
**Acceptance.** A person planning PH02 can find the cost table without this file.
**Done when.** `docs/CAPABILITIES.md` names it and this document links to that entry.
**Depends on.** Nothing. **Blocked by.** Nothing.
**Status.** **Done 2026-12-03.** [F36 in docs/CAPABILITIES.md](docs/CAPABILITIES.md) carries the map-set table, the
channel-order finding, the 2K refusal with byte sizes, the data-URL cost table and the editor's five exact blockers
with file:line; `providers/polyhaven/README.md` now says a texture is a set and that this plugin serves one map of it.
**Evidence.** `docs/EVIDENCE.md` §PH01 — the four `GET /files/<id>` reads, their byte table, and the two 404/refusal
limits.

### PH02 — The editor can carry more than one map per import *(the real work)*

**Goal.** One import produces one palette row with a colour map **and** optional normal/roughness/AO maps, and the
painted face shows the relief.
**What is in the way, with file:line.** All four are editor-side:

| Blocker | Where | What has to change |
| --- | --- | --- |
| The stored record has one image | `StoredImport` (`src/editor/material-store.ts:65`), validated by `readImportRecord` (`:165`) | additive optional `normalMap`/`roughnessMap`/`aoMap` data URLs; validate each with the same `DATA_URL` regex; a record written before the fields existed loads unchanged |
| An import fetches exactly one file | `importServiceMaterial` (`src/plugins/actions.ts:~409`): one `buildServiceDownloadPath`, one `fetchService` | a per-channel request list — the descriptor names a template per channel, the same fetch/policy/consent path is reused per map, and a refused channel refuses the whole set **before** anything is stored |
| The action vocabulary is closed at three | `PLUGIN_PANEL_ACTIONS` (`src/plugins/panels.ts:27`) | decide between extending `importMaterial` (no vocabulary change, a card may carry channel paths) and a new `importMaterialSet` (a manifest change with a version bump). **Prefer extending `importMaterial`**: fewer moving parts, and the consent screen already covers the host |
| `setTexture` refuses anything over **1,200,000** characters | `src/editor/material-store.ts:363`, reached from `importMaterialTexture` (`src/editor/editor.ts:14411`) | the cap is stale against the 4,000,000 envelope: a 1K Poly Haven normal is ~1.23 M characters as a data URL, so it cannot be applied through that route today. Raise it to the same envelope and prove a >1.2 M normal map applies |
| The library budget must count every channel | `rememberImport` (`src/editor/material-store.ts:269`) | `libraryChars` is per plugin; count all channels, and say which channel the refusal is about |

**Design constraints this task must honour.**
- **Additive and backward compatible.** `MATERIAL_STORE_VERSION` stays 1 unless a reader that ignores the new fields
  would misbehave; a 1-image record must keep loading byte for byte (proved by a test that loads a stored payload
  with no channel fields).
- **1K only for sets.** A 2K normal map cannot be stored (PH01 table), so the panel must not offer a size that
  cannot honour the set.
- **Channels are a choice with a visible price**, not a default: the panel shows the data-URL cost of each map and of
  the set, because four maps are 26–81 % of the library.
- **A partial set is a legitimate import**: colour-only stays the default, colour + normal is the common case.

**Steps.** 1. Extend the record and its reader/validator, with tests for old and new payloads. 2. Extend the action to
fetch N channels through the existing fetch path, proving one consent, one policy, and no store on any refusal.
3. Register the maps in the palette row (`registerPluginMaterial` takes the same asset fields the built-ins use).
4. Raise the `setTexture` cap and prove a 1.2–1.5 M character map applies and renders.
5. Make the budget count all channels; refusal sentences name the channel.
**Acceptance.** `church_bricks_02` at 1K imports colour + normal into **one** palette row; the painted face shows
relief under the editor light; the world reloads offline with the same relief; a 2K set request is refused by name; a
library with a 3-map set reports the exact remaining characters.
**Evidence.** A unit suite for the reader/validator (old payload, new payload, oversized channel, bad data URL); a
Playwright spec importing `church_bricks_02` and measuring that the row's normal map is non-null and that the painted
face differs with and without it; a reload with the same result.
**Limits to state.** One size per set (1K); no metalness/AO packing (no documented channel order); sets are 26–81 % of
the library, so "import everything" cannot be a bulk action.
**Depends on.** PH01 (the cost table is the design input). **Blocked by.** Nothing, but it is the largest task here —
it touches the editor's persisted format, so it needs the editor owner's agreement before it starts.
**Status.** **Editor half done 2026-12-03, steps 1–5.** The decision was **extend `importMaterial`** (no new action, no
manifest version bump). The descriptor's `download` gained an optional `maps` block (`normalMap`/`roughnessMap`/`aoMap`,
validated with the same host and `{size}` rules as `path`), `buildServiceMapPath` builds one request per channel, an
import builds every map path **before** the first fetch (so an undeclared channel refuses without a request), fetches the
colour map and then each map through the same header/size/envelope checks, and stores the set as one palette row — all or
nothing. `StoredImport.maps` is additive and optional, `readStoredImport` drops a damaged map rather than the row, and
`rememberImport` counts every map against the plugin's `libraryChars`. Verified: `npm run typecheck` 0, the whole plugin
suite **56 files / 421 tests** green, plus the two new cases (a two-map row; a map that fails stores nothing).
**Acceptance met 2026-12-03**, when PH03 and PH04 landed the same day: the browser spec imports `church_bricks_02` with its
normal map ticked and measures **one palette row** carrying a **1,232,759-character** normal data URL beside a
1,049,707-character colour map, the map fetched from `/v1/assets/church_bricks_02/map/normalMap` (`PH02_SET`, 1 passed in
58.9 s). **Not measured: the rendered relief** — no pixel or lighting check was made, so “the painted face shows relief”
stays unverified and is not claimed.
**Step 4, the stale bound, came in the same run:** `MaterialStore.setTexture` refused any URL over **1,200,000**
characters while every other reader used the 4,000,000 envelope, so a 1K Poly Haven normal map (~1.23 M characters)
could not be applied at all. It now uses `MATERIAL_TEXTURE_MAX_BYTES`, and `tests/material-asset.test.ts` proves a
1,250,023-character normal map applies and one character over the envelope is still refused.

### PH03 — The adapter serves a set, and refuses by name

**Goal.** `provider.json` and the adapter can express a multi-map texture without a second vocabulary.
**Steps.** 1. A `download` block that maps channel → path template (`albedo` = `diff_png|Diffuse`, `normalMap` =
`nor_gl`). 2. `materialSet(id, size)` in the adapter returning urls and sizes per channel, reusing `filesOf` and the
existing caches. 3. Per-channel refusals: a map over `MAX_IMAGE_BYTES` is refused with the map's name, the store's
size and the envelope (`"Poly Haven's 2K normal map …"`), never a bare throw. 4. `nor_dx` is explicitly not served,
and the README says the renderer wants OpenGL-style normals. 5. A texture missing a channel (no `nor_gl`, no `Rough`)
yields the channels it has, not an error.
**Acceptance.** Adapter unit tests cover a full set, a colour-only texture, a channel over the envelope, and the old
`Diffuse` spelling; the live test suite still passes (`providers/polyhaven/live.test.ts`).
**Evidence.** `npx vitest run --root .plugins/AmbientCG providers/polyhaven` with the new cases named; one measured live
set printed (ids, per-map bytes).
**Limits.** No packed maps until their channel order is measured; no 2K maps that exceed the envelope.
**Depends on.** PH02 (the editor has to accept a set before the adapter offers one); can be built in parallel once
PH02's record shape is agreed.
**Status.** **Done 2026-12-03** at the code level. `ProviderAdapter` gained `materialMaps` + `materialMap(id, channel,
 size)` with the editor's own channel names; the relay serves `/v1/assets/{id}/map/{channel}` (404 listing what a store
does serve, 404 for a map on a sky host, the store's own sentence for a texture that lacks one); `relayPaths.map()` feeds
`generate.ts`, which writes `download.maps` with `?size={size}` and refuses an unknown channel by name; `provider.json`
declares the three channels and `pickMap` serves `nor_gl`, `Rough` and `AO` — never `nor_dx`, `arm` or `rough_ao`.
**Evidence.** `docs/EVIDENCE.md` §PH03: depot typecheck 0, **83 tests**, `npm run chain` **4/4 in 73 s** with the browser
install passing (`requestsBeforeAllow=0`), both lock files moved on purpose (+210 B of descriptor).
**What it deliberately is not.** No live `materialMap` call (the live suite is skipped without the network flag), and no
rendering: the panel does not ask for channels yet (PH04).

### PH04 — The panel shows what a set is

**Goal.** A person chooses channels and sees what they cost before importing.
**Steps.** Channel checkboxes or a "PBR set" selector next to the size selector; the sub-line under a card says which
maps exist ("colour + normal + roughness"); the import button says what it will fetch; the multipart refusal and the
partial-set message are sentences, not statuses.
**Acceptance.** Colour-only, colour + normal, and a full set are each one click; the cost sentence names characters
against `libraryChars`; keyboard order reaches the channel controls.
**Evidence.** Panel spec screenshots plus the DOM assertions; the measured cost string for `church_bricks_02` 1K.
**Limits.** No per-channel resolution (one size per set).
**Depends on.** PH02, PH03.
**Status.** **Done 2026-12-03.** `src/app/PluginPanel.tsx` shows an **Extra maps** fieldset with exactly the channels the
descriptor declares, a sentence naming what the click fetches, and the envelope (4,000,000 characters an image, 4,500,000
a store). The choice reaches `Import`, `Import & paint` and **Import selected**. Measured: `PH04_MAPS
offered=normalMap,roughnessMap,aoMap defaultSentence=colourmap-only keyboard=focusable` in
`tests/polyhaven-second-store.spec.ts` (1 passed, 58.9 s). **Limits:** the federated grid still imports the colour map
only, and the relief was never looked at.

### PH05 — Skies: a decision, not a wish

**Goal.** Close the sky question one way or the other.
**What is already measured.** Poly Haven's only LDR option is a full-resolution tone-mapped JPEG: 16,384–24,576 px
wide, 6.65–37.60 MB. The editor reads a sky at most 8,192 px and embeds at most 4,000,000 characters. Two HDRIs are
inside the width cap (`lot_01` 4.98 MB, `lot_02` 6.41 MB) and still fail the bytes. The relay is a Worker with no
image pipeline; resizing in the panel means fetching 21 MB to throw away 95 % of it, and the editor refuses `.hdr`/`.exr`
by design.
**Options.** (a) **Close it as a refusal**, with the numbers, in `LICENCE.md` and the README — this is what ships
today and it is honest. (b) Add a downscale step to the relay (needs a Worker-side image library that survives the
bundle budget, plus a privacy sentence, because the panorama then passes through our code). (c) Wait for the editor to
grow an environment-map/HDR path, which is an editor feature (§10).
**Acceptance.** One option is chosen, written into `LICENCE.md`, and — if (a) — the panel's `kinds` stays
`["material"]` with the sentence a user reads.
**Evidence.** The measurements above, plus a timing if (b) is attempted.
**Limits.** Nothing here makes a 6.65 MB panorama fit a 3 MB envelope.
**Depends on.** Nothing. **Blocked by.** (b) needs a decision on a WebAssembly image decoder inside the relay.
**Status.** **Done 2026-12-03: option (a), the measured refusal.** Written into
[providers/polyhaven/LICENCE.md](providers/polyhaven/LICENCE.md) with the reason (b) is not taken: the relay never decodes
an image — it checks the header, the byte length and the JSON dimensions and passes bytes through — so a downscaler would
make it an image processor on the operator's Worker, with a new dependency and a new bill. `kinds` stays `["material"]`, so
no sky slot is ever generated; the generator test refuses a sky for a materials-only kind and `sky()` still answers with
the measurement. **Limit:** nothing here makes a 6.65 MB panorama fit a 3 MB envelope.

### PH06 — The credit is visible *(F33)*

**Goal.** The store's CC0 credit stops being a declared string nobody sees.
**Steps.** The panel's `subtitle`/`tags` carry "CC0 1.0 · polyhaven.com" (there is no licence field on a material and
there will not be one — ROADMAP §7); the palette row's category already names Poly Haven (U8); the consent screen keeps
the longer sentence.
**Acceptance.** The credit is in the panel's own rendered text, measured in the DOM, not only in `NOTICE.txt`.
**Evidence.** The spec's assertion on the rendered string.
**Depends on.** Nothing. **Blocked by.** F33's decision about where text lives — the plugin owns its panel copy, so
this should be small.
**Status.** **Done 2026-12-03, as a card tag.** `ProviderLicence` gained an optional `tag`
(`framework/src/types.ts`), the generator refuses one over the editor's 40-character cap rather than let the panel drop it
silently, and the relay stamps it on every card beside the snapshot tag. Both stores declare one in `provider.json`:
`Poly Haven · CC0 1.0`, `ambientCG · CC0 1.0`. The longer `credit` sentence still goes to `NOTICE.txt` and the consent
screen. Measured: 85 unit tests passed (2 new: the tag rendered, the over-long tag refused), `npm run chain` 4/4 in 49 s,
and the browser spec's assertion that the Poly Haven card contains `Poly Haven · CC0 1.0` (1 passed, 59.2 s).
**Limit:** the tag is a fixed string per store, so a per-asset licence difference (Poly Haven has none today) would need a
second surface.

### PH07 — Publish both relays *(FX07, inherited)*

**Goal.** Real hosts instead of `*.penteract.example`.
**Blocked, honestly.** Needs a Cloudflare account and two real host names, which this environment does not have. Until
then every browser suite reaches the relay through `relay/dev.mjs`.
**Acceptance.** `provider.json` hosts are real; the two update fields resolve; the store loads from a public host with
consent.
**Depends on.** The user's credentials. **Blocked by.** That only.

### PH08 — Release 0.2.0 with evidence

**Goal.** The set feature ships as a version, with the same evidence discipline as FX16.
**Steps.** `npm run chain` 4/4; the journey with **both** stores including a PBR set; the Poly Haven spec; the docs
truth pass (README, ADAPTERS, CAPABILITIES, this file's status column); the version and changelog entry.
**Acceptance.** A clean profile imports a set from Poly Haven, paints it, saves, reloads offline, and the verifier
reports `ok` for every channel it re-fetches.
**Limits.** Same flake as FX14: the journey can time out on the live Poly Haven step under load (3 of 4 runs, all after
the step that passed).
**Depends on.** PH02–PH04, PH06.
**Status: DONE 2026-12-03.** The release ships as **0.2.0** and the acceptance is met end to end. Two product bugs had to be
fixed to get there, both older than this roadmap and both found by the journey: **(1)** `UserMaterialStore` used
`penteract.materials.v1` — the key `MaterialStore` keeps plugin imports in — and `attachStore` deleted it on every boot, so
any imported material vanished on reload; the user-material library now has its own key (`penteract.user-materials.v1`) and
only *reads* the shared one, to rescue an array a previous build misfiled there. **(2)** `MaterialStore.loadImports`
registered a stored import without `materialMapFields(record.maps)`, so a set came back from storage texture-only; it now
passes its maps like the live import does. Measured: journey **1 passed (2.0 m)** with `PH08_VERIFY 2 checked, 2 ok, 0
unverifiable, 0 drifted, channels=church-bricks-02,church-bricks-02/normalMap`, `PH08_OFFLINE stored=2
poly=[{albedo:1049707, maps:1}]`, `offlineAsks=0`; `npm run chain` **4 of 4 in 52 s** packing
`morematerials.{ambientcg,polyhaven}-0.2.0.penteract-plugin.zip` (11,218 / 13,206 B); depot 85 tests, editor typecheck 0.
Limits: one Chromium profile, software WebGL, fixture relays; the reload retries card thumbnails (they fail offline by
design, asserted as “no material/sky/map bytes are fetched”, not as “no network at all”).

**Substep history.** **Open, one substep done (2026-12-03).** The audit found the release could not be honest yet: a set's maps were
stored only as data URLs, with no source URL and no digest, so `tools/verify.mjs` could re-check the colour map and nothing
else — “ok for every channel” was unfalsifiable. **Substep 1 (done):** `PluginMapProvenance` in `src/plugins/actions.ts`
records `channel`, `sourceUrl`, `finalUrl`, `bytes` and a SHA-256 per map; `StoredImport.mapsProvenance` in
`src/editor/material-store.ts` is additive and lenient (a damaged entry drops, the map still draws, and a document written
before the field loads unchanged); the verifier expands each record into one row per channel. Evidence:
`tests/plugin-actions.test.ts` asserts the normal map's own `finalUrl`/`bytes`/digest (the stub had to be fixed first — it
reused the colour map's URL for every reply, which is exactly the bug the assertion exists to catch), 33 tests passed
across three files, editor typecheck 0, and `npm run verify:demo` in the depot still reports `3 checked, 1 ok, 2 drifted`
with exit codes 0/1/1 as designed. **Remaining:** the journey that imports a set, paints it, saves, reloads offline and
runs the verifier against a live record; then the version bump and the archive rename (0.1.0 → 0.2.0 in `package.json`,
`package/plugin.json`, `framework/src/generate.ts`, `tooling/chain.mjs`).

**Substep 2 (2026-12-03): the journey now runs, and it found a real wall.** `tests/material-depot-journey.spec.ts` gained a
set step (the store's panel is where channels can be asked for — the federated grid has none — then `Import & paint` on
the face the journey already selected), a per-channel verifier run, and an offline-reload assertion for the map. The
verifier half **passes**: `PH08_VERIFY verify: 2 checked, 2 ok, 0 unverifiable, 0 drifted.
channels=church-bricks-02,church-bricks-02/normalMap`. The reload half **fails**, and the spec is left red on purpose:
after an offline reload the row's normal map is gone and `localStorage` holds **no imports at all** (`PH08_OFFLINE
stored=0`). Cause located in code: `MaterialStore.persist()` serialises the whole library and, when the text exceeds
`MATERIAL_LIBRARY_STORAGE_CHARS`, throws into a silent `catch` — “best effort” — so **one large set loses every imported
material**, not just its own maps. That is what stops PH08: the acceptance cannot be true until persistence is per-record
(or a refusal is shown), which is editor work, not store work.
**Also fixed on the way:** the journey now fails with a sentence when its relay port is already held, instead of silently
testing whatever relay was left running — two relays from the previous day were doing exactly that.

**Substep 2b (2026-12-03): the silent all-or-nothing write is gone; the loss is elsewhere.** `persist()` now tries the
single-value form and, past the cap, writes each import to its own key with `importsSplit` in the index — one texture that
does not fit loses only itself (`tests/material-asset.test.ts`, 31 tests, typecheck 0). The reload still fails, and the
probes moved the blame: the library **is** written (`main=3478408` at import time) and is **gone at the next boot**
(`main=0`, before any click), while every other origin key survives. No code in `src` removes it except
`MaterialStore.clear()`, which only tests call. Cause not identified; it is now a storage-layer question (origin near its
quota across a navigation) rather than the store's write path, and PH08 stays unticked with the journey red on purpose.

**Substep 2c (2026-12-03): the storage question is measured, and it is cumulative quota.**
`tests/storage-quota-probe.spec.ts` writes raw keys and a realistic store, reloading after each: 1 M and 2.5 M characters
survive, a third 3.48 M write is refused with `QuotaExceededError`, and a 3.4 M library written **alone** survives the
reload with its import intact (`before=3400260 → after=3400260, imports=1`). `navigator.storage.estimate()` reports a
10.7 GB quota, so the ceiling is `localStorage`'s own ~5 M characters, shared with every other key on the origin. That
rules out an app path that clears the library on boot and points at the shelf/consent/stamps keys competing with it; PH08
still needs the journey's per-key lengths logged across the reload to name the write that gives way.

### PH09 — Per-asset scale *(F28, inherited)*

**Blocked by data:** neither store publishes a physical size, so a per-asset `tileUnits` would be invented. Revisit if
a store starts publishing one. `polyhaven.com` shows a "real-world size" on the website but the API's `/assets` rows
carry none — confirm before closing.

---

## 3. Order and dependencies

```
PH01 ──> PH02 ──> PH03 ──> PH04 ──> PH08
          │
          └────> PH06 ──────────────┘
PH05 (independent decision)
PH07 (blocked: credentials)      PH09 (blocked: no data)
```

The honest critical path is **PH02**: everything visible in the panel is downstream of the editor agreeing to store a
second image per import. The rest is adapter plumbing and copy.

## 3b. More stores — measured, 2026-12-03

Asked after PH08 shipped: which other material libraries can this plugin carry? Every row below was probed from this machine
(`curl`, notes in §PH10–PH14), not recalled. The short answer is that **the two live stores are the only two that serve
single images**; every other candidate publishes a **zip** or hides the link behind a script, so a third store needs one
new capability before it needs an adapter.

| Store | Licence | Sets | Key / account | What one GET actually returns |
| --- | --- | --- | --- | --- |
| ambientCG | CC0 1.0 | 2,000+ | none | shipped in 0.2.0 |
| Poly Haven | CC0 1.0 | 850+ textures | none (free API) | shipped in 0.2.0 |
| **TextureCan** | CC0 1.0 | 650+ | none | **zip**, directly: `/downloads/{slug}/{slug}_{size}_{token}.zip` → 200 `application/zip`; `paper_0037` 1K = **634,565 B**, 10 entries (`color`, `roughness`, `metallic`, `ao`, `height`, `normal_opengl`, `normal_directx`, preview, two txt) |
| **cgbookcase** | CC0 1.0 | 582 | none | per-map PNGs under `cgbookcase.b-cdn.net/textures/thumbnails/{Id}_1K/{Id}_1K_{BaseColor,Normal,Roughness,AO,Height}.png`; the full download is a zip behind `/textures/thanks?t=…zip`, whose page (5,323 B) contains **no file URL** — scripted |
| **3DTextures.me** | CC0 | 1,300+ | none | listing `/?s=`; a post page (123,764 B) exposes **3 static images and no download/zip link** — scripted |
| ~~ShareTextures~~ | “custom CC0” | 1,700+ | none | **refused**: terms forbid automated downloading, hotlinking, and redistribution “in plugins or collections” — a browser plugin is all three |
| ~~FreePBR~~ | custom, non-commercial | 610 | none | **refused**: free for games only, and the author asks the file sets not be redistributed from elsewhere |
| ~~texture.ninja~~ | CC0 | — | none | deferred: **not seamless**; the editor tiles every material 4× by default |

**The capability `src/core/zip.ts` already gives us:** `readZip` (with `ZipLimits`) is what the plugin packager uses
(`src/plugins/package.ts:494`), so an archive import reuses it and adds no dependency.

### PH10 — Archives: a store may publish a set as a zip *(done, awaiting a store to use it)*

**Goal.** One import that can fetch a **zip** and take its named maps, without weakening anything the single-image path
proves.
**Steps.** (1) Contract: an optional `download.archive` (`{id}`/`{size}` placeholders, `sizes`, `entries` mapping
`color|normal|roughness|ao|height` to a file-name pattern) — additive, refused when `path` and `archive` are both absent.
(2) Relay: serve `application/zip` under a byte cap, with the same host and size rules as an image.
(3) Editor: `readZip` at the import action, pick the declared entries, prove each one as an image exactly as it proves a
fetched map (magic bytes, 64–4096 px, per-image envelope), then store it with the channel provenance PH08 added.
(4) Generator + `PLUGIN-FORMAT.md` + tests.
**Acceptance.** A fixture store that answers with the real TextureCan 1K shape imports a row whose colour **and** normal
map are the zip's own files, the row count stays one, and a zip missing a declared entry refuses the whole import.
**Limits.** Zip sizes count against the same budgets; nested folders are read by the entry pattern, not by guessing.
**Depends on.** PH02–PH04, PH08. **Blocked by.** Nothing.

**Substep 1 (done 2026-12-03): the contract and the editor half, measured against a real archive.** `download.archive`
(`{ color, maps }`, each value a fragment of an entry's name) validates in `src/plugins/services.ts` and refuses a
descriptor that declares both `maps` and `archive`. `openServiceArchive` in `src/plugins/actions.ts` opens the zip, picks
exactly one entry per channel — none or two refuses the whole import — and each entry is proved by the same header,
dimension and envelope checks a fetched map gets; the colour map's provenance and every `PluginMapProvenance` now carry
the `entry` they came from beside the archive's URL.

**The first live run failed, and that was the finding.** `readZip` in `src/core/zip.ts` is the **package** reader: it
accepts only stored entries, because the editor writes only stored entries. The real TextureCan archive (634,565 B) is
deflated, so every entry was refused with “compressed with method 8”. `readZipArchive` now reads methods 0 **and** 8
through `DecompressionStream("deflate-raw")`, with a capped inflate, a CRC per entry and the same refusals for zip64,
multi-disk, encryption and streamed entries; `readZip` itself is untouched, so the packager behaves exactly as before.
**Measured:** the live zip opens as `color=paper_0037_color_1k.jpg:177220`, `normalMap=paper_0037_normal_opengl_1k.png:9609`,
`roughnessMap=89991`, `aoMap=5220`; `tests/plugin-archive-import.test.ts` **8 tests** (including a deflated fixture, so
the inflate path is guarded without the network), 45 tests across four plugin files, editor typecheck 0.
**Substep 2 (done 2026-12-03): the relay, the generator and the verifier.** A provider may now declare
`materialArchive: { color, maps? }` + `materialZip(id, size?)`; the generator writes it as `download.archive` and points
`download.path` at `/v1/assets/{id}/set.zip` (with `?size={size}` when the store has sizes), refusing `materialMaps` beside
it and refusing an empty or over-long entry. The relay's `serveArchive` passes the store's bytes through under the image
cap after proving they start with `PK` — a 200 that is really an HTML error page does not look like a set — and a sky host
or a single-image store answers 404 with its own sentence. `tools/verify.mjs` gained `zipEntry` (central directory only,
`node:zlib` for method 8) and a `changed:entry` status: an archive import's `entry` is opened inside the zip and hashed,
so a repacked archive is not drift and a changed map cannot hide behind an unchanged length. **Measured:** depot typecheck
0, `npm test` **89 passed / 3 skipped**, `npm run chain` **4 of 4 in 53 s**; the new cases cover a deflated archive through
`verifyRecords` (ok, `changed:image` for a replaced map, `changed:entry` for a removed one), the generator's archive
descriptor and refusals, and the relay's 200/404/502 answers.
**What is left for PH10 is not machinery but a customer:** no provider declares an archive yet, so the end-to-end run through
a generated plugin belongs to PH11, where a real TextureCan adapter supplies one. Until then the archive path is proven
against the store directly plus fixtures, and that limit is stated wherever it is claimed.

### PH11 — TextureCan (CC0, 650+ sets) *(done, in the browser too)*

**Measured.** Detail page `/details/{id}/` carries the per-resolution zip links; the 1K zip is 634,565 B and its colour map
is 177,220 B (≈236 K characters as a data URL, comfortably inside the 4,000,000 envelope). Both `normal_opengl` and
`normal_directx` ship, so the entry pattern must name the **OpenGL** one (F36's rule: never DirectX).
**Steps.** Adapter: browse by category from the site's own listing, detail by id, and a zip URL taken from the detail page's
links (the token is part of it); no key, a descriptive User-Agent, ≤1 request/s.
**Acceptance.** Browse, pick `paper_0037`, import at 1K, paint, and the row carries colour + normal + roughness; the licence
sentence names CC0 1.0.
**Depends on.** PH10. **Blocked by.** Nothing.

**Done 2026-12-03, and the store answered more than the plan expected.** The adapter (`providers/texturecan/adapter.ts`)
uses the store's **own search**: `/search/{query}/{page}/` answers 20 rows and links its pages, `/search/?q=` is a 404, and
an empty query browses `/category/New/{page}/`, which ends at page 33 with 10 rows — 650 textures, the number the About page
quotes. Categories are path segments rather than a query parameter, so the panel's filter chooses a different URL shape.
**Measured limits:** the store has 14 categories and the editor's panel allows 12 choices, so `Food` and `Paper` are
searchable but not offered as filters; the store publishes no total, so `total` is the page-aligned estimate; and a 1K
archive can exceed what one request may weigh — `paper_0037` (id 658) is 634,565 B while texture 361's is 9,685 KB against
the 8 MB cap, refused with its own size rather than truncated (F39).

The end-to-end proof, with the provider's own bundled relay answering live on 2026-12-03:

```
PH11_LIVE /v1/assets/658/set.zip?size=1K        -> 200 application/zip 634565B head=80,75,3,4
PH11_LIVE /v1/assets/658/material.jpg?size=1K   -> 200 image/jpeg      177220B head=255,216,255,224
PH11_LIVE /v1/assets/658/preview.png            -> 200 image/png       137911B
PH11_LIVE /v1/assets/658/material.jpg?size=4K   -> 404 “658” has no “4K” image; this store serves 1K, 2K.
PH11_LIVE /v1/assets/658/set.zip?size=8K        -> 404 “658” has no “8K” archive; this store serves 1K, 2K.
```

`material.jpg` is the archive's `_color_` entry, unzipped inside the relay — the same bytes the import would store. The
chain packs `morematerials.texturecan-0.2.0.penteract-plugin.zip` (**109,292 B**) beside the other two, and the depot's
contract suite is **97 passed / 3 skipped**. Provider docs: [LICENCE.md](providers/texturecan/LICENCE.md) (CC0, and the
access terms it does **not** have) and [README.md](providers/texturecan/README.md).
**Substep 2 (done 2026-12-03): the browser journey, and the editor piece it needed.** `tests/texturecan-archive-store.spec.ts`
installs the generated archive into a clean profile, approves the fixture host from the panel, searches the store's own
`/search/paper/`, opens `658`, ticks normal/roughness/AO and imports once. It found one real gap first: `PluginPanel`
built its channel boxes from `download.maps` only, so an archive store offered **no** maps and would have imported colour
alone — the boxes now come from `download.archive.maps` when that is the descriptor's shape. Measured:

```
TEXTURECAN_SET row=plugin-morematerials.texturecan-materials-658 rows=1 albedo=236319 normal=12834
               roughness=120011 ao=6983 archive=634565B requests=1      (1 passed, 48.2 s)
```

One request carried the whole set, the row holds four maps, there is no second row, and the import added no undo step.
Regressions checked afterwards: `tests/polyhaven-second-store.spec.ts` **2 passed (1.3 m)** (its map boxes still come from
`download.maps`), the four plugin unit files **45 passed**, editor typecheck 0. PH12/PH13 remain blocked on their own
measurements; PH11 has nothing left open.

### PH12 — cgbookcase (CC0, 582 sets) *(needs a measurement first)*

**Measured.** Asset ids are `BirchBark01`; 1K per-map **thumbnails** exist at a predictable CDN path, but the full-size
files and the download itself sit behind `/textures/thanks?…`, a 5,323-byte page with no URL in it (scripted), and
`…/textures/{Id}_1K/{Id}_1K_BaseColor.png` answers 404.
**Blocked by.** That scripted step: either a documented endpoint, or the thumbnails are the only legal per-map route — which
would cap the store at preview resolution and is not worth shipping. Measure before writing an adapter.

### PH13 — 3DTextures.me (CC0, 1,300+ sets) *(needs an audit first)*

**Measured.** CC0, one-person project, the largest CC0 catalogue after ambientCG; listing works with `/?s=`, but a post page
carries no download or zip link at all — the maps are injected by script (or a per-post link the static HTML does not show).
**Blocked by.** The same audit as PH12. If it turns out to be a zip, it lands on PH10 like TextureCan.

### PH14 — Refusals written down *(done here)*

ShareTextures and FreePBR are **refused** with their clauses quoted in [docs/CAPABILITIES.md](docs/CAPABILITIES.md) (F37),
so nobody adds them later believing "CC0" was the whole story; texture.ninja is deferred for seams rather than licence.

## 4. What this plan deliberately does not do

- **No 2K sets** until a normal map can be stored (4.33 MB of JPEG against a 3,000,000 B envelope).
- **No packed maps** (`arm`, `rough_ao`) until their channel order is measured from a pixel; the separate `Rough` and
  `AO` maps exist for exactly this reason.
- **No Poly Haven models, no HDR skies, no terrain** — §10 of the main roadmap, and the sky half is a refusal.
- **No second panel, no per-store settings screen.** One panel, one chooser, one shelf.
- **No document is a tick.** PH01–PH09 close only with the evidence named under each.
