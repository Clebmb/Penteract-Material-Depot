# 3DTextures.me Materials

**Get More Materials → 3DTextures.me** in Penteract's material browser. Search 1,508 CC0 seamless PBR textures and import
one as a whole set — colour, normal, roughness and AO — from the post's own files.

Credit: *Textures from 3DTextures.me (3dtextures.me), CC0 1.0.* Licence: [LICENCE.md](LICENCE.md).

## What it reads

| Request | When |
| --- | --- |
| `GET https://3dtextures.me/wp-json/wp/v2/posts?search=…` | one page of 24 posts, ~500 KB, which is also where each card's folder link and preview live |
| `GET …/categories?per_page=100` | once, for the panel's category slugs and their term ids; cached ten minutes |
| `GET https://drive.google.com/embeddedfolderview?id={folder}` | once per texture opened, to learn its maps' names (5–8 KB) |
| `GET https://drive.google.com/uc?export=download&id={file}` | once per map imported: the colour map, then any box that is ticked |
| `GET https://i0.wp.com/3dtextures.me/…?resize=256%2C256&ssl=1` | one 36 KB card image per card drawn |

At most 2 requests a second. The relay sees the query and the asset id and keeps no per-query log; nothing is fetched by
installing, and nothing is fetched until the host is approved.

## What a set is

A **Drive folder**, not an archive. The store publishes one file per map — `…_basecolor.png`, `…_normal.png`,
`…_roughness.png`, `…_ambientOcclusion.png` — plus a height map and a studio render that are not imported. So one import
is **one request per map**, and the panel's three map boxes are each their own request.

The name spellings changed twice, and all three resolve: `_basecolor` (2020 onward), `_COLOR` and `_NORM` and `_ROUGH` and
`_OCC` (2016–2018). Matching is by whole token, so the folder's `Material_2005.png` render is never mistaken for a map.

## Limits, stated rather than hidden

- **A set can fill most of the library.** A 1024×1024 set is 2,560,371 B of PNG, which is ~3.4 M of the editor's
  4,500,000-character imported-texture budget. One such set per plugin is what fits; a second is refused by name.
- **A set may lack a map.** `stylized-cliff-rock-006` has no AO; ticking the AO box refuses it by name and imports nothing.
- **A post with no folder is refused by name.** A handful of old posts (`plastic-001-w-speckles-and-fingerprints`) link no
  Drive folder at all.
- **Drive is the byte host, and it sends no CORS header**, so the store runs through its relay only — the editor's own
  fetcher sends no headers and could not read it directly.
- **No size selector.** The store publishes one size per post (1024×1024 for the current ones, smaller for the oldest), so
  there is no 1K/2K choice to offer.
- **No skies.** 3DTextures.me publishes textures, so the sky slot is not offered.
