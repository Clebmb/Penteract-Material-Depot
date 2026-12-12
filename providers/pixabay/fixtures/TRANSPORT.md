# Pixabay — transport, read 2026-12-08

## What a keyless probe could measure

| Request | Answer |
| --- | --- |
| `GET https://pixabay.com/api/?q=concrete&per_page=3` | **400** `text/plain`, **71 B**: `[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).` |
| the same with `key=12345678-abcdef` | **400**, the same 71 B, the same sentence |
| the same with `q=` (empty) | **400**, the same sentence: the key is checked before the query |
| any of the above with `Origin: http://127.0.0.1:5173` | **no** `access-control-allow-origin` — this store is **not** CORS-open |

So two facts are measured and cost nothing to trust: **the key is mandatory**, and **a browser cannot call this API**, which
makes the relay mandatory too — unlike Openverse, where the relay was only needed for the bytes.

## What is documented, not measured

The answer shape below is the store's own documentation (`https://pixabay.com/api/docs/`), because a probe without a key
cannot see a `hits` array at all:

- `total`, `totalHits`, `hits[]`;
- per hit: `id`, `pageURL`, `type`, `tags` (one comma-separated string, **no title field**), `previewURL`,
  `webformatURL` (640 px wide), `largeFormatURL`, `largeImageURL` (1280 px wide), `imageWidth`, `imageHeight`, `imageSize`,
  `views`, `downloads`, `likes`, `user`, `user_id`;
- `per_page` from **3 to 200**, `page` from 1, `totalHits` capped at **500** per query;
- `category` is one of twenty of the store's own words (`backgrounds`, `buildings`, `industry`, `nature`, …).

`fixtures/search-concrete.json` follows that document and says in its own `_note` that it is not a measured answer. The
first real key must replace it; `live.test.ts` is the tripwire that checks the assumptions this adapter makes:

1. `per_page=24` is accepted (the adapter reads one panel page in one request);
2. every row carries `webformatURL`, `largeImageURL`, `imageWidth`, `imageHeight` and `user`;
3. `totalHits` is present and greater than 0 for `q=concrete`;
4. a file downloads as image bytes inside the editor's window.

## The quota

The store documents 100 requests a minute for a free key. This adapter asks for **2 a second** (`REQUESTS_PER_SECOND`), so a
relay that retries cannot spend a person's minute on one shelf.

## What this store may not be used for

The Pixabay Content License allows use and modification, but forbids redistributing the images as stock or as a competing
library. The relay passes a photo through to the person who asked for it and caches nothing beyond the isolate's own memory;
this plugin does not publish a library of Pixabay photographs.
