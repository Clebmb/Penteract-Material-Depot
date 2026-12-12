# Pexels Photos — the eighth store, built, waiting on a key

Pexels is a free photo library. This provider imports **one photo as one flat material**: a Pexels photo has no normal,
roughness or AO map, so the panel offers no channel boxes.

**What is built here.** `adapter.ts` (search, one photo by id, the 1880 px `src.large2x` file, the 350 px `src.medium` card
image), `relay.ts` (the key stays in the relay: `PEXELS_API_KEY`), `package.ts` (the archive), `dev.mjs` (a local shim),
`adapter.test.ts` and `relay.test.ts`, and `live.test.ts` (off by default).

**What is not measured, and why.** `pexels.com/api` says, twice, “New API key issuance is currently paused and cannot be
requested.” No key exists in this project, so no import has been seen. `fixtures/search-concrete.json` is the store's
**documented** shape and says so in its own `_note`; `live.test.ts` is the tripwire that corrects it on the first run with a
real key.

**The terms pass.** No hotlinking rule; the help centre *asks for* a response cache (“24 hours is a good amount of time to
cache responses for”); credit is optional in the terms and requested by the guidelines, so every card reads
“Photo by *name* · Pexels License”. The full reading is in `docs/CAPABILITIES.md` F44.

**The key model.** PH15, model (a): the relay operator's key is every user's ceiling. Without it the relay answers **503**
with a sentence naming `PEXELS_API_KEY` and sends nothing, so no quota is spent. That answer is what the panel shows.

**Sizes.** `large2x` is about 1880 px wide, inside the editor's 64–4096 px window; a file over the 2,999,982-byte image
envelope is refused with its own byte count. The photograph's **original** width is displayed on the card but never used to
refuse a file, because the served variant is smaller than the original.
