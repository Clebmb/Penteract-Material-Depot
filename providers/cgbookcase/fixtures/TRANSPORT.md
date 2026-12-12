# cgbookcase — the transport, measured

Read on **2026-12-05** from this machine with `curl -D -`, plus one route chunk and two archives opened by hand. Nothing
here is quoted from documentation: every line is a response that came back. This closes PH12's audit step.

## The catalogue

| Request | Answer |
| --- | --- |
| `GET https://cgbookcase.com/api/textures` | **301** → `https://www.cgbookcase.com/api/textures` |
| `GET https://www.cgbookcase.com/api/textures` | **200**, `application/octet-stream`, **231,380 B**, **582 records** |
| `GET /wp-json` on the same host | **404** — it is not a WordPress site |

A record carries `id`, `title`, `tags`, `queries`, `releasedate`, `resolution`, `files`, `doublesided`, `colors`,
`oneType`, `categories`:

```
582 records, 21 categories (Tiles 94, Leaves 68, Road 67, Walls 49, Metal 43, Rock 39, Natural Stone 35,
Fabric 34, Wood 33, Floor 27, Ground 26, Parquet 24, Bark 23, Paving 17, …)
files: Base_Color 550, Height 552, Roughness 552, Normal 551, AO 383, Metallic 63, Opacity 66,
       Var_A/B/C 6 each, Variation 8, Translucency 1, BW 5
resolution values present: 1, 2, 3, 4, 6, 8
```

**`resolution` does not predict which archives exist.** Birch Bark 01 says `6` and serves 1K/2K/4K/6K; Manhole Cover 16
says `8` and serves 1K/2K/4K/6K/8K. The detail page's own `<select>` is the truth, and the archive name must be taken from
the page, not built from this field.

## The detail page

`GET https://www.cgbookcase.com/textures/{slug}` → **200**, ~283 KB of HTML, containing a size `<select>` and one download
anchor for the **largest** size:

```
<option value="1">1K</option> <option value="2">2K</option> <option value="3">3K</option> <option value="4">4K (max.)</option>
<a class="btn-red center" href="/textures/thanks?t=BlackTiles07_MR_4K.zip&amp;r=4&amp;u=BlackTiles07">Download …</a>
```

Changing the select rewrites the anchor's `t=`. The name's shape is **`{Stem}_{N}K.zip`** or **`{Stem}_MR_{N}K.zip`**:

| Texture | Page's anchor | Plain `_1K` | `_MR_1K` |
| --- | --- | --- | --- |
| Birch Bark 01 | `BirchBark01_4K.zip` | **206** | 404 |
| Manhole Cover 16 | `ManholeCover16_4K.zip` | **206** | 404 |
| Black Tiles 07 | `BlackTiles07_MR_4K.zip` | 404 | **206** |
| Jeans 03 | `Jeans03_MR_2K.zip` | 404 | **206** |

So `_MR_` is per texture, sits in the archive's name only, and must be carried through verbatim. **Entry names never
contain it.**

## The download page is a 3.3-second timer

`GET /textures/thanks?t=…&r=…&u=…` → **200 text/html, 5,321 B**, no file URL in the static HTML. The route chunk
(`/_app/immutable/nodes/12.B_lR1wRB.js`, 2,416 B) waits `setTimeout(…, 3300)` and then clicks an `<a download>` whose href is
built as:

```js
n(0, t = "https://cgbookcase-volume.b-cdn.net/t/" + o.get("t")); M(t)
```

There is no token, no signature and no fetch — the URL is exactly `https://cgbookcase-volume.b-cdn.net/t/{t}`.

## The archive host, and the gate that matters

`Server: BunnyCDN-IL1-1234`. The host is **referer-gated**, and the referer must be the exact `www.` origin:

| Request | Answer |
| --- | --- |
| no headers | **403** `text/html`, 2,334 B |
| `Origin: https://www.cgbookcase.com` (no referer) | **403** |
| `Referer: https://cgbookcase.com/` | **403** |
| **`Referer: https://www.cgbookcase.com/`** + `Range: bytes=0-0` | **206**, `Content-Type: application/zip` |
| **`Referer: https://www.cgbookcase.com/`**, no range | **200**, `Content-Type: application/zip`, `Content-Length` |
| `HEAD` without the referer | **403** |
| `http://` instead of `https://` | **403** |
| `https://cgbookcase.b-cdn.net/t/…` (the preview host) | **404** |
| `https://www.cgbookcase.com/t/…` | **404** |

