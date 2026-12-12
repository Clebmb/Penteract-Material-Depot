# cgbookcase Materials

**Get More Materials → cgbookcase** in Penteract's material browser. Search 582 CC0 scanned and hand-made PBR sets and
import one as a whole set — colour, normal, roughness and AO — from a single archive request.

Credit: *Textures from cgbookcase (cgbookcase.com), CC0 1.0.* Licence: [LICENCE.md](LICENCE.md).

## What it reads

| Request | When |
| --- | --- |
| `GET https://www.cgbookcase.com/api/textures` | the catalogue (231,380 B, 582 records), cached ten minutes |
| `GET https://www.cgbookcase.com/textures/{slug}` | once per texture opened, for its sizes and its archive's name |
| `GET https://cgbookcase-volume.b-cdn.net/t/{archive}` | once per set imported, with `Referer: https://www.cgbookcase.com/` |
| `GET https://cgbookcase.b-cdn.net/textures/thumbnails/…_BaseColor.png?width=256&quality=40` | one card image per card drawn |

At most 2 requests a second. The relay sees the query and the asset id and keeps no per-query log; nothing is fetched by
installing, and nothing is fetched until the host is approved.

## What a set is

One archive per size. `BirchBark01_1K.zip` (2,866,756 B) holds five deflated PNGs — `_BaseColor`, `_Normal`, `_Roughness`,
`_AO`, `_Height` — and the import takes the colour map plus the three the editor has channels for. A set that does not
carry a map declares it by leaving that box out; nothing is invented.

## Limits, stated rather than hidden

- **1K is the size that fits.** 1K archives measured 1.34 MB – 8.76 MB, and one (Jeans 03) is over the 8,388,608-byte cap,
  so it is refused with its own byte count. 2K exists for some sets and usually exceeds the cap; it is offered and refused
  by name rather than truncated.
- **Sets are not all square.** 512×1024 and 1024×1024 were both measured, so no size is assumed.
- **`_MR_` in an archive's name is the store's own marker** and is carried through verbatim; it never appears in an entry's
  name. The archive's name comes from the texture's page, never from its title.
- **A set can be too large for the material library.** The editor keeps 4,500,000 characters of imported texture data per
  plugin, which is what the browser can still store after a reload, and a plugin's `limits` cannot raise it. Birch Bark 01
  at 1K needs ~5.6 M characters for its four maps and is refused by name; Black Tiles 07 needs ~1.7 M and imports.
- **Card images come from the store's `_1K` thumbnail folder.** A texture published without a 1K set would show no card
  image rather than a wrong one.
- **No skies.** cgbookcase publishes textures, so the sky slot is not offered.
