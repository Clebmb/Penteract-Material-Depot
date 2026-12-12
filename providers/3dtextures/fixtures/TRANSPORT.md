# 3DTextures.me — the transport, measured

Read on **2026-12-08** from this machine with `curl -D -` and `node`'s `fetch`, plus fifteen posts' folders opened and six
files downloaded by hand. Nothing here is quoted from documentation: every line is a response that came back.

## The catalogue: WordPress's own REST API, keyless

| Request | Answer |
| --- | --- |
| `GET https://3dtextures.me/wp-json/wp/v2/posts?per_page=1&_fields=id,slug,link,title,content` | **200** `application/json`, **20,625 B**, `X-WP-Total: 1508`, `X-WP-TotalPages: 1508` |
| `GET …/posts?search=wood&per_page=24&_fields=id,slug,link,title,content,date` | **200**, **497,349 B**, `X-WP-Total: 171` |
| `GET …/posts?categories=38180` (the term id `wood` carries) | **200**, `X-WP-Total: 184` |
| `GET …/posts?search=wood&categories=38180` | **200**, `X-WP-Total: 165` |
| `GET …/categories?per_page=100&_fields=id,slug,name,count` | **200**, **3,010 B**, **51 terms** |
| `GET /wp-json/wp/v2/taxonomies` | **200**, 2,093 B: `category, post_tag, nav_menu, wp_pattern_category, wp_knowledge_type` |

The `categories` parameter accepts the ids the `/categories` answer gives — `wood` is `38180` and answers 184 posts on its
own, 165 with “wood” in the text — so the panel's category filter is answered by the store's own server.

The site's category list carries the counts the sidebar shows: `metal 351`, `wall 251`, `tiles 216`, `fabric 207`,
`stone 203`, `wood 184`, `floor 177`, `ground 143`, `sci-fi 131`, `stylized-textures 89`, `rocks 84`, `concrete 61`,
`brick 44`, `roof 39`, …

**A post's `categories` field is empty.** `GET …/posts?per_page=1&_fields=…,categories` answered `[]` for post 24906, while
the term ids it carries appear in its `tags` list (`…,38180`). Both `?tags=` and `?categories=` answer the same 184, so the
filter works, and a card never claims a category it cannot read.

## The bytes: a Google Drive folder, not an archive

Every post read links a Drive folder. The link has two shapes, and a handful of old posts have none:

| Post | Link in `content.rendered` |
| --- | --- |
| 24906 Wood Base Walnut 001 (2026) | `https://drive.google.com/drive/folders/1h9PZGyBZMnbfpgGukXIWFpebvLcv3jfZ?usp=sharing` |
| 2318 Plastic 001 (2018) | `https://drive.google.com/open?id=1Nfyk8HIaA85QWogGDMD13ehQEk8-2Hzb` |
| 5741 Terracotta Bricks 002 (2020) | `/drive/folders/1fgau0jOyayUw-1Pxz1USATs29DmswAOs` |

`GET https://drive.google.com/embeddedfolderview?id={folder}` → **200 text/html**, keyless, 5,458–7,992 B, with one
`flip-entry` per file:

```
post 24906  folder=1h9PZGyBZMnbfpgGukXIWFpebvLcv3jfZ  6,345 B
  Material_2005.png, Wood_Base_Walnut_001_ambientOcclusion.png, Wood_Base_Walnut_001_basecolor.png,
  Wood_Base_Walnut_001_height.png, Wood_Base_Walnut_001_normal.png, Wood_Base_Walnut_001_roughness.png

post 10885 stylized-cliff-rock-006                      5,553 B
  Material_1901.png, Stylized_Cliff_Rock_006_basecolor.png, Stylized_Cliff_Rock_006_height.png,
  Stylized_Cliff_Rock_006_normal.png, Stylized_Cliff_Rock_006_roughness.png          ← no AO

post 5741 terracotta-bricks-002                          6,361 B
  Bricks_Terracotta_002_ambientOcclusion.jpg, _basecolor.jpg, _height.png, _normal.jpg, _roughness.jpg, Material_1584.jpg

post 2325 wood-002                                       5,458 B
  Wood_002_COLOR.jpg, Wood_002_DISP.png, Wood_002_NORM.jpg, Wood_002_OCC.jpg, Wood_002_ROUGH.jpg
```

So the naming has three eras, and the adapter matches **whole tokens**, never substrings:

| Era | Colour | Normal | Roughness | AO |
| --- | --- | --- | --- | --- |
| 2016–2018 | `_COLOR` | `_NORM` | `_ROUGH` | `_OCC` |
| 2020 | `_basecolor.jpg` | `_normal.jpg` | `_roughness.jpg` | `_ambientOcclusion.jpg` |
| 2026 | `_basecolor.png` | `_normal.png` | `_roughness.png` | `_ambientOcclusion.png` |

`Material_{NNNN}.png` is the studio render and is in the folder too; a token match can never pick it.

## One file per map

`GET https://drive.google.com/uc?export=download&id={file}` → **303 See Other** to
`https://drive.usercontent.google.com/download?id={file}&export=download`, then **200** with the file:

| File | Content-Type | Bytes | Pixels |
| --- | --- | --- | --- |
| `Wood_Base_Walnut_001_basecolor.png` | `image/png` | **1,107,324** | 1024×1024 |
| `Wood_Base_Walnut_001_normal.png` | `image/png` | **640,901** | 1024×1024 |
| `Wood_Base_Walnut_001_ambientOcclusion.png` | `image/png` | **622,813** | 1024×1024 |
| `Wood_Base_Walnut_001_roughness.png` | `image/png` | **189,333** | 1024×1024 |
| `Bricks_Terracotta_002_basecolor.jpg` | `image/jpeg` | **87,174** | — |

The four maps of one set are **2,560,371 B**: as data URLs that is ~3,413,832 characters of the editor's 4,500,000-character
library budget, which fits. **There is no archive anywhere** — no zip, no button page, no `download` route on the site's
own host — so this store is a map store (`materialMaps`), not an archive store, and one import is one request per map.

## The route the roadmap expected is not there

PH13 was written expecting `…/button-download-2/` to be the download route. It is not: that URL is the **attachment page
of the button image**. It answers **301** to the post itself (`X-Redirect-By: Rank Math`), and the image's own permalink
is `…/concrete-cat-tiles-001/button-download-2/`. The real download link is the Drive folder above.

## The card image

`GET https://i0.wp.com/3dtextures.me/wp-content/uploads/2026/11/Material_2005.png?resize=256%2C256&ssl=1` → **200
image/png, 36,476 B, 256×256**, keyless. The same file unresized is 1–2 MB, which is over the relay's 512 KB preview cap.

## CORS and what that decides

| Host | `access-control-allow-origin` |
| --- | --- |
| `3dtextures.me` (REST) | echoes the caller's origin (`http://127.0.0.1:5173` came back) |
| `drive.google.com` (listing and files) | **absent** |

The editor's own fetcher sends no headers and reads only what a browser may read, so the Drive half cannot be called from
the editor directly. This store is therefore relay-only, like the other four.

## Limits stated, not hidden

- **Two of 1,508 posts were read in full** (their folders listed and their files downloaded); folders of fifteen posts
  across six eras were listed, and six files were downloaded. Nothing here claims every post works.
- **A post with no folder is refused by name**: `plastic-001-w-speckles-and-fingerprints` links none.
- **A set may lack a map**: `stylized-cliff-rock-006` has no AO, and the panel's AO box refuses it by name.
- **A 1024×1024 set costs ~3.4 M of the 4.5 M library characters**, so one such set per plugin is what fits.
