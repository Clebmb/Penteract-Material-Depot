/**
 * FX05 — a fake store. The contract suite runs against this, not against a live host, so the framework is proved before
 * the first real adapter exists. It is deliberately dumb: three assets, two images, one facet.
 */
import { ProviderNotFound } from "../src/types.js";
import type { NormalisedImage, ProviderAdapter, RawAsset, SearchAnswer } from "../src/types.js";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A PNG header with the requested size; the reader never looks at pixel data. */
export function png(width: number, height: number): Uint8Array {
  const out = new Uint8Array(45);
  out.set(PNG, 0);
  const view = new DataView(out.buffer);
  view.setUint32(8, 13);
  out.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  out.set([8, 6, 0, 0, 0], 24);
  return out;
}

/** A minimal JPEG: SOI, one APP0 segment, one SOF0 carrying the size, EOI. */
export function jpeg(width: number, height: number): Uint8Array {
  const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00];
  const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return new Uint8Array([0xff, 0xd8, ...app0, ...sof, 0xff, 0xd9]);
}

export const HTML = new TextEncoder().encode("<!doctype html><html><body>blocked</body></html>");
export const HDR = new TextEncoder().encode("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 512 +X 1024\n");
export const EXR = new Uint8Array([0x76, 0x2f, 0x31, 0x01, 0, 0, 0, 0]);

const ASSETS: readonly RawAsset[] = [
  { id: "stone-001", title: "Stone 001", category: "Bricks", maps: ["color", "normal"], extra: "dropped" },
  { id: "stone-002", title: "Stone 002", category: "Bricks", maps: ["color"] },
  { id: "wood-001", title: "Wood 001", category: "Wood", maps: ["color", "roughness"] },
];

export type FakeStore = ProviderAdapter & { calls: string[] };

export function fakeAdapter(overrides: Partial<ProviderAdapter> = {}): FakeStore {
  const calls: string[] = [];
  const base: ProviderAdapter = {
    id: "fake",
    label: "Fake store",
    homepage: "https://fake.example.com",
    licence: { id: "CC0-1.0", url: "https://fake.example.com/licence", credit: "Made with Fake store." },
    limits: { requestsPerSecond: 1, userAgent: "PenteractAmbientCG/0.1", retries: 2 },
    kinds: ["material", "sky"],
    facets: { category: [{ neutral: "bricks", value: "Bricks" }] },
    sizes: ["1K", "2K"],
    async search(input): Promise<SearchAnswer> {
      calls.push(`search:${input.kind}:${input.page}:${input.query}:${input.facets.category ?? ""}`);
      const matching =
        input.facets.category === "bricks" ? ASSETS.filter((asset) => asset.category === "Bricks") : ASSETS;
      return { assets: matching, total: matching.length };
    },
    async detail(id) {
      const found = ASSETS.find((asset) => asset.id === id);
      if (!found) throw new Error(`No asset “${id}” in this store.`);
      return found;
    },
    mapAsset(raw) {
      return {
        id: String(raw.id),
        title: String(raw.title),
        ...(raw.category ? { subtitle: String(raw.category) } : {}),
        ...(Array.isArray(raw.maps) ? { tags: raw.maps.map(String) } : {}),
      };
    },
    async material(id, size): Promise<NormalisedImage> {
      calls.push(`material:${id}:${size ?? ""}`);
      return size === "2K"
        ? { bytes: png(2048, 2048), format: "png", width: 2048, height: 2048 }
        : { bytes: png(1024, 1024), format: "png", width: 1024, height: 1024 };
    },
    // PH03: two of the three maps, so the suite proves both a served channel and a refused one.
    materialMaps: ["normalMap", "roughnessMap"],
    async materialMap(id, channel, size): Promise<NormalisedImage> {
      calls.push(`map:${id}:${channel}:${size ?? ""}`);
      if (id === "stone-002") throw new ProviderNotFound(`No ${channel} for “${id}” in this store.`);
      return size === "2K"
        ? { bytes: png(2048, 2048), format: "png", width: 2048, height: 2048 }
        : { bytes: png(1024, 1024), format: "png", width: 1024, height: 1024 };
    },
    async sky(id): Promise<NormalisedImage> {
      calls.push(`sky:${id}`);
      return { bytes: png(2048, 1024), format: "png", width: 2048, height: 1024 };
    },
    async preview(id): Promise<NormalisedImage> {
      calls.push(`preview:${id}`);
      return { bytes: png(256, 256), format: "png", width: 256, height: 256 };
    },
  };
  return { ...base, ...overrides, calls };
}

/** A store whose material endpoint answers with a web page, to prove the relay refuses instead of serving it. */
export const brokenAdapter = (): FakeStore =>
  fakeAdapter({
    async material(): Promise<NormalisedImage> {
      return { bytes: HTML, format: "png", width: 1024, height: 1024 };
    },
  });
