# Poly Haven — the transport, measured

Read on **2026-12-01** from this machine with `curl -D - -H "Origin: http://127.0.0.1:5173"`. Nothing here is quoted from
documentation that was not also checked with a request.

## API

| Request | Answer |
| --- | --- |
| `GET https://api.polyhaven.com/types` | **200**, 29 B, `["hdris","textures","models"]`, `access-control-allow-origin: *` |
| `GET https://api.polyhaven.com/assets?t=materials` | **400**, 75 B — the type is `textures`, not `materials` |
| `GET https://api.polyhaven.com/assets?t=textures` | **200**, **860,103 B**, 874 records (re-measured 2026-12-02; the first capture read 859,181 B / 873) |
| `GET https://api.polyhaven.com/assets?t=hdris` | **200**, **1,079,732 B**, 1,000 records |
| `GET https://api.polyhaven.com/info/bricks_11?t=hdris` | **404**, `No asset with id bricks_11` |
| `GET https://api.polyhaven.com/files/church_bricks_02` | **200**, 29,555 B |
| `GET https://api.polyhaven.com/files/aarfontein_dawn` | **200**, 2,204 B |

Every answer carries `access-control-allow-origin: *`, so the API is CORS-open and needs no key. The relay still proxies
it: the editor's fetcher only talks to declared plugin hosts, and the catalogue is cached there rather than in every tab.

**There is no search endpoint.** `/assets?t=…` returns the whole catalogue as an object keyed by asset id, with `name`,
`tags`, `categories`, `category`, `date_published`, `download_count` and `thumbnail_url` on every row. The adapter
therefore builds its search as an index over that catalogue (10-minute cache) and answers `category` and `sort` itself.

## A texture's bytes

`GET /files/church_bricks_02` lists, per map and resolution, a CDN URL, a byte size and an md5:

| Map | 1K JPEG |
| --- | --- |
| `diff_png` (the colour map) | **787,261 B** |
| `nor_dx` | 934,912 B |
| `rough_ao` | 747,520 B |
| `arm` | 261,120 B |

`diff_png["1k"].jpg` is the import: 1024×1024, 769 KB, under the editor's 4,000,000-byte material budget.

## An HDRI's bytes, and why this store has no skies

`GET /files/aarfontein_dawn`:

| File | Size |
| --- | --- |
| `tonemapped` (one JPEG, full resolution) | **21,171,164 B** |
| `hdri["1k"].hdr` | 1,426,537 B |
| `hdri["1k"].exr` | 6,065,029 B |

`hdri` is `.hdr`/`.exr` only, and the plugin refuses HDR bytes by design. The tone-mapped JPEG is the one LDR option and it
is always the full-resolution panorama. Measured across the catalogue:

| HDRI | `max_resolution` | `tonemapped` size |
| --- | --- | --- |
| `aarfontein_dawn` | 24,576×12,288 | 21.1 MB |
| `studio_small_09` | 16,384×8,192 | 20.91 MB |
| `brown_photostudio_02` | 16,384×8,192 | 37.60 MB |
| `spruit_sunrise` | 16,384×8,192 | 6.65 MB |
| `lot_01` | 8,192×4,096 | 4.98 MB |
| `lot_02` | 8,192×4,096 | 6.41 MB |

`max_resolution` across the 1,000 HDRIs: 476 at 16,384, 190 at 24,576, 95 at 20,480, and **two** at 8,192 (`lot_01`,
`lot_02`). The editor reads a sky at most **8,192 px wide** and embeds it as a data URL of at most **4,000,000 characters**
(`src/editor/environment.ts` `MAX_SKY_IMAGE_CHARS`), which is about 3 MB of binary. The two HDRIs inside the width cap are
4.98 MB and 6.41 MB of JPEG.

So **no Poly Haven sky can be imported** without a downscaling proxy, and this provider declares `kinds: ["material"]`. The
adapter's `sky()` exists only to say that in a sentence; `providers/polyhaven/adapter.test.ts` asserts it.

## What is cached where

| In the relay | For | Why |
| --- | --- | --- |
| the catalogue (`/assets?t=textures`, 859 KB) | 10 minutes | it is the search index; asking per keystroke would be rude |
| `GET /files/<id>` | per isolate | one request per import, and a preview never needs it |
| a downloaded colour map | not cached | an import is one shot; the editor keeps the bytes |
