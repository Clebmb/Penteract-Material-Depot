# TextureCan — licence and access

**Licence: CC0 1.0.** The store's own words (`https://www.texturecan.com/about/`, read 2026-12-03): “650+ Free PBR
Textures (CC0 Textures)” and “All high quality textures and 3D models are free for commercial use”. There is no account,
no key and no licence click on a download page, and the archives carry no attribution file beyond a `_description.txt`.

The credit this plugin shows on a card is `TextureCan · CC0 1.0`; the sentence a README carries is “Textures from
TextureCan (texturecan.com), CC0 1.0.”

## Access terms, measured rather than assumed

Unlike two other stores surveyed in §3b of [POLYHAVEN-ROADMAP.md](../../POLYHAVEN-ROADMAP.md), TextureCan publishes no term
against automated access: there is no `robots.txt` (the path answers 404 with the home page), and neither the About page
nor a download page mentions scraping, hotlinking or redistribution restrictions. What this plugin does is deliberately
small — a page read per search or detail view, one archive per import, two requests a second at most, and a descriptive
User-Agent (`PenteractTextureCanMaterials/0.1`) — and it caches the pages it reads for a minute.

If that ever changes, the honest response is to remove the provider rather than to argue with a new sentence: the store's
terms, not its licence badge, decide whether a plugin may carry it.

## What this plugin does not do

- It does not mirror or re-host the store's catalogue: every card is drawn from a page fetched for that search.
- It does not serve 4K or SBSAR archives: the panel offers 1K and 2K, and the relay refuses any other size by name.
- It does not unpack a set in the relay. `/set.zip` passes the store's own bytes through; the **editor** opens the archive,
  which is why the provenance records the entry each map came from.