The 206 carries **no `access-control-allow-origin`**, so a browser could not read it even if it could send a referer.

## The archives themselves

Sizes read from `Content-Range` (`bytes 0-0/{total}`), ranged so nothing large was downloaded twice:

| Archive | Bytes | Fits the 8,388,608-byte cap |
| --- | --- | --- |
| `BlackTiles07_MR_1K.zip` | **1,341,831** | yes |
| `BirchBark01_1K.zip` | **2,866,756** | yes |
| `BlackTiles07_MR_2K.zip` | **4,367,791** | yes |
| `ManholeCover16_1K.zip` | **6,430,984** | yes |
| `Jeans03_MR_1K.zip` | **8,763,846** | **no** |
| `BirchBark01_2K.zip` | **10,878,462** | **no** |
| `BirchBark01_4K.zip` | **38,561,895** | **no** |
| `BirchBark01_8K.zip` | **404** | — |

Two were downloaded whole and opened:

```
BirchBark01_1K.zip   2,866,756 B   5 entries, all method 8 (deflated)
  8   525,665  BirchBark01_1K_AO.png            512x1024  bitDepth 8  colorType 0 (grey)
  8 1,574,775  BirchBark01_1K_BaseColor.png     512x1024  bitDepth 8  colorType 2 (RGB)
  8   525,665  BirchBark01_1K_Height.png        512x1024  bitDepth 8  colorType 0
  8 1,574,775  BirchBark01_1K_Normal.png        512x1024  bitDepth 8  colorType 2
  8   525,665  BirchBark01_1K_Roughness.png     512x1024  bitDepth 8  colorType 0

BlackTiles07_MR_1K.zip  1,341,831 B  5 entries, all method 8 (deflated)
  8   138,003  BlackTiles07_1K_AO.png           1024x1024  bitDepth 8  colorType 6 (RGBA)
  8    70,409  BlackTiles07_1K_Height.png       1024x1024  bitDepth 8  colorType 6
  8   303,009  BlackTiles07_1K_BaseColor.png    1024x1024  bitDepth 8  colorType 6
  8   169,522  BlackTiles07_1K_Normal.png       1024x1024  bitDepth 8  colorType 6
  8   681,905  BlackTiles07_1K_Roughness.png    1024x1024  bitDepth 8  colorType 6
```

**Not every set is square.** Birch Bark 01's 1K set is 512×1024; Black Tiles 07's is 1024×1024. Both are inside the
editor's 64–4096 px window, so neither is refused — but an adapter must not assume 1024×1024. All entries are **deflated**,
which is exactly what PH10's `readZipArchive` reads (TextureCan's real archive forced that path already).

## What this means for the adapter

- **The editor cannot fetch this store directly.** Its fetcher sends no headers (`src/plugins/fetcher.ts:392`), and the
  host demands a referer. The store is **relay-only**, which is where every store already goes.
- **A referer is not a credential.** The adapter runs in the relay and builds its own request; TextureCan's adapter already
  sends a `user-agent` (`providers/texturecan/adapter.ts:229`). No framework change is needed for PH12.
- **Sizes:** declare `["1K","2K"]`; refuse an archive over 8,388,608 B by name (`framework/src/relay.ts:97`, `:322`).
- **The 1K colour map fits the editor's envelope:** 1,574,775 B → ≈2,099,700 base64 characters, under the 4,000,000 the
  material store accepts.
- **Rate:** no published limit was found and none was inferred. The adapter keeps to ≤1 request/s, as TextureCan does.

## Limits

Two archives of 582 were opened. 3K, 6K and 8K were probed for existence only (`BirchBark01_8K` is a 404 while Manhole
Cover 16 offers 8K). `_MR_`'s meaning is not established — it changes the archive's name and not its entries, so it is
carried through rather than explained. One texture (`BirchBark01`, id 585) and one tileset (`BlackTiles07`) stood for the
`files` list, which is why the adapter must read each texture's own `files` list instead of assuming a full set.
