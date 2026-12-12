/**
 * PH16 — Openverse's relay entry point.
 *
 * PH16 was written expecting **no relay at all**, because the store answers `access-control-allow-origin: *`. That half
 * holds and the reason for this file is the other half: the card image must come from the declared host (the store's
 * thumbnail proxy happens to, the full file does not) and the full file lives on the contributing site —
 * `upload.wikimedia.org`, `live.staticflickr.com` — which the editor cannot reach as a service host. So the relay is the
 * one host that both may name, exactly as for the other five stores.
 */
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { openverse } from "./adapter.js";
import providerFile from "./provider.json";

export interface Env {
  readonly MATERIAL_HOST?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/**
 * `result_count` answered exactly **240** for every non-empty query tried on 2026-12-08, which reads as a cap, so health
 * reports the largest shelf the store showed rather than a total it never gives.
 */
const PHOTOS = 240;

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
        adapter: openverse,
        kind: "material",
        generatedAt: READ_AT,
        counts: { material: PHOTOS, sky: 0 },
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
