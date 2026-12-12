# 3DTextures.me — licence and access, read 2026-12-08

## The licence, quoted

The store states it on `https://3dtextures.me/about/` (the page its navigation calls “F.A.Q./Textures License”):

> “Textures license — All textures on this site are licensed as CC0.”

and then quotes the CC0 FAQ: “Anyone can then use the work in any way and for any purpose, including commercial purposes
… Think of CC0 as the no rights reserved option.”

**Verdict:** CC0 1.0, credited to 3DTextures.me, with `https://3dtextures.me/about/` as the licence URL because that is
where the sentence lives. A store that later moves that sentence is worth re-reading before the next release.

## Access, measured

| What | Answer |
| --- | --- |
| `GET https://3dtextures.me/wp-json/wp/v2/posts` | **200** JSON, `X-WP-Total: 1508`, keyless, no account |
| `GET …/posts?search=wood&per_page=24` | **200**, 497,349 B for 24 posts, `X-WP-Total: 171` |
| `GET …/posts?categories=38180` (wood's term id) | **200**, `X-WP-Total: 184` |
| `GET …/categories?per_page=100` | **200**, 3,010 B, 51 terms with `id`, `slug`, `name`, `count` |
| `GET https://drive.google.com/embeddedfolderview?id={folder}` | **200** HTML, 5,458–7,992 B, every entry named |
| `GET https://drive.google.com/uc?export=download&id={file}` | **303** → `drive.usercontent.google.com`, then **200** `image/png` or `image/jpeg` |

The REST API sends `Access-Control-Allow-Origin` echoing the caller's origin, but **Drive sends none at all** — so this
store is relay-only, like every other store here. No rate limit is published; the adapter keeps to ≤2 requests a second as
its own promise. No robots rule or API term was found on the pages read.

## What this plugin does not do

- **No re-hosting.** The relay passes each file through and the editor stores what it imports; nothing is republished.
- **No scraping past the terms.** The catalogue is the site's own public JSON API, the folder listing is the page a browser
  shows in an embedded view, and one file is fetched per map on an import.
- **No credentials.** There is no key and no cookie in any request; the editor's own fetcher sends no headers at all
  (`src/plugins/fetcher.ts:392`), which is why the relay is the only caller.
