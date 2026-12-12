# Pixabay — licence, key and access, read 2026-12-08

## The licence

Pixabay's own summary page (`https://pixabay.com/service/license-summary/`) is the source, and `provider.json` cites it. Two
clauses decide how this plugin may behave:

- **Use and modification are allowed**, including commercially, and **attribution is not required** (it is appreciated).
- **Redistribution as stock is not allowed**: the images may not be sold, shared or redistributed as stock, wallpapers or a
  competing free library, even after modification.

**Verdict:** the plugin may import a photograph for a person's own scene, and may not become a library of Pixabay
photographs. So the relay passes a file through, caches it only in the isolate's memory for the life of that isolate, and
nothing is written to a shared store. `provider.json` names the licence `Pixabay-Content-License` with a 24-character tag,
`Pixabay · Content License`, drawn on every card. This is **not** CC0: the licence text is not a public-domain dedication and
this plugin does not claim one.

## The key

Pixabay is free but keyed, and PH15 chose **model (a): the relay holds the key**.

```
PIXABAY_API_KEY=…            # the relay's environment, never the plugin's
```

- `framework/src/keys.ts` reads it in **one** place, at relay construction, and refuses with a sentence naming the setting
  before any request: no request, no quota spent.
- The store has no header form, so the key travels as a query parameter. That means the relay's own logs must not record
  request URLs — Cloudflare's do not by default, and nothing here prints a URL with a key in it.
- The operator's free quota is **every user's ceiling** (100 requests a minute). The store's consent sentence says so, and
  every card carries `operator's key` beside the licence. That disclosure is the price of model (a).
- A per-user key would need a declared secret setting in the editor. That does not exist; the ask is F40 in
  `../../docs/CAPABILITIES.md`.

## Access, measured without a key

| Request | Answer |
| --- | --- |
| `GET /api/?q=concrete&per_page=3` | **400** `text/plain`, **71 B**: `[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).` |
| the same with a made-up key | **400**, the same sentence |
| the same with `Origin: http://127.0.0.1:5173` | **no** `access-control-allow-origin` |

**Not measured** (no key): the `hits` array, `totalHits`, `per_page=24` being accepted, and the file sizes. The documented
shape is in `fixtures/TRANSPORT.md`; `fixtures/search-concrete.json` says in its own `_note` that it follows the document
rather than a real answer, and `live.test.ts` is the tripwire that will correct it.

## What this plugin does not do

- **No CC0 badge.** The licence is Pixabay's, and the card says so.
- **No stock library.** Bytes pass through; nothing is republished or served to anybody who did not ask for it.
- **No key in the plugin.** The archive carries an environment variable name and a sentence about it, never a value.
