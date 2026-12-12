# Poly Haven: what "fully implement" still means

**Created:** 2026-12-03. **Status:** **PH01–PH16, PH20 and PH21 done**, **PH19 refused for its terms** (all on 2026-12-08);
**PH17 is built but open** (it needs a real Pixabay key to close), **PH18 parked** (its terms pass, but Pexels has paused new
API keys — PH07 is blocked on a deployment). **Six stores
ship and a seventh packs**: ambientCG, Poly Haven, TextureCan, cgbookcase, 3DTextures.me, Openverse — and Pixabay, whose
archive is built and whose import is not yet measured. §3b was re-measured
2026-12-05 and now names **six further libraries** — two with keyless catalogues, one keyless *and* CORS-open, three on a
free API key — beside four measured refusals. PH13 measured 2026-12-08 what PH12's audit had only guessed: 3DTextures.me
ships no zip at all, so it is a **map store** and the fifth shipped store.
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
decision that can close as a refusal, PH06–PH08 finish the store, and PH09 closed through U11's fractional `tileUnits`.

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
then every browser suite reaches the relay through `relay/dev.mjs`. **The code side is checked:**
`node tooling/deploy-check.mjs` reads `relay/wrangler.toml` and all eight `provider.json` files, lists the four placeholder
lines and the eight placeholder hosts, prints the five steps (hosts, `[vars]`, repack with real hosts, `wrangler deploy`,
`/v1/health`), and exits 1 until no placeholder remains.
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

### PH09 — Per-asset scale *(F28, inherited)* *(done 2026-12-09)*

**The old premise was wrong, and this task said “confirm before closing”.** The note read: neither store publishes a
physical size, so a per-asset `tileUnits` would be invented. Half right. **Poly Haven publishes none** — its `dimensions`
field is pixels (`[2000,2000]` for `church_bricks_02`, whose `max_resolution` is `[8192,8192]`), and its asset page carries
the same pixel pair; the “real-world size” remembered on the website is not there today. **ambientCG publishes one on every
search row, in centimetres**, keyless and by default (`include` not needed):

| Asset | `dimensionX` | The site says |
| --- | --- | --- |
| Carpet016 | 170 | “Dimensions ca. 1.7 m × 1.7 m” |
| Tiles105 | 100 | “ca. 1 m × 1 m” |
| RoofingTiles014A | 290 | “ca. 2.9 m × 2.9 m” |
| Asphalt022 | 185 | “ca. 1.85 m × 1.85 m” |
| Snow006 | 250 | “ca. 2.5 m × 2.5 m” |
| Fence008A | 190 | “ca. 1.9 m × 1.9 m” |

