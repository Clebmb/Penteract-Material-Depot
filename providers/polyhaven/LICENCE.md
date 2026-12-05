# Poly Haven — terms, and the admission verdict

Read on **2026-12-01** at <https://polyhaven.com/license> and <https://polyhaven.com/our-api>.

## The terms, as the store states them

> All assets on this site are licensed under the Creative Commons Zero (CC0) license. You can use them for anything,
> commercial included, no attribution required.

The API page states that the public API may be used to access and download assets, that a descriptive `User-Agent` is
expected, and that the site's terms forbid scraping the website while the API exists. This adapter uses only the API
(`api.polyhaven.com`) and the CDN links the API hands back (`dl.polyhaven.org`), sends
`PenteractPolyHavenMaterials/0.1 (+https://penteract.example/plugins/polyhaven)`, asks two requests a second at most and
keeps the catalogue for ten minutes.

CC0 needs no attribution. The plugin credits the store anyway, in `NOTICE.txt` and on the panel's consent screen.

## Admission against FRAMEWORK.md §9

| Check | Verdict |
| --- | --- |
| A documented, permitted API | **pass** — OpenAPI spec at `/api-docs/swagger.json`, terms allow it |
| Programme access without an account or key | **pass** — no key, no cookies, no custom headers |
| CORS or a proxy this project may run | **pass** — `access-control-allow-origin: *`, and the relay proxies anyway |
| CC0 or an equivalent licence that allows re-serving a chosen file | **pass** — CC0 1.0 |
| Materials the editor can store | **pass** — a 1K JPEG colour map, 769 KB, 1024×1024 |
| Skies the editor can store | **FAIL** — see below |

**The sky check fails, and the store is admitted for materials only.** Every Poly Haven HDRI is a 16,384 px to 30,000 px
panorama whose single tone-mapped JPEG is full resolution: 20.91 MB for `studio_small_09`, 21.1 MB for `aarfontein_dawn`,
37.60 MB for `brown_photostudio_02`. The two HDRIs inside the editor's 8,192 px width cap are 4.98 MB and 6.41 MB. The
editor embeds a sky as a data URL of at most 4,000,000 characters (≈3 MB) and refuses `.hdr`/`.exr` bytes by design, so the
store cannot serve a sky to this editor without a downscaling proxy that does not exist in this project. Measurements:
[fixtures/TRANSPORT.md](fixtures/TRANSPORT.md).

An admission that says "materials only" is a real one: `provider.json` declares `kinds: ["material"]`, so the editor never
offers a Poly Haven sky button, and `sky()` answers with the measurement rather than a stack trace.

## The skies decision (PH05, 2026-12-03)

Two roads existed: **(a)** keep the store materials-only and say so in these terms, or **(b)** resample a panorama down to
something the editor can embed. **(a) is taken.**

(b) means a decoder inside the relay. `framework/src/relay.ts` never decodes an image: it checks the header, the byte
length and the dimensions in the JSON and passes the bytes through. A downscaler would turn that pass-through into an
image processor running on the operator's Worker, for every panorama requested — a new dependency, a new failure mode and
a new bill, and the 3 MB / 8,192 px envelope above would have to fit in its output. Nothing user-visible changes with (a):
the panel never shows a Poly Haven sky slot, which is measured by the generator test that no sky is produced for a
materials-only kind.

Revisit (b) only if a decoder lands. Then the numbers in the table above are the target it has to meet, and the admission
gets rewritten rather than quietly loosened.
