# Pixabay Photos — the seventh store, and the first that needs a key

Pixabay is a free photograph library with a documented API, and the first store in this depot whose **key** is the reason
the plugin exists in the shape it does.

| | |
| --- | --- |
| Plugin id | `morematerials.pixabay` |
| Store | `https://pixabay.com` |
| API | `https://pixabay.com/api/` |
| Licence | Pixabay Content License — **not** CC0; use and modification allowed, redistribution as stock forbidden |
| Key | **yes** — `PIXABAY_API_KEY` in the relay (PH15 model a), never in the archive |
| Relay | `pixabay-materials.<your-domain>` |
| Kinds | `material` only: one flat photo, no normal or roughness map |
| Facets | none — the store's `category` words do not map honestly onto the editor's twelve neutral nouns |
| Local shim | `node providers/pixabay/dev.mjs`, port **8810** |

## Run it

```bash
cd .plugins/AmbientCG
npx esbuild providers/pixabay/relay.ts --bundle --platform=neutral --format=esm \
  --outfile=.cache/relay/pixabay-worker.mjs
PIXABAY_API_KEY=… RELAY_PORT=8810 MATERIAL_HOST=pixabay-materials.fixture-plugins.com \
  node providers/pixabay/dev.mjs
```

The shim prints `Pixabay API key: set` or `NOT SET`, and never the value. Without a key, every request answers **503** with
the sentence from `framework/src/keys.ts`:

```
Pixabay needs a free API key and this relay was started without one: set PIXABAY_API_KEY on the relay and search again.
Nothing was sent, so no quota was spent.
```

## Test it

```bash
npm.cmd test                                                    # 14 offline cases, from the documented shape
PIXABAY_LIVE=1 PIXABAY_API_KEY=… npx vitest run --root . providers/pixabay/live.test.ts   # the correction
```

The offline cases run against `fixtures/search-concrete.json`, which is the **documented** answer and says so in its own
`_note`: a probe without a key cannot see a `hits` array, so this is the one fixture in the depot that is not measured. The
live file turns each assumption into a fact, or fails on the first real key.

## What a person sees

- A search box; no category filter, because a wrong mapping is worse than no mapping.
- Cards whose subtitle is `by <photographer> · Pixabay Content License · 1280×853`, plus the tags
  `Pixabay · Content License` and `operator's key` — the second one says whose quota the search spends.
- An import of the **1280 px** `largeImageURL`, refused by name if the photo is outside the editor's 64–4096 px window or
  over the library's 2,999,982-byte ceiling.
- A card image from the **640 px** `webformatURL`, so a page of 24 costs 24 small files rather than 24 photographs.
