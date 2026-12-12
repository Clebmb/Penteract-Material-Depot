/**
 * PH12 — cgbookcase's relay entry point.
 *
 * One provider, one host: this store offers textures only, so there is no second slot to name. Search and detail are the
 * store's catalogue and pages, read on demand and cached by the adapter; `/set.zip` passes the store's archive through,
 * and the editor is what opens it.
 */
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { cgbookcase } from "./adapter.js";
import providerFile from "./provider.json";

export interface Env {
  readonly MATERIAL_HOST?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/**
 * The catalogue's own count when this was measured: 582 textures (2026-12-05), the number `/api/textures` answers with.
 * Health reports a dated measurement rather than calling the store.
 */
const TEXTURES = 582;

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
        adapter: cgbookcase,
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
