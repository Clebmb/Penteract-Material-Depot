# Openverse — licence and access, read 2026-12-08

## The licence, per image

Openverse is a **search front end**: it does not own the photographs, it indexes them from other sites and reports the
licence of each one. So the licence is per image, not per site, and this plugin asks for **CC0 only**:

```
GET https://api.openverse.org/v1/images/?q=brick+wall              → 200, licences in the page: cc0, by, by-sa, by-nc-sa, by-nc-nd
GET https://api.openverse.org/v1/images/?q=brick+wall&license=cc0 → 200, every row: cc0
```

Each row carries the sentence a credit needs, written by the store:

> “Red brick wall” by Picdrome Public Domain Pictures is marked with CC0 1.0. To view the terms, visit
> https://creativecommons.org/publicdomain/zero/1.0/.

**Verdict:** CC0 1.0 for everything this plugin will serve. `provider.json` cites
`https://creativecommons.org/publicdomain/zero/1.0/` as the licence URL, the adapter sends `license=cc0` on every search,
and `material()` refuses a record that came back under any other licence — so an id typed into a URL cannot smuggle a
CC-BY photograph into a CC0 shelf. The card shows the creator the API returned.

## Access, measured

| What | Answer |
| --- | --- |
| `GET /v1/images/?q=brick+wall&license=cc0` | **200** JSON, `access-control-allow-origin: *`, 4,085 B for 3 rows |
| `GET /v1/images/?q=seamless+texture&license=cc0&page_size=5` | **200**, 6,480 B, `result_count: 240` |
| `GET /v1/images/?q=…&page_size=24` | **401** `{"detail":"page_size may not exceed 20 for anonymous requests"}` |
| `GET /v1/images/{id}` | **301** → `/v1/images/{id}/`, which is **200**, 1,358 B |
| `GET /v1/images/{id}/thumb/` | **200** `image/jpeg`, 52,253 B — **424** for a photo the proxy cannot read back, and **406** for the same photo when the request says `Accept: image/*` |
| `GET https://live.staticflickr.com/…_b.jpg` | **200** `image/jpeg`, 242,697 B, 1024×683 |

Quota, from the response headers: `x-ratelimit-limit-anon_burst: 100/min`, `x-ratelimit-limit-anon_sustained: 1000/day`.

## What this plugin does not do

- **No mixed shelf.** A grid under one CC0 badge must not carry a CC-BY photograph, so the parameter is always sent and
  the per-record refusal is the second lock.
- **No re-hosting.** The relay passes the photo through and the editor stores what it imports; nothing is republished.
- **No credentials.** There is no key, no token and no cookie in any request. The store is CORS-open, and the relay exists
  for the other reason: the full file lives on the contributing site, which the editor cannot name as a service host.
