/**
 * PH13 — 3DTextures.me's relay entry point.
 *
 * One provider, one host: this store offers textures only, so there is no second slot to name. Search and detail are the
 * store's own WordPress API, read on demand and cached by the adapter; `/material.jpg` and `/map/{channel}` fetch one
 * file each from the post's Drive folder, because this store publishes no archive.
 */
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { threedtextures } from "./adapter.js";
import providerFile from "./provider.json";

export interface Env {
  readonly MATERIAL_HOST?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/** The catalogue's own count when this was measured: 1,508 posts (2026-12-08), the `X-WP-Total` /posts answers with. */
const TEXTURES = 1508;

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
        adapter: threedtextures,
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
