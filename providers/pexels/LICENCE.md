# Pexels License — what this provider relies on

Read on 2026-12-08 (and again 2026-12-12), from `pexels.com/license/`, the API Terms of Service
(last updated 2026-10-20) and `pexels.com/api/documentation/`. Quotations are the store's own words.

## What is allowed

- **No hotlinking rule.** Nothing in the API documentation or the Terms asks for the returned URL to be served from
  Pexels. This depot stores the bytes in the project, which is the opposite of a hotlink — and here that is allowed.
- **A response cache is asked for.** Help centre, “What steps can I take to avoid hitting the rate limit?”: “Implement your
  own cache of responses from the Pexels API. … 24 hours is a good amount of time to cache responses for.” The relay caches
  an answer for five minutes and the editor for its own short window, both inside that advice.
- **Credit is optional in the terms, requested by the guidelines.** Terms §6: “You do not need to credit Pexels or the
  contributor of Content when you use it, but it is certainly appreciated”. API documentation: “Always credit our
  photographers when possible (e.g. “Photo by John Doe on Pexels” with a link to the photo page on Pexels).” Every card
  carries “Photo by *name* · Pexels License”, and the archive's `NOTICE.txt` carries the longer sentence.

## What this provider does not do

- It does not offer a sky: Pexels publishes photographs, not panoramas.
- It does not offer a set: a photo has one image and no maps.
- It does not hide the photographer: the store's `photographer` field is on every card.
- It does not ship a key. The relay reads `PEXELS_API_KEY`; without it the relay answers 503 and sends nothing.

## The limit that is not about terms

Pexels has **paused new API key issuance**: “New API key issuance is currently paused and cannot be requested.” So this
provider is built and packed, and its live behaviour is documented rather than measured. A person with an old key can
measure it in one command (`live.test.ts`), and that is the only open clause.
