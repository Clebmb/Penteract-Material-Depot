import { describe, expect, it } from "vitest";
import { createRelay } from "../src/relay.js";
import { ProviderNotFound } from "../src/types.js";
import { brokenAdapter, fakeAdapter } from "./fixtures.js";

const MATERIAL_HOST = "materials.relay.test";
const SKY_HOST = "skyboxes.relay.test";

const relayFor = (adapter = fakeAdapter()) => ({
  relay: createRelay({
    providers: {
      [MATERIAL_HOST]: { adapter, kind: "material", generatedAt: "2026-12-01T00:00:00.000Z", counts: { material: 3, sky: 1 } },
      [SKY_HOST]: { adapter, kind: "sky", generatedAt: "2026-12-01T00:00:00.000Z", counts: { material: 3, sky: 1 } },
    },
  }),
  adapter,
});

const get = (relay: ReturnType<typeof createRelay>, host: string, path: string, init?: RequestInit) =>
  relay.handle(new Request(`https://${host}${path}`, init));

describe("FX05 relay", () => {
  it("answers search with the fields a panel can draw, and CORS", async () => {
    const { relay, adapter } = relayFor();
    const response = await get(relay, MATERIAL_HOST, "/v1/search?q=stone&page=2");
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("cache-control")).toContain("max-age=300");
    const body = (await response.json()) as any;
    expect(body).toMatchObject({ total: 3, page: 2, kind: "material", generatedAt: "2026-12-01T00:00:00.000Z" });
    // FX11: the snapshot date rides along as a tag, so the panel can show that the catalogue is not a live index.
    expect(body.assets[0]).toEqual({
      id: "stone-001",
      title: "Stone 001",
      subtitle: "Bricks",
      tags: ["color", "normal", "snapshot 2026-12-01"],
    });
    expect(body.assets[0]).not.toHaveProperty("extra");
    expect(adapter.calls).toEqual(["search:material:2:stone:"]);
  });

  it("asks each host for its own kind", async () => {
    const { relay, adapter } = relayFor();
    const sky = (await (await get(relay, SKY_HOST, "/v1/search?q=dawn")).json()) as any;
    expect(sky.kind).toBe("sky");
    expect(adapter.calls).toEqual(["search:sky:1:dawn:"]);
  });

  it("passes only declared facets through", async () => {
    const { relay, adapter } = relayFor();
    const body = (await (await get(relay, MATERIAL_HOST, "/v1/search?q=&category=bricks&unknown=1")).json()) as any;
    expect(adapter.calls).toEqual(["search:material:1::bricks"]);
    expect(body.total).toBe(2);
  });

  it("serves detail, both images and health, with the right types", async () => {
    const { relay } = relayFor();
    const detail = await get(relay, MATERIAL_HOST, "/v1/assets/wood-001");
    expect(detail.status).toBe(200);
    expect(((await detail.json()) as any).title).toBe("Wood 001");

    const material = await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/material.jpg");
    expect(material.status).toBe(200);
    expect(material.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await material.arrayBuffer()).byteLength).toBe(45);

    const sky = await get(relay, SKY_HOST, "/v1/assets/stone-001/sky.jpg");
    expect(sky.status).toBe(200);

    const health = (await (await get(relay, MATERIAL_HOST, "/v1/health")).json()) as any;
    expect(health).toMatchObject({
      ok: true,
      provider: "fake",
      kind: "material",
      catalogue: { count: 3, generatedAt: "2026-12-01T00:00:00.000Z" },
    });
    expect(health.catalogue.now).toBeTypeOf("string");
  });

  it("passes an import size to the store, and refuses one it does not declare", async () => {
    const { relay, adapter } = relayFor();
    const big = await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/material.jpg?size=2K");
    expect(big.status).toBe(200);
    // FX14: the sleeve of the answer is the store's own 2K file — 2048² here, not the 1024² default.
    expect(adapter.calls).toContain("material:stone-001:2K");

    const plain = await get(relay, MATERIAL_HOST, "/v1/assets/stone-002/material.jpg");
    expect(plain.status).toBe(200);
    expect(adapter.calls).toContain("material:stone-002:");

    const unknown = await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/material.jpg?size=8K");
    expect(unknown.status).toBe(404);
    expect(((await unknown.json()) as any).error).toContain("serves 1K, 2K");

    // A sky has one fixed panorama; a size on that route is a mistake, not a fallback.
    const skySized = await get(relay, SKY_HOST, "/v1/assets/stone-001/sky.jpg?size=2K");
    expect(skySized.status).toBe(404);
    expect(((await skySized.json()) as any).error).toContain("no size variants");
  });

  it("gives each host one image kind, so a materials host cannot answer a sky request", async () => {
    const { relay } = relayFor();
    const wrong = await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/sky.jpg");
    expect(wrong.status).toBe(404);
    expect(((await wrong.json()) as any).error).toContain("not served on this host");
  });

  it("refuses what it cannot serve, with a sentence and no bytes", async () => {
    const { relay } = relayFor();
    const unknownStore = await get(relay, "nope.relay.test", "/v1/search");
    expect(unknownStore.status).toBe(404);
    expect(((await unknownStore.json()) as any).error).toContain("No store is served");

    const unknownRoute = await get(relay, MATERIAL_HOST, "/v2/search");
    expect(unknownRoute.status).toBe(404);

    const wrongFile = await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/colour.png");
    expect(wrongFile.status).toBe(404);
    expect(((await wrongFile.json()) as any).error).toContain("not a download");

    const missing = await get(relay, MATERIAL_HOST, "/v1/assets/missing");
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as any).error).toContain("No asset");

    const posted = await get(relay, MATERIAL_HOST, "/v1/search", { method: "POST" });
    expect(posted.status).toBe(405);
  });

  it("answers 404, not 502, when the store simply has no such asset", async () => {
    const adapter = fakeAdapter({
      async material(): Promise<never> {
        throw new ProviderNotFound("ambientCG has no asset “nope”.");
      },
    });
    const { relay } = relayFor(adapter);
    const answer = await get(relay, MATERIAL_HOST, "/v1/assets/nope/material.jpg");
    expect(answer.status).toBe(404);
    expect(((await answer.json()) as any).error).toContain("has no asset");
  });

  it("refuses a broken image instead of passing it to the editor", async () => {
    const { relay } = relayFor(brokenAdapter());
    const response = await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/material.jpg");
    expect(response.status).toBe(502);
    expect(((await response.json()) as any).error).toContain("not PNG, WebP or JPEG");
  });

  it("enforces the JSON cap on the answer it built", async () => {
    const { relay } = relayFor();
    const small = createRelay({
      providers: {
        [MATERIAL_HOST]: {
          adapter: fakeAdapter(),
          kind: "material",
          generatedAt: "2026-12-01T00:00:00.000Z",
          counts: { material: 3, sky: 1 },
        },
      },
      jsonLimit: 40,
    });
    const response = await small.handle(new Request(`https://${MATERIAL_HOST}/v1/search?q=`));
    expect(response.status).toBe(500);
    expect(((await response.json()) as any).error).toContain("2 MB cap");
    expect(relay).toBeTruthy();
  });

  it("serves a card preview, and says so when a store has none", async () => {
    const { relay, adapter } = relayFor();
    const preview = await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/preview.png");
    expect(preview.status).toBe(200);
    expect(preview.headers.get("content-type")).toBe("image/png");
    expect(preview.headers.get("cache-control")).toContain("max-age=86400");
    expect(new Uint8Array(await preview.arrayBuffer()).byteLength).toBe(45);
    expect(adapter.calls).toContain("preview:stone-001");

    const withoutPreview = { ...fakeAdapter(), preview: undefined };
    const noPreview = createRelay({
      providers: { [MATERIAL_HOST]: { ...relayProvider(withoutPreview as ReturnType<typeof fakeAdapter>), kind: "material" } },
    });
    const answer = await noPreview.handle(new Request(`https://${MATERIAL_HOST}/v1/assets/stone-001/preview.png`));
    expect(answer.status).toBe(404);
    expect(((await answer.json()) as any).error).toContain("no card previews");
  });
});

