/**
 * PH17 — Pixabay's relay entry point: the first one that holds a key.
 *
 * PH15 chose model (a), the relay holds the key, and this is the first store to use it. The order matters:
 *
 * 1. `requireApiKey` reads `PIXABAY_API_KEY` **once**, at construction, and throws a sentence naming it when it is missing —
 *    so a keyless deployment answers with a sentence instead of proxying 400s from the store into the panel.
 * 2. Only then is the adapter built, because the key is a query parameter here: Pixabay has no header form.
 * 3. The relay itself is shared code (`framework/src/relay.ts`), unchanged.
 */
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { requireApiKey } from "../../framework/src/keys.js";
import { pixabayFor } from "./adapter.js";
import providerFile from "./provider.json";

export interface Env {
  readonly MATERIAL_HOST?: string;
  /** The relay operator's free Pixabay key. See PH15: the operator's quota is every user's ceiling. */
  readonly PIXABAY_API_KEY?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/** `totalHits` is capped at 500 for a query by the store's documentation; the shelf never claims more than that. */
const PHOTOS = 500;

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
      apiKey = requireApiKey("Pixabay", providerFile.key, { PIXABAY_API_KEY: env.PIXABAY_API_KEY });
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
          adapter: pixabayFor(apiKey),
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
