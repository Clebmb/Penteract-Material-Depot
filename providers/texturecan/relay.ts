/**
 * PH11 — TextureCan's relay entry point.
 *
 * One provider, one host: this store offers textures only, so there is no second slot to name. Search, browse and detail
 * are the store's own pages, read on demand and cached for a minute by the adapter; `/set.zip` passes the store's archive
 * through, and the editor is what opens it.
 */
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { texturecan } from "./adapter.js";
import providerFile from "./provider.json";

export interface Env {
  readonly MATERIAL_HOST?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/**
 * The store's own count when this was measured: 650 textures (2026-12-03), the same number its About page quotes and the
 * same one `/category/New/` pages to. Health reports a dated measurement rather than calling the store.
 */
const TEXTURES = 650;

const READ_AT = new Date().toISOString().slice(0, 10);

let built: { readonly key: string; readonly relay: Relay } | null = null;

function relayFor(env: Env): Relay {
  const materialHost = (env.MATERIAL_HOST ?? providerFile.relay.host).toLowerCase();
  const perMinute = Number(env.PER_MINUTE ?? "30") || 30;
  const key = `${materialHost}|${perMinute}`;
  if (built && built.key === key) return built.relay;
  const relay = createRelay({
    providers: {
      [materialHost]: {
        adapter: texturecan,
        kind: "material",
        generatedAt: READ_AT,
        counts: { material: TEXTURES, sky: 0 },
      },
    },
    perMinute,
  });
  built = { key, relay };
  return relay;
}

export default {
  async fetch(request: Request, env: Env = {}): Promise<Response> {
    return relayFor(env).handle(request);
  },
};