/** A provider entry with the parts every relay test needs, so a test can vary only what it is about. */
function relayProvider(adapter: ReturnType<typeof fakeAdapter>) {
  return { adapter, generatedAt: "2026-12-01T00:00:00.000Z", counts: { material: 3, sky: 1 } } as const;
}

describe("FX07 relay service behaviour", () => {
  it("caps one client at its minute, and health stays readable", async () => {
    const adapter = fakeAdapter();
    const relay = createRelay({ providers: { [MATERIAL_HOST]: { ...relayProvider(adapter), kind: "material" } }, perMinute: 2 });
    expect((await get(relay, MATERIAL_HOST, "/v1/search?q=a")).status).toBe(200);
    expect((await get(relay, MATERIAL_HOST, "/v1/search?q=b")).status).toBe(200);
    const limited = await get(relay, MATERIAL_HOST, "/v1/search?q=c");
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(((await limited.json()) as any).error).toContain("more than 2 answers a minute");
    expect(relay.usage.rateLimited).toBe(1);
    expect((await get(relay, MATERIAL_HOST, "/v1/health")).status).toBe(200);
  });

  it("reuses an answer inside the window and counts the hit", async () => {
    const adapter = fakeAdapter();
    const relay = createRelay({ providers: { [MATERIAL_HOST]: { ...relayProvider(adapter), kind: "material" } }, perMinute: 100 });
    const first = await get(relay, MATERIAL_HOST, "/v1/search?q=stone");
    expect(first.status).toBe(200);
    const second = await get(relay, MATERIAL_HOST, "/v1/search?q=stone");
    expect(second.headers.get("x-relay-cache")).toBe("hit");
    expect(adapter.calls.filter((call) => call.startsWith("search:"))).toHaveLength(1);
    expect(relay.usage.cacheHits).toBe(1);
    // A different query is a different key, and an image is cached separately from its JSON.
    await get(relay, MATERIAL_HOST, "/v1/search?q=wood");
    expect(adapter.calls.filter((call) => call.startsWith("search:"))).toHaveLength(2);
  });

  it("reports aggregate usage only — no path, no query, no client", async () => {
    const relay = createRelay({ providers: { [MATERIAL_HOST]: { ...relayProvider(fakeAdapter()), kind: "material" } }, perMinute: 100 });
    await get(relay, MATERIAL_HOST, "/v1/search?q=private-needle");
    await get(relay, MATERIAL_HOST, "/v1/assets/stone-001");
    await get(relay, MATERIAL_HOST, "/v1/assets/stone-001/material.jpg");
    await get(relay, MATERIAL_HOST, "/v1/nope");
    const health = (await (await get(relay, MATERIAL_HOST, "/v1/health")).json()) as any;
    expect(health.usage).toMatchObject({ searches: 1, details: 1, images: 1, refused: 1 });
    expect(JSON.stringify(health)).not.toContain("private-needle");
    expect(JSON.stringify(health)).not.toContain("stone-001");
  });
});