Six assets, six matches: the API's number is the site's number in centimetres. So this store is a data source, and the note
that said otherwise is corrected here (and in ROADMAP.md's U9 row).

**The blocker was the editor's format, and it is gone (2026-12-09).** `tileUnits` was a **whole number from 1 to 64** in
every gate; U11 made it a **decimal 0.25–64 with two places** (`src/world/tile-units.ts` and the descriptor, the stored
readers, the palette, the inputs and a world material). A whole number keeps its exact meaning, so no stored material,
saved world or descriptor changes. Rounding was **rejected, not adopted**: nearest-whole turns 1.7 into 2 (+18%) and 2.9
into 3 (+3%), a scale nobody measured.

**Shipped in this depot, same day:** `tileUnitsOf` (`providers/ambientcg/adapter.ts`) divides `dimensionX` by 100 and keeps
two decimals; `rawOf` and `cardOf` carry it; `framework/src/types.ts` adds it to the card contract; the generator maps
`search.fields.tileUnits` in every service descriptor; and `recordOf` keeps it in the catalogue snapshot, which was rebuilt
on 2026-12-09 (517 materials carry a scale) and answers `Carpet016` at **1.7**. The relay merges the same number into its
live detail answer, so a card keeps its scale when it is opened, and every archive was rebuilt with the field mapped
(ambientCG 11,489 B after the manifest named Penteract as author and the store as source). A browser test installs that archive and imports `Carpet016` through the real snapshot and relay:
`CARPET_SCALE name=Carpet 016 tileUnits=1.7`. Measured:
`Carpet016` 170 → **1.7**, `Tiles105` 100 → **1**, a row with no size → no card value (the descriptor's 4 stays), and
20 cm → no card value instead of a clamp. A browser import through the real panel stored **1.7**, not 2. Evidence in
`docs/EVIDENCE.md` §PH09/U11.

**Depends on.** PH02 (the import path that reads a card's `tileUnits`). **No longer blocked by** the editor's format.

---

## 3. Order and dependencies

```
PH01 ──> PH02 ──> PH03 ──> PH04 ──> PH08
          │
          └────> PH06 ──────────────┘
PH05 (independent decision)
PH07 (blocked: credentials)      PH09 (done 2026-12-09)
```

The honest critical path is **PH02**: everything visible in the panel is downstream of the editor agreeing to store a
second image per import. The rest is adapter plumbing and copy.

## 3b. More stores — measured 2026-12-03, re-measured 2026-12-05

Asked after PH08 shipped, and re-asked after MP12.01 closed (2026-12-05): which other free libraries can this depot carry,
**including the ones that want a free API key**? Every row below was probed from this machine (`curl`, notes in
§PH10–PH21), not recalled. Two answers changed at this survey: **cgbookcase and 3DTextures.me both do publish keyless
catalogues** (the earlier rows said they had none, which was wrong — the catalogue was on an API nobody had tried), and
**Openverse is the first candidate that needs neither a relay nor a key**, because it answers with
`access-control-allow-origin: *`.

| Store | Licence | Sets | Key / account | What one GET actually returns |
| --- | --- | --- | --- | --- |
| ambientCG | CC0 1.0 | 2,000+ | none | shipped in 0.2.0 |
| Poly Haven | CC0 1.0 | 850+ textures | none (free API) | shipped in 0.2.0 |
| **TextureCan** | CC0 1.0 | 650+ | none | **zip**, directly: `/downloads/{slug}/{slug}_{size}_{token}.zip` → 200 `application/zip`; `paper_0037` 1K = **634,565 B**, 10 entries (`color`, `roughness`, `metallic`, `ao`, `height`, `normal_opengl`, `normal_directx`, preview, two txt) |
| **cgbookcase** | CC0 1.0 | **582** | none | **keyless JSON catalogue** at `…/api/textures` (200, **231,380 B**, 21 categories, each record lists its own `files`); the set is a **referer-gated** zip at `cgbookcase-volume.b-cdn.net/t/…` — `BirchBark01_1K.zip` **2,866,756 B**, 5 deflated maps, 512×1024 — **PH12, shipped** |
| **3DTextures.me** | CC0 | 1,508 posts | none | **keyless WordPress REST** `/wp-json/wp/v2/posts` (200, `X-WP-Total: 1508`, **497,349 B** for 24 posts with their content) **and** a keyless public **Drive folder** per post (`embeddedfolderview` → 5,458–7,992 B naming every map), one PNG/JPEG file per map — **PH13, shipped** |
| ~~ShareTextures~~ | “custom CC0” | 1,700+ | none | **refused**: terms forbid automated downloading, hotlinking, and redistribution “in plugins or collections” — a browser plugin is all three |
| ~~FreePBR~~ | custom, non-commercial | 610 | none | **refused**: free for games only, and the author asks the file sets not be redistributed from elsewhere |
| **Openverse** | CC0 filter (`license=cc0`) | 240 per query (a cap) | **none** (anonymous quota) | **200 JSON, `access-control-allow-origin: *`**; `url`, `width`, `height`, `filesize`, `thumbnail`, `attribution` per hit; anon **100/min burst, 1,000/day**; `page_size` over **20** is a 401; the full file is on the contributing site, so the import still needs the relay — **PH16, shipped** |
| **Pixabay** | Pixabay Content License | photo library | **free key** | `400 “Invalid or missing API key”` without one; documented `?key=` search returning `largeImageURL`/`user`/`tags` — **PH17** |
| **Pexels** | Pexels License | photo library | **free key — paused** | **terms pass** (no hotlink rule; a response cache is *asked for*), but `pexels.com/api` now says “New API key issuance is currently paused and cannot be requested.” — **PH18 parked** |
| ~~Unsplash~~ | Unsplash License (+ API attribution) | photo library | **free key** | **refused**: Guidelines §1 and API Terms §6 require hotlinking for **every** use of the image; an import stores bytes in the project and draws them with no `images.unsplash.com` reference — a material breach, not a caching risk — **PH19** |
| ~~Blendkit~~ | Royalty Free / CC0 | 3,254 “brick” materials in one query | none for search | **refused**: the API answers 200 keyless, but `files[].fileType` is **`blend`** — 3D materials with no image maps the editor could import |
| ~~textures.com~~ | subscription | largest commercial library | **paid** | **refused**: `/api` is a 404 HTML page; no free public API |
| ~~OpenGameArt~~ | mixed CC0 / CC-BY / CC-BY-SA / GPL | 40,595 textures | none | **refused**: `/api/v1/assets` 404 and a CC0-only shelf cannot carry the licence mix |
| ~~Sketchfab~~ | per model | 1M+ models | OAuth per end user | **out of scope**: the Download API needs the person to sign in and returns glTF, not maps |
| ~~texture.ninja~~ | CC0 | — | none | deferred: **not seamless**; the editor tiles every material 4× by default |

**The capability `src/core/zip.ts` already gives us:** `readZip` (with `ZipLimits`) is what the plugin packager uses
(`src/plugins/package.ts:494`), so an archive import reuses it and adds no dependency.

## 3c. A key is not a settings field yet (measured 2026-12-05)

Pixabay, Pexels and Unsplash all want a **free API key**, and the honest first question is not "which key" but "how does
it travel". Measured in the editor: `src/plugins/services.ts:213` and `:218` refuse `headers` and `credentials` in a
service descriptor, with the sentence at `:244` — *“the editor always sends one GET with no body, headers, credentials or
referrer”* — and `src/plugins/fetcher.ts:392` makes the same promise to the user. `manifest.settings` is real and typed
(PL04.02, `src/plugins/settings.ts`), but it reaches `ctx.plugin.settings` only: **nothing carries a setting into a fetch**.

That leaves two models, and they are not equivalent:

| Model | Where the key lives | Works today | Cost |
| --- | --- | --- | --- |
| **a. Relay-held** | the provider's own Worker, `env.<STORE>_API_KEY` | **yes** — the relay already adds a User-Agent and can add one header | every user spends the operator's quota; a keyless install gets a 401 with a sentence |
| **b. Per-user** | a plugin setting the person types | **no** — needs an editor capability: a declared secret setting, a declared header, and a way to keep it out of logs and URLs | the person brings their own quota; a new upstream ask |

**PH15 decided (a) on 2026-12-08**, and (a) is built: `framework/src/keys.ts` reads `env.<STORE>_API_KEY` in one place and
the store discloses the arrangement on consent and on every card. A key in a **URL** is not a third model: it is (a) or (b)
leaking into relay logs, and the privacy sentence in FX02 rules it out. (b) is written down as an upstream ask in
`docs/CAPABILITIES.md` F40.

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

### PH12 — cgbookcase (CC0, 582 sets) *(done 2026-12-05: adapter, chain, editor journey)*

**Measured (2026-12-05) — catalogue.** `https://www.cgbookcase.com/api/textures` answers 200
`application/octet-stream`, **231,380 B**, **582 records**, each with `id`, `title`, `tags`, `queries`, `releasedate`,
`resolution`, `categories` (**21**: Tiles 94, Leaves 68, Road 67, Walls 49, Metal 43, Rock 39, Natural Stone 35, Fabric 34,
Wood 33 …) and `files`, the map list itself: Base_Color 550, Height 552, Roughness 552, Normal 551, AO 383, Metallic 63,
Opacity 66, variants 8. `resolution` does **not** predict which archives exist (Birch Bark 01 says 6 and serves 1K–6K;
Manhole Cover 16 says 8 and serves 1K–8K).

**Measured (2026-12-05) — the archive, which is what this task was waiting for.** The route chunk
(`_app/immutable/nodes/12.B_lR1wRB.js`, 2,416 B) waits 3.3 s and then clicks an `<a download>` at
`https://cgbookcase-volume.b-cdn.net/t/{t}`, where `{t}` is the detail page's own `t=` parameter — `{Stem}_{N}K.zip` or
`{Stem}_MR_{N}K.zip`, with `_MR_` present per texture (`BlackTiles07_MR_4K.zip`, `BirchBark01_4K.zip`) and **never** in the
entries. The host is **referer-gated**, exactly `https://www.cgbookcase.com/` (no referer → 403, `https://cgbookcase.com/`
→ 403, `Origin` alone → 403, the preview host's `/t/` and the site's `/t/` → 404). With that one header:

| Archive | Bytes | Cap (8,388,608 B) |
| --- | --- | --- |
| `BlackTiles07_MR_1K.zip` | **1,341,831** | fits |
| `BirchBark01_1K.zip` | **2,866,756** | fits |
| `BlackTiles07_MR_2K.zip` | **4,367,791** | fits |
| `ManholeCover16_1K.zip` | **6,430,984** | fits |
| `Jeans03_MR_1K.zip` | **8,763,846** | **over** |
| `BirchBark01_2K.zip` | **10,878,462** | **over** |
| `BirchBark01_4K.zip` | **38,561,895** | **over** |

Two were opened: `BirchBark01_1K.zip` is **5 deflated entries, all 512×1024** (BaseColor 1,574,775;
Normal 1,574,775; AO/Height/Roughness 525,665 each) and `BlackTiles07_MR_1K.zip` is **5 deflated entries, all 1024×1024
RGBA** (Roughness 681,905; BaseColor 303,009; Normal 169,522; AO 138,003; Height 70,409). **Sets are not all square**, and
all entries are deflated — which PH10's `readZipArchive` already reads. Full log:
[providers/cgbookcase/fixtures/TRANSPORT.md](providers/cgbookcase/fixtures/TRANSPORT.md).

**Verdict: admitted.** The bytes exist, they are CC0, they are one archive per set, and the gate is a **referer, not a
credential** — the adapter runs in the relay and already sets its own headers (`providers/texturecan/adapter.ts:229`), so no
framework change is needed. The editor's own fetcher sends none (`src/plugins/fetcher.ts:392`), which is why this store is
relay-only like the others.

**Steps.** (1) Adapter: `search` over the 582 records by `queries`/`tags`/`title`; `detail(id)` reads
`/textures/{slug}` for the `t=` value and the size `<select>`; `materialZip(id, size)` swaps the `_{N}K` token and sends
`Referer: https://www.cgbookcase.com/`. (2) `materialArchive` entries `_BaseColor`, `_Normal`, `_Roughness`, `_AO`,
`_Height`. (3) Declare `sizes: ["1K","2K"]` and refuse an archive over 8,388,608 B **by name** (F30's rule), because
Jeans 03 at 1K is 8,763,846 B. (4) Facets from the 21 categories, slugs for the spaced ones.
**Acceptance.** Search “bark”, open Birch Bark 01, import at 1K, and the row carries colour + normal + roughness + AO from
**one** request; a set whose `files` list has no `Normal` refuses that box by name instead of importing a guess; and
Jeans 03 at 1K refuses with its own byte count instead of truncating.
**Limits.** Two archives of 582 were opened; 3K/6K/8K were probed for existence only; `_MR_` is carried through verbatim
because its meaning is not established. No published rate limit was found, so the adapter keeps to ≤1 request/s.
**Depends on.** PH10 (done). **Blocked by.** Nothing — the audit that held this task is closed.

**Substep 1 (done 2026-12-05): the adapter, its tests and its package.** `providers/cgbookcase/` holds `adapter.ts`,
`entry.ts` (one archive member by fragment, on the framework's own zip reader), `provider.json`, `relay.ts`, `package.ts`, a
deterministic `icon.ts`, `dev.mjs`, `LICENCE.md`, `README.md`, and two fixtures cut from the store's real answers (six
catalogue rows; the real `<select>` and anchor of Black Tiles 07). The packer accepted the descriptor with
`problems=0 warnings=0`, and the generated `services/materials.json` carries
`/v1/assets/{id}/set.zip?size={size}`, `sizes: ["1K","2K"]` and the four entry fragments. Measured:

```
$ npm.cmd run typecheck                                     -> 0
$ npx.cmd vitest run --root . providers/cgbookcase/adapter.test.ts -> 10 passed
$ npm.cmd test                                              -> 107 passed | 7 skipped (14 files passed | 3 skipped)
$ CGBOOKCASE_LIVE=1 npx.cmd vitest run --root . providers/cgbookcase/live.test.ts -> 2 passed
$ node .cache/build/package-cgbookcase.mjs --host cgbookcase-materials.fixture-plugins.com
  morematerials.cgbookcase-0.2.0.penteract-plugin.zip 96,981 B · files=6 · read ok problems=0 warnings=0
```

The live tripwire proves the gate from the shipped path: the archive URL answers **403** without the referer and **200**
with it, and `_BaseColor` begins `89 50 4e 47`.

**Substep 2 (done 2026-12-05): in the release chain.** `tooling/chain.mjs` packs four archives and
`tooling/archives.lock.json` records all four (`97c…` → 96,981 B `9ac81307cb77…` for this store); `npm run chain` passed
**4 of 4 steps in 84 s**, install-test included, and the three archives that were already locked kept their digests — which
is what proves the review's PNG-writer extraction changed no bytes. The review also removed a duplicate `categoryValue`, a
dead `record` in `detailOf`'s tuple, `provider.json`'s unread `store` block, and two dead branches in `parseDetail` and
`archiveFor`.

**Substep 3 (done 2026-12-05): the editor journey, in a real browser.** `tests/cgbookcase-plugin.spec.ts` builds the
package from `provider.json`, spawns the store's relay shim, installs the archive through Discover in a clean profile,
allows the host, searches, opens a result, ticks the three maps and imports. Passed in 56.3 s:

```
CGBOOKCASE_SET row=plugin-morematerials.cgbookcase-materials-486 rows=1 albedo=404034 normal=226054
               roughness=909230 ao=184026 archive=1341831B requests=1
```

One request for the whole set (`/v1/assets/486/set.zip?size=1K`, 1,341,831 B), four maps stored from it, one new palette
row, no console error. Two obstacles were measured rather than assumed, and the first was a real editor gap:

1. **The editor's foreign-archive reader refused the store's zips.** `readZipArchive` rejected general-purpose flag bit 3
   (“is streamed, which is not supported”), and **every** entry of `BlackTiles07_MR_1K.zip` sets it: the local header
   carries zeros and each entry's size and CRC follow the data in a descriptor. The central directory already carries
   both, so `src/core/zip.ts` now reads a streamed entry like any other and never consults the descriptor; `readZip` — the
   editor's own package reader — still refuses the shape, because this editor writes none. Proven by a new test,
   `tests/plugin-archive-import.test.ts` → “PH12 streamed archives”, and by the eight existing ones beside it (35 passed
   with `plugin-package` and `plugin-fetcher-service`).
2. **A 1K set can be too large for the material library.** Birch Bark 01 (512×1024) needs ~5.6 M characters for colour +
   normal + roughness + AO as data URLs, over the 4,500,000-character budget (`MATERIAL_LIBRARY_STORAGE_CHARS` — the
   browser's own ceiling, which a plugin's `limits` cannot raise), and the editor refuses it by name. The journey therefore
   uses Black Tiles 07 (1024×1024, 1.7 M characters), and the provider README states the limit.

**Acceptance:** met, with one substitution. “Search bark, open Birch Bark 01, import at 1K” was the sentence this task was
written with; the set fits the 8,388,608-byte archive cap but not the editor's library budget, so the browser proof imports
Black Tiles 07 instead and the refusal for Birch Bark 01 is recorded above. The other two clauses hold as written: a set
with no `Normal` refuses that box by name (unit test), and an archive over 8,388,608 B refuses with its own byte count
(unit test, Jeans 03's measured 8,763,846 B).
**Still not claimed:** 3K/4K are not offered, the spec's host is the fixture host served by the local relay shim (PH07's
deployment is still blocked on a Cloudflare account and two host names), and the journey needs the store to be up because
the archive bytes are the store's own.

### PH13 — 3DTextures.me (CC0, 1,508 posts) *(done 2026-12-08: adapter, chain, editor journey)*

**Measured (2026-12-05).** A WordPress site with its REST API **open and keyless**: `/wp-json/wp/v2/posts?per_page=1`
answers 200 `application/json`, **24,021 B** for one record (`24906`, “Wood Base Walnut 001”, `content.rendered`
**19,062 B**). The post carries the preview `Material_2005.png` and **one download route** —
`/…/button-download-2/`, a page, not a file — and older posts link a Google Drive folder instead. So the catalogue is free
and the bytes are behind a click-through, the same shape as cgbookcase's thanks page.
**Measured (2026-12-08) — the download route, which is not a button and not a zip.** The sentence above was wrong twice,
and the probe is what showed it: `…/button-download-2/` is the **attachment page of the button image** (it answers 301 to
the post itself, `X-Redirect-By: Rank Math`), and every post's real link is a **public Google Drive folder** —
`drive.google.com/drive/folders/{id}` on current posts, `drive.google.com/open?id={id}` on the 2018-era ones. With no key:
`GET https://drive.google.com/embeddedfolderview?id={folder}` answers **200 text/html, 5,458–7,992 B**, naming every entry,
and `GET https://drive.google.com/uc?export=download&id={file}` answers **303** to `drive.usercontent.google.com` and then
the file: `Wood_Base_Walnut_001_basecolor.png` **1,107,324 B** 1024×1024, `_normal.png` **640,901 B**, `_ambientOcclusion.png`
**622,813 B**, `_roughness.png` **189,333 B**. **There is no archive anywhere**, so the task's own acceptance sentence
(“from a single archive request”) cannot hold: one import is one request per map, and the store declares `materialMaps`
rather than PH10's `materialArchive`.

**The catalogue, measured the same day.** `/wp-json/wp/v2/posts` answers 200 JSON with `X-WP-Total: 1508`; one page of 24
posts **with their rendered content** is **497,349 B** (the content is where the folder link and the preview live);
`?search=wood` gives 171 and `?categories=38180` (the `wood` term) gives 184; `/categories?per_page=100` is 3,010 B of 51
terms. A post's own `categories` field is **empty** — its term ids ride in `tags` — so a card never claims a category.

**The names changed twice**, and all three eras resolve by whole token: `_basecolor` (2020+), `_COLOR` / `_NORM` / `_ROUGH` /
`_OCC` (2016–2018), and `Material_{NNNN}.png` is the studio render that must never be picked.

**Substep 1 (done 2026-12-08): the adapter, its tests and its package.** `providers/3dtextures/` holds `adapter.ts`,
`provider.json` (`materialMaps`, 12 category slugs, tag `3DTextures.me · CC0 1.0`), `relay.ts`, `package.ts`, a deterministic
`icon.ts` (a 3×3 tile grid), `dev.mjs`, `LICENCE.md`, `README.md`, `adapter.test.ts`, `live.test.ts`, and three fixtures cut
from the store's own answers (two real posts, two real folder listings). The packer accepted it with
`problems=0 warnings=0`; the generated `services/materials.json` carries `/v1/assets/{id}/material.jpg`, the three
`map/{channel}` paths and **no** `sizes` (the store publishes one size per post).

```
$ npm.cmd run typecheck                                                     -> 0
$ npx.cmd vitest run --root . providers/3dtextures/adapter.test.ts          -> 14 passed
$ node .cache/build/package-3dtextures.mjs --host 3dtextures-materials.fixture-plugins.com
  morematerials.3dtextures-0.2.0.penteract-plugin.zip 22,429 B · files=6 · read ok problems=0 warnings=0
```

**Substep 2 (done 2026-12-08): in the release chain.** `tooling/chain.mjs` packs **five** archives and
`tooling/archives.lock.json` records all five; `node tooling/chain.mjs` passed **4 of 4 steps in 91 s**, the install-test
included, and the four archives that were already locked kept their digests. The new archive is
`morematerials.3dtextures-0.2.0.penteract-plugin.zip` **22,429 B** `84aee5a409f0…`.

**Substep 3 (done 2026-12-08): the editor journey, in a real browser.** `tests/3dtextures-plugin.spec.ts` builds the package
from `provider.json`, spawns the store's relay shim on 8807, installs it through Discover in a clean profile, allows the
host, searches “walnut”, opens `Wood Base Walnut 001`, ticks the three maps and imports. Passed in 54.0 s:

```
THREEDTEXTURES_SET row=plugin-morematerials.3dtextures-materials-24906 rows=1 albedo=1476454 normal=854558
                   roughness=252466 ao=830442 files=1107324+640901+189333+622813 requests=4
```

Four requests for the whole set (the colour map and three `map/` paths), four maps stored, one new palette row, no console
error. The four data URLs are 3,413,920 characters together — **76 % of the 4,500,000-character material-library budget** —
so one 1024×1024 set of this store nearly fills a plugin's library, and the README states that instead of hiding it.

**Acceptance:** met with one recorded change. “Import one set with its colour and normal map from a single archive
request” became **four file requests**, because no archive exists; and the credit is on every card (`3DTextures.me · CC0
1.0`, asserted in the journey). A set missing a map is refused by name (unit test: `stylized-cliff-rock-006` has no AO),
and a post with no folder is refused by name (`plastic-001-w-speckles-and-fingerprints`).
**Still not claimed:** the relay is not deployed (PH07 is blocked on a Cloudflare account and two host names, so the spec's
host is the local shim); the store has no size selector, so no 1K/2K choice is offered; a second set of this size would be
refused by the library budget; and only 15 posts' folders were opened, so nothing claims every post works.
**Depends on.** PH10 (not needed in the end — the route is not an archive). **Blocked by.** Nothing.

### PH14 — Refusals written down *(done here)*

ShareTextures and FreePBR are **refused** with their clauses quoted in [docs/CAPABILITIES.md](docs/CAPABILITIES.md) (F37),
so nobody adds them later believing "CC0" was the whole story; texture.ninja is deferred for seams rather than licence.

### PH15 — How a key travels *(done 2026-12-08: model (a), one env read, a disclosed key)*

**Goal.** A keyed store becomes admissible without breaking the fetcher's promise that it sends no headers.
**Measured (2026-12-05).** §3c: `headers` and `credentials` are refused by name in a service descriptor
(`src/plugins/services.ts:213`, `:218`, sentence at `:244`), `fetcher.ts:392` says the same, and `manifest.settings`
reaches `ctx.plugin.settings` only. Re-read 2026-12-08: unchanged — `fetcher.ts:607`–`:608` send
`credentials: "omit"` and `referrerPolicy: "no-referrer"`, so a key cannot ride a panel request.

**Decided 2026-12-08: model (a), the relay holds the key.** It is the only model the editor can carry today, and the one
that needs no upstream change. Model (b) — a per-user key typed into a plugin setting — needs three editor features this
plan does not own: a **declared secret setting**, a **declared header** (or a documented query-only key), and a way to keep
that value out of the URL, the log and the error text. It is written down as an upstream ask in
`docs/CAPABILITIES.md` F40, and PH17–PH19 ship on (a).

**What (a) costs, said out loud.** The operator's free key is every user's ceiling: Pixabay's 100 requests a minute and
Pexels's 200 an hour become the shelf's limit, and a deployment that gets popular is a deployment whose key is shared. That
is why a keyed store must say whose key signs the request, and this task makes that structural instead of a promise.

**Substep 1 (done 2026-12-08): one environment read.** `framework/src/keys.ts` holds `ProviderKey` (`env`, `disclosure`,
`tag`), `KEY_ENV`, `readApiKey`, `missingKeyRefusal` and `requireApiKey`. `readApiKey` is the **only** function in the depot
that reads `env` for a key; a store is handed the value by its relay and never looks at the environment itself. A missing
key is a sentence naming the setting, thrown **once at construction**, so no quota is spent on a request that cannot work:

```
Pixabay needs a free API key and this relay was started without one: set PIXABAY_API_KEY on the relay and search again.
Nothing was sent, so no quota was spent.
```

**Substep 2 (done 2026-12-08): the store says whose key it uses, in two places the editor already draws.**
`provider.json` gains an optional `key` block; `generate.ts` checks its `env` name against `KEY_ENV`, its `tag` against the
editor's 40, and appends its `disclosure` to the service purpose — the sentence the consent screen shows before the host is
allowed — refusing when the pair passes 140 characters. `relay.ts` draws the `tag` on every card beside the credit, so the
fact survives past the consent screen.

```
$ npm.cmd run typecheck -> 0
$ npx.cmd vitest run --root . framework/tests/generate.test.ts framework/tests/keys.test.ts framework/tests/relay.test.ts
  ✓ generate.test.ts (11 tests)  ✓ keys.test.ts (4 tests)  ✓ relay.test.ts (17 tests)     32 passed
```

**Acceptance:** met for (a). “One sentence per model” is F40. “One env read” is `readApiKey`, and a test shows a near-miss
name (`PIXABAY_KEY`, lower case) is not the key. “A keyed store's card that names whose key signs the request” is the
relay's `keyTag`, tested with a fake keyed adapter: the card carries `Pixabay · Content License` **and** `operator's key`,
and the key's value appears nowhere in the answer.
**Still not claimed:** no real keyed store exists yet, so PH17–PH19 still have to prove the round trip with a real key; the
key is held in the relay's memory and is not redacted from a stack trace if one is logged; and model (b) is not built.
**Limits.** (a) makes the operator's quota every user's ceiling; (b) is an editor feature this plan does not own.
**Depends on.** Nothing. **Blocked by.** Nothing. **Decision taken by the agent** on 2026-12-08 because the plan's own rule is
to choose and continue; PH17–PH19 are now unblocked for design, and a real key is still needed to close them.

### PH16 — Openverse (CC0 filter, keyless, CORS-open) *(done 2026-12-08: adapter, chain, editor journey)*

**Measured (2026-12-05).** `https://api.openverse.org/v1/images/?q=…&license=cc0` answers **200 JSON with
`access-control-allow-origin: *`**, 240 CC0 results for “seamless texture”, with `url`, `width`, `height`, `filesize`,
`license`, `license_url`, `attribution`, `thumbnail`, `provider` and `source` per hit; anonymous quota is **100/min burst
and 1,000/day sustained**, reported in `x-ratelimit-*` headers.

**Measured again 2026-12-08, and three things changed the plan.**

1. **Anonymous `page_size` may not exceed 20.** 24 answers **401** `page_size may not exceed 20 for anonymous requests`;
   the editor's page is 24, so one panel page is read from **two** API pages and sliced (`sliceFor`). Without that the
   shelf would skip four photos on every page turn.
2. **The import still needs the relay, so “start direct” is half wrong.** The search and the card image are on
   `api.openverse.org` (the `thumbnail` is the store's **own proxy**, `…/v1/images/{id}/thumb/`, 52,253 B), but the full
   photo is on the contributing site — `live.staticflickr.com` for the brick wall, `upload.wikimedia.org` for the asphalt —
   and the editor names **one** service host. So the bytes travel through this relay, like the other five stores.
3. **A photo the store cannot thumbnail says so, twice.** Its proxy answers **424** for a photo it cannot read back, and
   **406** for the same photo when the request sends `Accept: image/*`. Both are mapped to “no such image”, so the card has
   no picture instead of a relay fault.

`result_count` was **240 for every non-empty query tried** (“texture”, “brick”, “brick wall”, “wall”) and 0 for a nonsense
one, which reads as a cap. An **empty query asks the store nothing** and the shelf stays empty: an unfiltered grid would be
240 random photographs, and in the unfiltered pages read most of them had no thumbnail.

**Substep 1 (done 2026-12-08): the adapter, its tests and its package.** `providers/openverse/` holds `adapter.ts`,
`provider.json`, `relay.ts`, `package.ts`, a deterministic `icon.ts`, `dev.mjs`, `LICENCE.md`, `README.md`,
`adapter.test.ts`, `live.test.ts`, and two fixtures cut from the store's own answers (a real “brick wall” page and the
single record it points at). The packer accepted it with `problems=0 warnings=0`; the descriptor is a plain one-image
download (`/v1/assets/{id}/material.jpg`) with **no** `sizes`, **no** `download.maps` and **no** filters.

```
$ npm.cmd run typecheck                                              -> 0
$ npx.cmd vitest run --root . providers/openverse/adapter.test.ts    -> 14 passed
$ node .cache/build/package-openverse.mjs --host openverse-materials.fixture-plugins.com
  morematerials.openverse-0.2.0.penteract-plugin.zip 10,930 B · files=6 · read ok problems=0 warnings=0
```

**Substep 2 (done 2026-12-08): in the release chain.** `tooling/chain.mjs` packs **six** archives and
`tooling/archives.lock.json` records all six; `node tooling/chain.mjs` passed **4 of 4 steps in 51 s**, the install-test
included, and the five archives already locked kept their digests. The new one is
`morematerials.openverse-0.2.0.penteract-plugin.zip` **10,930 B** `e7a0032dec9a…`.

**Substep 3 (done 2026-12-08): the editor journey, in a real browser.** `tests/openverse-plugin.spec.ts` builds the package
from `provider.json`, spawns the store's relay shim on 8808, installs it through Discover in a clean profile, allows the
host, searches “brick wall”, opens “Red brick wall”, imports. Passed in 38.4 s:

```
OPENVERSE_PHOTO row=plugin-morematerials.openverse-materials-f1baf089-4ea2-46cb-9373-26e75e829fe2 rows=1
                albedo=323619 maps=0 file=242697B requests=1 blankCards=0
```

One request for the whole import — the photo itself, 242,697 B of JPEG on `live.staticflickr.com` — one palette row, no
maps offered, no console error. The card carried the store's own credit (creator `Picdrome Public Domain Pictures`, tag
`Openverse · CC0 1.0`) and the detail panel showed it too.

**Acceptance:** met, with one clause not run. “Search brick wall, import one CC0 photo texture” holds; **“paint it” does
not** — the journey imports, as PH12's and PH13's do, because painting is PH08's `Import & paint` path and already
covered there. “The row's credit names the creator and the licence the API returned” holds on the card and in the detail;
the palette row's own stored provenance names the host, title and digest, not the creator, so the creator is a card fact
rather than a record field. “A CC-BY result never appears under the CC0 filter” is tested twice: `license=cc0` is sent on
every search (measured: without it one page mixes `cc0, by, by-sa, by-nc-sa, by-nc-nd`), and `material()` refuses a record
whose licence is not CC0 by name.
**Still not claimed:** the relay is the local shim (PH07); the anonymous daily quota being spent is answered with the
store's own sentence by a unit test, not by spending it; two pages of results and one record were read, so nothing claims
every photograph is reachable; and a photo is not seamless, which the panel and the README say.
**Depends on.** Nothing. **Blocked by.** Nothing.

### PH17 — Pixabay (free key) *(built 2026-12-08; one clause open: a real key)*

**Measured (2026-12-05).** `pixabay.com/api/?q=concrete&per_page=3` answers **400 “Invalid or missing API key”** without one;
the API is documented and free, returning `largeImageURL`, `tags` and `user` per hit.

**Measured again 2026-12-08, and one fact changed the shape.** The refusal is **plain text**, `text/plain`, 71 bytes:
`[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).` — the same sentence for no key, a made-up key and
an empty query, so the store checks the key before it looks at the query. And the answer carries **no
`access-control-allow-origin` even with an `Origin` header**, so this store is **not CORS-open**: the relay is mandatory
here, unlike Openverse, where it was only needed for the bytes.

**Substep 1 (done 2026-12-08): the adapter, on PH15's model.** `providers/pixabay/` holds `adapter.ts`, `provider.json`
(with the `key` block — `PIXABAY_API_KEY`, a 51-character disclosure and the tag `operator's key`), `relay.ts`, `package.ts`,
a deterministic `icon.ts`, `dev.mjs` (port 8810, which prints “set” or “NOT SET” and never the value), `LICENCE.md`,
`README.md`, `fixtures/TRANSPORT.md`, one fixture, 14 offline tests and 3 opt-in live tests. The key is read once, by
`requireApiKey`, and the adapter is handed the value; it never sees the environment. One request per panel page
(`per_page=24`, documented range 3–200), no facets, no maps, and the 1280 px `largeImageURL` is what imports while the
640 px `webformatURL` is the card.

**Substep 2 (done 2026-12-08): the second acceptance clause, proved live without a key.** Built the relay bundle, ran
`providers/pixabay/dev.mjs` with no `PIXABAY_API_KEY`, and asked it for a search:

```
$ curl -H "Host: pixabay-materials.fixture-plugins.com" "http://127.0.0.1:8810/v1/search?q=concrete"
503 {"error":"Pixabay needs a free API key and this relay was started without one: set PIXABAY_API_KEY on the relay and
search again. Nothing was sent, so no quota was spent."}
```

A sentence naming the setting, a 503 rather than a raw 400, and nothing sent. The packed archive's own consent sentence
carries the disclosure, checked by unzipping it: `"purpose": "Import one Pixabay photo as a flat texture; it has no normal
or roughness map. Searches use the relay operator's free Pixabay key."` (130 characters, inside the editor's 140).

**Substep 3 (done 2026-12-08): the chain packs seven.** `node tooling/chain.mjs` passed **4 of 4 steps in 61 s** and
`morematerials.pixabay-0.2.0.penteract-plugin.zip` is **10,140 B** `4e15fc4b1717…`, the seventh entry in
`tooling/archives.lock.json`; the six older archives kept their digests. Depot suite **156 passed | 17 skipped** (24 files), typecheck 0.

**Acceptance:** half met. “A search without a key fails with a sentence naming the missing setting instead of a raw 400”
holds, measured above. **“One import end to end with the key in exactly one place” does not** — there is no Pixabay key in
this project, so the `hits` shape, `per_page=24` being accepted and the file sizes are **documented, not measured**. The one
fixture in the depot that is not a real answer is `fixtures/search-concrete.json`, and it says so in its own `_note`.
`live.test.ts` turns each assumption into a fact on the first run with `PIXABAY_LIVE=1` and a key, and that run is what
closes this task.
**Limits.** The licence forbids redistributing the images as stock, so the relay passes bytes through and must not become a
library. The operator's key is every user's ceiling, which the consent sentence and the card tag both say.
**Depends on.** PH15. **Blocked by.** A free Pixabay API key.

### PH18 — Pexels (free key) *(built 2026-12-12; one clause open: a key)*

**Status.** The adapter, relay, packer, icon, local shim, 10 adapter tests and 3 keyless-relay tests are in place, and the
archive packs (`8,120 B`, `ce28cb4c7891…`). A relay without `PEXELS_API_KEY` answers 503 with a sentence and sends nothing.
The live import is **not** measured: `pexels.com/api` says “New API key issuance is currently paused and cannot be
requested”, so `fixtures/search-concrete.json` is the documented shape and says so. This task closes the day a person with
an old key runs `PEXELS_LIVE=1 PEXELS_API_KEY=… npx vitest run --root . providers/pexels/live.test.ts` and imports once.

**Measured (2026-12-05).** `api.pexels.com/v1/search?query=concrete` answers **401** without a key; the documented API
returns `src.original` and `photographer` per photo.
**Steps.** As PH17 with Pexels License copy and its `orientation`/`size` parameters mapped to the panel's own filters.
**Acceptance.** One import end to end, the credit naming the photographer the API returned.

**The terms check, done 2026-12-08: Pexels passes, and for the opposite reason to Unsplash (PH19).** Nothing in its API
Guidelines or Terms requires hotlinking, and its help centre **asks for a cache**: “Implement your own cache of responses
from the Pexels API. URLs to our content returned from the API should not change over the short term, so serving them from
your own cache would allow you to use Pexels content without having to use up your quota. 24 hours is a good amount of time
to cache responses for.” The Terms of Service §6 (last updated 2026-10-20) even say attribution is optional: “You do not need
to credit Pexels or the contributor of Content when you use it, but it is certainly appreciated” — while the API guidelines
still ask for a prominent link and “Photo by John Doe on Pexels”. So the depot's shape (relay holds the key, bytes stored,
credit line on the card) is **allowed**, and the panel would credit the photographer the API returns.

**What stops it is not a term but a door.** `pexels.com/api` now says, twice, on the page a new user lands on: **“New API key
issuance is currently paused and cannot be requested.”** A key cannot be obtained by this project, or by the person reading
this plan, so the one import the acceptance asks for cannot be measured. **Parked, not refused and not done.** Anyone who
already holds a Pexels key can close it with PH17's live-test shape (`PEXELS_LIVE=1 PEXELS_API_KEY=…`); the alternative is a
written request to `api@pexels.com`, which is Pexels' own route for “a plug-in for a program (ie. WordPress, Figma, etc.)”.

**Limits.** Response shape still unverified without a key — the documented fields are quoted, not measured. The rate limit
is **200 requests an hour and 20,000 a month**, and the cache the help centre asks for is a 24-hour one; neither is built,
because a store with no key has no relay to protect.
**Depends on.** PH15. **Blocked by.** Pexels' paused key issuance (a vendor blocker, not this plan's).

### PH19 — Unsplash (free key) *(refused 2026-12-08: the API Terms require hotlinking for every use, and an import is a copy)*

**Measured (2026-12-05).** `api.unsplash.com/search/photos?query=concrete` answers **401 “OAuth error: The access token is
invalid”** without a key.

**The terms check, done 2026-12-08** (the plan's own condition: “if it does [conflict], either serve only the hotlink-safe
shape or refuse the store — do not cache and hope”). The key is **not** the problem. The API Guidelines allow exactly the
model this depot chose for keys — “Your application's `Access Key` and `Secret Key` must remain confidential. This may
require using a proxy if accessing the API client-side.” — and the Usage Guidelines go further: “If needed, build a proxy
that signs requests on behalf of your users, allowing them to all share a single API key.” Model (a) would be fine.

The conflict is the **image**. Two official sentences decide it:

- API Guidelines, Technical §1: “All API uses must use the hotlinked image URLs returned by the API under the `photo.urls`
  properties. This applies to all uses of the image and not just search results.”
- API Terms §6: “you must directly use or embed the related image URLs returned by the API in your Developer Apps (generally
  referred to as “hotlinking”) … Failure to do any of the foregoing in this Section 6 will constitute a material breach of
  these API Terms.”

This editor's import is a **copy, not a hotlink**: the relay fetches the bytes, the editor writes them into the project, and
the material is drawn from that file with no reference to `images.unsplash.com` left. A card image fetched through the relay
is the same act — a URL that is not the store's. So a compliant Unsplash row would have to embed the returned URL directly, on
a host the editor must approve, and then refuse to import — a shelf whose only button cannot work, which is the Blendkit
problem in a nicer dress (F41). **Refused.** The honest half — a browse-only row — is not built, because a card a person
cannot import is a tease.

**Acceptance:** a written verdict on caching — this block and **F43** in `docs/CAPABILITIES.md`, with both sentences quoted and
dated. No import is claimed, because the store is refused.
**Limits.** A refusal is a snapshot, and a *different shape* could admit it later: a panel that shows the hotlinked URL and
says “this store does not import” would satisfy the terms and break a different rule of this plan (one shelf, one action).
Nobody asked Unsplash for permission; this is a reading of its published terms, not a licence.
**Depends on.** PH15. **Blocked by.** Nothing — the terms check is what PH15 could not answer.

### PH20 — Refusals, second pass *(done 2026-12-08: four verdicts, re-probed, quoted)*

**Measured (2026-12-05).** **Blendkit**: keyless `api/v1/search` answers 200 (3,254 “brick” materials) but
`files[].fileType` is `blend` only — no image maps. **textures.com**: `/api` is a 404 HTML page and the library is a
subscription. **OpenGameArt**: `/api/v1/assets` is a 404 and its 40,595 textures are CC0/CC-BY/CC-BY-SA/GPL mixed.
**Sketchfab**: the Download API needs end-user OAuth and returns glTF.

**Re-probed 2026-12-08, and two verdicts came out sharper.**

| Store | What it answered today | Verdict |
| --- | --- | --- |
| Blendkit | `?q=brick&limit=2` → **301** to the trailing-slash path, then **200** JSON, `count: 10000`, **15 rows for `limit=2`** (the limit is ignored) and **255,714 B**; one asset's record holds exactly two files, `fileType: blend` and `thumbnail`, licence `royalty_free` | refused: cards possible, import impossible, licence not CC0 |
| textures.com | `/api` → **404** `text/html`, **44,294 B** of app shell | refused: no API, and the library is a subscription |
| OpenGameArt | `/api/v1/assets` → **404** `text/html`, **34,295 B** | refused: no JSON API; licences mixed |
| Sketchfab | `/v3/models/{id}/download` → **401** `application/json`, **58 B**: `{"detail":"Authentication credentials were not provided."}`; models publish `glb`/`gltf`/`source`/`usdz` archives | refused: end-user OAuth, and meshes rather than maps |

Blendkit is the interesting one: the first pass would have implied “an API, but blend files”, and today's probe shows the rows
are rich enough for a whole shelf — thumbnails at four sizes, tags, a licence — and the import is still a Blender scene. A
grid of cards that cannot be imported is worse than no store, so the verdict stands and is now precise.

**Steps (done).** Each verdict is in `docs/CAPABILITIES.md` **F41** with the response quoted and dated, and each is named in
the README's new refusal list. `providers/` contains no folder for any of them, so no adapter could start.
**Acceptance:** four verdicts with quoted evidence, dated today and re-measurable; no adapter starts against a refused store —
nothing to enforce, because none exists.
**Limits.** A refusal is a snapshot — re-check before refusing the same store again later. And these four probes asked search
and download endpoints only: a store's *site* may publish something an API does not, which is why Blendkit's rich rows were
checked at the asset level rather than assumed.
**Depends on.** Nothing. **Blocked by.** Nothing.

### PH21 — The eight-source shelf *(done 2026-12-08: the cap is in the broker, the rail names the skipped)*

**Measured.** ROADMAP §9 already fixes **at most 8 sources per shelf** for fan-out cost, and this survey names nine
admissible stores beside the three live ones.
**Goal.** Decide which stores are on by default and what the rail says at nine, **before** the eighth adapter lands.

**Done 2026-12-08, in three parts.**

1. **The cap is where the fan-out is.** `src/plugins/federation.ts` gains `FEDERATION_LIMITS.maxSources = 8` and a pure
   `planFederatedSources(runs, max)` that splits the shelf into the first eight rows (asked, in shelf order) and the rest
   (skipped). `runFederatedSearch` asks only the planned rows, emits each skipped row **before the first socket opens**, and
   returns them after the answers — so a skipped store costs zero requests instead of a ninth. The old test that ran eight
   sources through the real fetcher still sees eight requests at peak 8 in flight.
2. **The rail says which stores were not asked, and why.** A skipped row is a real rail row with status `skipped`, the label
   **not asked**, and one sentence naming every skipped store: *“One search asks at most 8 stores, so these 2 installed
   stores were not asked: “3DTextures.me” and “cgbookcase”. Open one on its own row to search it.”* The row offers
   **Ask only <store>**, which scopes the grid to that store and searches it, so the store is never unreachable — only
   un-fused.
3. **The default set is four, and it is chosen by a number.** Each store's `provider.json` was read for its facets:
   ambientCG **3 params / 29 values**, Poly Haven **2 / 14**, 3DTextures.me **1 / 12**, TextureCan **1 / 11**, cgbookcase
   **1 / 11**, Openverse **0**, Pixabay **0** (and a key). The default four are the four with the most facet values —
   ambientCG, Poly Haven, 3DTextures.me and TextureCan — because facets are what make **All sources** a grid a person can
   narrow rather than a list to scroll. cgbookcase ties TextureCan at 11, so it is the named runner-up. Openverse and Pixabay
   are off by default: neither declares a facet, and Pixabay needs a key. The default is a recommendation, not a lock — a
   fifth store is still inside the cap of eight.

```
$ npx.cmd vitest run tests/federation.test.ts        -> 14 passed (96 ms)
$ npm.cmd run typecheck                              -> 0
```

**Acceptance:** with nine installed stores one query asks the first eight, in shelf order, and the rail names the ninth and
says why — proved by the new `PH21: the eight-source shelf` cases: eight requests and eight askers for nine rows, the ninth
outcome `skipped` with `“Store 8”` in its sentence and `“Store 7”` not, and a three-over case that lists all three in one
sentence. **What is not proved:** the rail's new row was not looked at in a browser — no nine-store install exists on this
machine — so its wording and layout are checked by typecheck and by reading the code, not by eye.
**Limits.** The cap is a count, not a measurement of time: nobody has timed a nine-store shelf, because a nine-store shelf
cannot be asked. A store hidden in the shelf list is not installed-but-skipped; it is out of `sources()` altogether.
**Depends on.** PH16. **Blocked by.** Nothing.

## 4. What this plan deliberately does not do

- **No 2K sets** until a normal map can be stored (4.33 MB of JPEG against a 3,000,000 B envelope).
- **No packed maps** (`arm`, `rough_ao`) until their channel order is measured from a pixel; the separate `Rough` and
  `AO` maps exist for exactly this reason.
- **No Poly Haven models, no HDR skies, no terrain** — §10 of the main roadmap, and the sky half is a refusal.
- **No second panel, no per-store settings screen.** One panel, one chooser, one shelf.
- **No document is a tick.** PH01–PH09 close only with the evidence named under each.
