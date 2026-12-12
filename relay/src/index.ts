/**
 * FX07 — the deployed service: one Worker, one host name per slot, no per-query logging.
 *
 * The catalogue is bundled rather than fetched: both files together are **146,542 B gzipped** (the 2026-12-09 build, after
 * the measured tile sizes were added), so a cold start carries the whole snapshot without a second request and without a
 * KV binding. Images and detail are answered
 * live from the store, because a preview is one thumbnail and an import should never be served from a stale snapshot.
 *
 * Two host names, one Worker: the editor binds a panel to one declared host (CAPABILITIES F11) and the relay keys its
 * providers by host (F14). `wrangler.toml` publishes both as custom domains; `MATERIAL_HOST`/`SKY_HOST` override them.
 */
import materialSeedJson from "../../catalogue/material.json";
import skySeedJson from "../../catalogue/sky.json";
import providerFile from "../../providers/ambientcg/provider.json";
import { ambientcg, recordToRaw, type CatalogueRecord } from "../../providers/ambientcg/adapter.js";
import { createRelay, type Relay } from "../../framework/src/relay.js";
import { createSnapshotSearch, type SnapshotRecord } from "../../framework/src/snapshot.js";
import type { ProviderAdapter } from "../../framework/src/types.js";

interface Seed {
  readonly generatedAt: string;
  readonly assets: readonly CatalogueRecord[];
  readonly source: { readonly kept: number; readonly totalResults: number };
}

const materialSeed = materialSeedJson as unknown as Seed;
const skySeed = skySeedJson as unknown as Seed;

export interface Env {
  readonly MATERIAL_HOST?: string;
  readonly SKY_HOST?: string;
  /** Requests a minute per client; the editor's own budget is 30. */
  readonly PER_MINUTE?: string;
}

/**
 * The store's adapter with its search answered from the snapshot instead of the API.
 *
 * PH09: search and detail must agree about the scale. The snapshot holds the measured `tileUnits`, but the store's v3
 * detail answer carries no physical size at all, and the panel opens the detail card before it imports — so a detail
 * that dropped the field would silently send every ambientCG import back to the descriptor's 4. The detail here stays
 * live for title, tags and the rest, and takes `tileUnits` from the same catalogue row the card came from.
 */
function providerFor(seed: Seed, kind: "material" | "sky"): ProviderAdapter {
  const byId = new Map(seed.assets.map((record) => [record.id, record]));
  const records: SnapshotRecord[] = seed.assets.map((record) => ({
    id: record.id,
    title: record.title,
    kind,
    category: record.category,
    maps: record.maps,
    releasedAt: record.releasedAt,
    popularity: record.popularity,
    raw: recordToRaw(record, kind),
  }));
  const search = createSnapshotSearch(records);
  return {
    ...ambientcg,
    async search(input) {
      return search(input);
    },
    async detail(id) {
      const raw = await ambientcg.detail(id);
      const units = byId.get(id)?.tileUnits;
      return units === undefined ? raw : { ...raw, tileUnits: units };
    },
  };
}

let built: { readonly key: string; readonly relay: Relay } | null = null;

function relayFor(env: Env): Relay {
  const materialHost = (env.MATERIAL_HOST ?? providerFile.relay.host).toLowerCase();
  const skyHost = (env.SKY_HOST ?? providerFile.relay.hosts.sky ?? providerFile.relay.host).toLowerCase();
  const perMinute = Number(env.PER_MINUTE ?? "30") || 30;
  const key = `${materialHost}|${skyHost}|${perMinute}`;
  if (built && built.key === key) return built.relay;
  const counts = { material: materialSeed.source.kept, sky: skySeed.source.kept };
  const relay = createRelay({
    providers: {
      [materialHost]: { adapter: providerFor(materialSeed, "material"), kind: "material", generatedAt: materialSeed.generatedAt, counts },
      [skyHost]: { adapter: providerFor(skySeed, "sky"), kind: "sky", generatedAt: skySeed.generatedAt, counts },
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
