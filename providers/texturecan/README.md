# TextureCan provider (PH11)

The third store, and the first whose sets arrive as **one archive**.

## What the store is (measured 2026-12-03)

| Fact | Measurement |
| --- | --- |
| Catalogue | 650 textures, the same number the About page quotes; `/category/New/` pages to 33 with 10 rows on the last |
| Search | `/search/{query}/{page}/` answers 20 rows and links pages 1–3 for `brick`; `/search/?q=` is a 404 |
| Categories | 14 on the home page, each at `/category/{Name}/{page}/` |
| A texture | `/details/{id}/` with the render, the title, and 1K/2K/4K/SBSAR zip links whose tokens are part of the URL |
| The 1K set | `paper_0037` (id 658): 634,565 B holding colour 177,220 B, roughness 89,991 B, AO, height, an **OpenGL** normal, a **DirectX** normal, a preview and two text files |
| Licence | CC0 1.0, no account, no key — see [LICENCE.md](LICENCE.md) |

## Routes, through the relay

| Route | What it does |
| --- | --- |
| `/v1/search?q=…&page=…` | The store's own search page, parsed into cards; an empty query browses `/category/New/` |
| `/v1/assets/{id}` | The texture's page: title, slug, the sizes it offers |
| `/v1/assets/{id}/preview.png` | The 300 px sphere render, derived from the 1200 px render the page announces |
| `/v1/assets/{id}/material.jpg?size=1K` | The archive's `_color_` entry, unzipped in the relay |
| `/v1/assets/{id}/set.zip?size=1K` | The store's own archive, passed through under the image cap |

`provider.json` declares `materialArchive`, so the generated descriptor carries `download.archive` and the editor imports
colour, normal, roughness and AO from **one** request, each proved as an image and each recording the entry it came from.

## Limits, all measured

- **Some 1K sets are over the cap.** Texture 361's 1K archive is 9,685 KB, and a set may weigh 8 MB (the editor's image
  request budget); it is refused with its own size rather than truncated.
- **The store publishes no total**, so a search's `total` is the page-aligned estimate: 20 rows per page, the last page
  short. It is an estimate and `estimateTotal` says so.
- **Two categories are not offered.** The store has 14 and the editor's panel allows 12 filter choices, so `Food` and
  `Paper` are dropped from the filter while remaining searchable by text.
- **No skies.** This is a texture store; `sky()` says so instead of answering with a texture.

## Running it

```bash
cd .plugins/AmbientCG
npx vitest run --root . providers/texturecan/adapter.test.ts     # 8 tests, fixtures recorded 2026-12-03
npx vitest run --root . providers/texturecan/live.test.ts        # skipped unless TEXTURECAN_LIVE=1
npm run chain                                                    # packs all three archives and installs one
```
