/**
 * FX12 — Poly Haven's relay entry point.
 *
 * One provider, one host: this store offers textures only, so there is no second slot to name. Search is answered from
 * the store's catalogue (cached by the adapter), detail from the same catalogue, and a texture's colour map or thumbnail
 * live from the CDN — there is no snapshot file to bundle, and `generatedAt` is therefore the day the isolate read the
 * catalogue, which the relay shows as the `snapshot YYYY-MM-DD` tag on every card.
 */
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { polyhaven } from "./adapter.js";
import providerFile from "./provider.json";

export interface Env {
  readonly MATERIAL_HOST?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/**
 * The catalogue's size when this was measured — 873 on 2026-12-01, **874 on 2026-12-02**. The store adds textures over
 * time and the panel's health line reports this number, so it is a dated measurement rather than a live call: health has to
 * stay cheap, and asking the store from it would spend the same request budget the panels need.
 */
const TEXTURES = 874;

/** The day this isolate read the catalogue. A snapshot date, not a promise about tomorrow's catalogue. */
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
        adapter: polyhaven,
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
