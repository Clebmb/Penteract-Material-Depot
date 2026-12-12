# Openverse Photos

**Get More Materials → Openverse** in Penteract's material browser. Search 240 CC0 photographs and import one as a
texture. One flat image per import, and the creator is named on every card.

Credit: *Photos from Openverse (openverse.org), CC0 1.0.* Licence: [LICENCE.md](LICENCE.md).

## What it reads

| Request | When |
| --- | --- |
| `GET https://api.openverse.org/v1/images/?q=…&license=cc0&page_size=20&page=N` | one 20-row page; a panel page is two of these, because the store refuses more than 20 anonymously |
| `GET https://api.openverse.org/v1/images/{id}/` | once per texture opened (a card needs no second request: the search answer carries it) |
| `GET https://api.openverse.org/v1/images/{id}/thumb/` | one card image, 52,253 B measured |
| `GET {the contributing site's own URL}` | once per import — 242,697 B for the flickr brick this journey uses |

At most 2 requests a second, which is this adapter's own promise. The store allows 100 a minute and 1,000 a day
anonymously, reported in `x-ratelimit-*` headers, and the relay's 30-a-minute client cap is lower still. The relay sees the
query and the asset id and keeps no per-query log.

## What a photo is not

**Not a PBR set.** There is no normal, roughness or AO map, so the store declares no `materialMaps` and the panel offers no
channel boxes. The row is one image.

**Not seamless.** The editor tiles a material 4× by default, so a photograph's edges will show. The panel's consent screen
says a photo is one flat image, and the store's search is a photo search, not a texture search.

## Limits, stated rather than hidden

- **CC0 only, twice over.** Every search sends `license=cc0` (without it the same query mixes five licences), and a record
  that comes back under another licence is refused by name rather than imported.
- **`result_count` reads 240 for every non-empty query tried**, which looks like a cap. The shelf never claims a library
  size it cannot see.
- **A photo outside 64–4096 px is refused before it is downloaded**, with its own dimensions in the sentence.
- **A file over 2,999,982 B is refused with its own byte count**, because the material library stores at most 4,000,000
  characters per image and base64 adds a third.
- **An empty search asks the store nothing.** Its answer is 240 hits whatever the words are, so a shelf with no query would
  be 240 random photographs — and in the unfiltered pages read, most had no thumbnail the store could make. Type a word.
- **Some cards have no picture.** The store's own thumbnail proxy answers 424 (or 406) for a photo it cannot read back from
  the contributing site; this relay answers that with a 404, so the card is blank and nothing else changes.
- **No skies.** The store is a photo library, so the sky slot is not offered.
