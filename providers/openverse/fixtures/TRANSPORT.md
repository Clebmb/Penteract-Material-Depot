# Openverse — the transport, measured

Read on **2026-12-08** from this machine with `curl -D -`. Nothing here is quoted from documentation: every line is a
response that came back.

## The search

| Request | Answer |
| --- | --- |
| `GET /v1/images/?q=brick+wall&license=cc0&page_size=3` | **200** `application/json`, **4,085 B** |
| `GET /v1/images/?q=seamless+texture&license=cc0&page_size=5` | **200**, **6,480 B**, `result_count: 240`, `page_count: 48` |
| `GET /v1/images/?q=brick+wall` (no licence) | **200**; licences in one page: `cc0, by-nc-nd, by, by-nc-sa, by-sa` |
| `GET /v1/images/?q=zzzqqqxy&license=cc0` | **200**, `result_count: 0` |
| `GET /v1/images/?q=texture&license=cc0&page_size=20` | **200**, `result_count: 240` |
| `GET /v1/images/?q=brick&license=cc0&page_size=20` | **200**, `result_count: 240` |

**`result_count` is 240 for every non-empty query tried** (four unrelated queries) and 0 for a nonsense one. That reads as
a cap on the anonymous answer rather than four coincidences, so the shelf reports 240 and claims nothing larger.

Response headers include `access-control-allow-origin: *`, and the quota:

```
x-ratelimit-limit-anon_burst: 100/min         x-ratelimit-available-anon_burst: 99
x-ratelimit-limit-anon_sustained: 1000/day    x-ratelimit-available-anon_sustained: 999
```

## The anonymous page-size limit

| Request | Answer |
| --- | --- |
| `…&page_size=20&page=1` | **200**, 20 results |
| `…&page_size=20&page=12` | **200**, 20 results |
| `…&page_size=24&page=1` | **401** `{"detail":"page_size may not exceed 20 for anonymous requests"}` |
| `…&page_size=24&page=2` | **401**, the same sentence |

The editor's page is 24, so the adapter asks for 20 and stitches two pages, cutting to 24: panel page 1 is rows 0–39 taken
0–23, panel page 2 is rows 20–59 taken 24–47. Without that, every page turn of the shelf would skip four photos.

## One record, and the file

| Request | Answer |
| --- | --- |
| `GET /v1/images/{id}` | **301** `Location: /v1/images/{id}/` |
| `GET /v1/images/{id}/` | **200**, **1,358 B**, 52 fields |
| `GET /v1/images/{id}/thumb/` | **200** `image/jpeg`, **52,253 B** (the store's own proxy) |
| `GET /v1/images/{other}/thumb/` | **424**, 49–289 B of `{"detail": …}` — a photo the proxy cannot read back |
| the same, with `Accept: image/*` | **406** — the proxy cannot satisfy an image, so it says so |
| `GET https://live.staticflickr.com/6173/6186285060_048f4af0af_b.jpg` | **200** `image/jpeg`, **242,697 B**, 1024×683 |

A record carries `id`, `title`, `url`, `thumbnail`, `creator`, `creator_url`, `license`, `license_version`,
`license_url`, `provider`, `source`, `category`, `filesize`, `filetype`, `tags`, `attribution`, `width`, `height`,
`foreign_landing_url` and `detail_url`.

Two things matter for an importer:

- **`url` is on the contributing site**, not on `api.openverse.org` — `upload.wikimedia.org` and
  `live.staticflickr.com` in the pages read. The editor binds one service host, so the bytes must come through the relay.
  **`thumbnail` is the exception**: it is `https://api.openverse.org/v1/images/{id}/thumb/`, the store's own proxy.
- **`filesize` is often null** — every flickr row in the two pages read carried none — so a byte cap can only be applied to
  the bytes as they arrive, never to the record.

## The credit

Every row carries the sentence, written by the store:

```
"Red brick wall" by Picdrome Public Domain Pictures is marked with CC0 1.0. To view the terms, visit
https://creativecommons.org/publicdomain/zero/1.0/.
```

So the card's subtitle is the creator the API returned, and the licence is the API's own: nothing is invented.

## What that decided

PH16 was written expecting **no relay**, because the API is CORS-open. The search and the card image could indeed be
called directly. The import could not: the full file is on the contributing site, and the editor's descriptor names one
host. So the store ships with a relay like the other five, and the difference is recorded rather than glossed over.

## Limits stated, not hidden

- **Two pages of results and the folder's own rows were read**, plus one record and two files. Nothing here claims every
  photograph's `url` is reachable.
- **The mature filter was not measured**, so none is sent; the store's default applies.
- **A photo is neither seamless nor a PBR set**, which the panel says in one sentence.
