/**
 * PH18 — Pexels' relay entry point: the second store that holds a key, and the first one whose key travels in a header.
 *
 * The order is the same as Pixabay's, for the same reason:
 *
 * 1. `requireApiKey` reads `PEXELS_API_KEY` **once**, at construction, and throws a sentence naming it when it is missing, so
 *    a keyless relay answers with that sentence (503) instead of proxying the store's 401 into the panel.
 * 2. Only then is the adapter built, because the key is handed to it.
 * 3. The relay itself is shared code (`framework/src/relay.ts`), unchanged.
 */
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { requireApiKey } from "../../framework/src/keys.js";
import { pexelsFor } from "./adapter.js";
import providerFile from "./provider.json";

export interface Env {
  readonly MATERIAL_HOST?: string;
  /** The relay operator's free Pexels key. See PH15: the operator's quota is every user's ceiling. */
  readonly PEXELS_API_KEY?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/** A search never claims more than the store's documented page ceiling would allow; 8,000 is the example total. */
const PHOTOS = 8000;

const READ_AT = new Date().toISOString().slice(0, 10);

let built: { readonly key: string; readonly relay: Relay } | null = null;

const cors = {
  "access-control-allow-origin": "*",
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
};

export default {
  async fetch(request: Request, env: Env = {}): Promise<Response> {
    let apiKey: string;
    try {
      apiKey = requireApiKey("Pexels", providerFile.key, { PEXELS_API_KEY: env.PEXELS_API_KEY });
    } catch (error) {
      // No key, no relay: the sentence names the setting and says nothing was sent, so no quota was spent.
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
        status: 503,
        headers: cors,
      });
    }

    const materialHost = (env.MATERIAL_HOST ?? providerFile.relay.host).toLowerCase();
    const perMinute = Number(env.PER_MINUTE ?? "30") || 30;
    const key = `${materialHost}|${perMinute}|${apiKey}`;
    if (built && built.key === key) return built.relay.handle(request);
    const relay = createRelay({
      providers: {
        [materialHost]: {
          adapter: pexelsFor(apiKey),
          kind: "material",
          generatedAt: READ_AT,
          counts: { material: PHOTOS, sky: 0 },
        },
      },
      perMinute,
    });
    built = { key, relay };
    return relay.handle(request);
  },
};
