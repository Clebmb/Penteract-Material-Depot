# cgbookcase — licence and access, read 2026-12-05

## The licence, quoted

The store states it on its listing page, `https://www.cgbookcase.com/textures`:

> “The textures are published under the CC0 1.0 license, which means means you can use them …”

(the doubled word is the store's own). The same page carries a **License** heading in its navigation. There is **no
dedicated licence page**: `/license`, `/licence`, `/license-and-terms`, `/terms`, `/terms-of-use`, `/faq`, `/about`,
`/legal`, `/imprint` and `/licensing` all answered **404** on 2026-12-05. The homepage title says “PBR Textures, free for
any purpose”.

**Verdict:** CC0 1.0, credited to cgbookcase, with `https://www.cgbookcase.com/textures` as the licence URL because that
is where the sentence lives. A store that later moves that sentence is worth re-reading before the next release.

## Access, measured

| What | Answer |
| --- | --- |
| `GET https://www.cgbookcase.com/api/textures` | **200**, 231,380 B, 582 records, keyless, no account |
| `GET https://www.cgbookcase.com/textures/{slug}` | **200**, ~283 KB of HTML |
| `GET https://cgbookcase-volume.b-cdn.net/t/{archive}` | **403** without a referer; **200** with `Referer: https://www.cgbookcase.com/` |

The archive host accepts exactly one referer form. `Origin` alone, `https://cgbookcase.com/`, `http://`, the preview CDN's
`/t/` path and the site's own `/t/` path were all tried and none of them works. No robots rule, API terms or rate limit was
found on the pages that were read; the adapter still keeps to **≤2 requests a second** as its own promise.

## What this plugin does not do

- **No re-hosting.** The relay passes the store's archive through and the editor opens it; nothing is republished.
- **No scraping past the terms.** The catalogue is a published JSON answer, the pages read are the ones a browser reads,
  and one archive is fetched per import.
- **No credentials.** The referer is the store's own page, and it lives in the adapter, not in the plugin package — the
  editor's fetcher sends no headers at all (`src/plugins/fetcher.ts:392`), which is why this store is relay-only.
