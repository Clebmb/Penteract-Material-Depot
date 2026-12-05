/**
 * FX12 — Poly Haven's adapter, offline.
 *
 * No test here touches `api.polyhaven.com`: the catalogue, the file list and the JPEGs are built in the test, so a
 * failure is this adapter's logic. The live half is the Playwright journey (`tests/polyhaven-second-store.spec.ts`),
 * which imports a real texture through the relay.
 */
import { describe, expect, it } from "vitest";
import { ProviderNotFound } from "../../framework/src/types.js";
import {
  cardOf,
  createPolyHavenAdapter,
  matches,
  parseCatalogue,
  pickDiff,
  pickMap,
  rawOf,
  searchCatalogue,
  terms,
  topCategory,
  MAX_IMAGE_BYTES,
  type StoreRecord,
} from "./adapter.js";

/** A 1024×1024 JPEG header and nothing else: enough for the adapter's header reader. */
const JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0x00, 0x04, 0x00, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff,
  0xd9,
]);

/** A 256×256 WebP (VP8X) header, as the store's thumbnail endpoint answers. */
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58, 0x0a, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0xff, 0x00, 0x00, 0xff, 0x00, 0x00,
]);

const CATALOGUE = {
  church_bricks_02: {
    name: "Church Bricks 02",
    tags: ["brick", "red", "old"],
    categories: ["Brick & Block/Bricks/Red Brick", "man made"],
    category: "Brick & Block/Bricks/Red Brick",
    date_published: 1597061145,
    download_count: 150001,
    thumbnail_url: "https://cdn.polyhaven.com/asset_img/thumbs/church_bricks_02.png?width=256&format=webp",
  },
  large_red_bricks: {
    name: "Large Red Bricks",
    tags: ["brick", "wall"],
    categories: ["Brick & Block/Bricks", "wall"],
    category: "Brick & Block/Bricks",
    date_published: 1600000000,
    download_count: 90000,
    thumbnail_url: "https://cdn.polyhaven.com/asset_img/thumbs/large_red_bricks.png",
  },
  walnut_veneer: {
    name: "Walnut Veneer",
    tags: ["wood", "veneer"],
    categories: ["Wood/Veneer", "interior"],
    category: "Wood/Veneer",
    date_published: 1650000000,
    download_count: 42000,
    thumbnail_url: "https://cdn.polyhaven.com/asset_img/thumbs/walnut_veneer.png",
  },
};

interface Reply {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

const reply = (body: unknown, status = 200): Reply => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
  arrayBuffer: async () => (body instanceof Uint8Array ? body.slice().buffer : new TextEncoder().encode("{}").buffer),
});

interface Fake {
  readonly fetch: typeof fetch;
  readonly calls: string[];
}

const store = (overrides: Record<string, Reply> = {}): Fake => {
  const calls: string[] = [];
  const send = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    for (const [key, answer] of Object.entries(overrides)) if (url.includes(key)) return answer as unknown as Response;
    if (url.includes("/assets?t=textures")) return reply(CATALOGUE) as unknown as Response;
    if (url.includes("/files/church_bricks_02"))
      return reply({
        diff_png: { "1k": { jpg: { url: "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/church_bricks_02_diff_png_1k.jpg", size: 787261 } } },
      }) as unknown as Response;
    if (url.includes("dl.polyhaven.org")) return reply(JPEG) as unknown as Response;
    if (url.includes("cdn.polyhaven.com")) return reply(WEBP) as unknown as Response;
    return reply("no asset", 404) as unknown as Response;
  }) as typeof fetch;
  return { fetch: send, calls };
};

const records = (): readonly StoreRecord[] => parseCatalogue(CATALOGUE);

const adapter = (fake: Fake) => createPolyHavenAdapter({ fetch: fake.fetch, requestsPerSecond: 1000 });

describe("Poly Haven search, answered from the catalogue", () => {
  it("matches a word against id, name, tags and categories, and drops punctuation", () => {
    expect(terms("Brick & block")).toEqual(["brick", "block"]);
    expect(terms("  ")).toEqual([]);
    const bricks = records().filter((record) => matches(record, terms("brick")));
    expect(bricks.map((record) => record.id).sort()).toEqual(["church_bricks_02", "large_red_bricks"]);
    expect(records().filter((record) => matches(record, terms("veneer"))).map((record) => record.id)).toEqual([
      "walnut_veneer",
    ]);
  });

  it("takes a texture's category from the top of the store's own path", () => {
    expect(topCategory("Brick & Block/Bricks/Red Brick")).toBe("Brick & Block");
    expect(topCategory("Wood")).toBe("Wood");
    expect(topCategory("")).toBe("");
  });

  it("filters by the declared category values only, sorts both ways, and pages at 24", () => {
    const all = records();
    const popular = searchCatalogue(all, { kind: "material", query: "", facets: {}, page: 1 });
    expect(popular.total).toBe(3);
    expect(popular.assets.map((asset) => asset.id)).toEqual(["church_bricks_02", "large_red_bricks", "walnut_veneer"]);

    const latest = searchCatalogue(all, { kind: "material", query: "", facets: { sort: "latest" }, page: 1 });
    expect(latest.assets.map((asset) => asset.id)).toEqual(["walnut_veneer", "large_red_bricks", "church_bricks_02"]);

    // The panel sends the slug, because the editor's filter values allow only letters, digits, `_`, `.` and `-`.
    const bricks = searchCatalogue(all, { kind: "material", query: "", facets: { category: "brick-block" }, page: 1 });
    expect(bricks.total).toBe(2);
    // A value the descriptor does not declare is ignored rather than passed to the store: nothing is filtered away.
    const invented = searchCatalogue(all, { kind: "material", query: "", facets: { category: "Nonsense" }, page: 1 });
    expect(invented.total).toBe(3);

    const many = Array.from({ length: 30 }, (_, index) => ({
      ...all[0]!,
      id: `texture_${String(index).padStart(2, "0")}`,
      popularity: 30 - index,
    }));
    const first = searchCatalogue(many, { kind: "material", query: "", facets: {}, page: 1 });
    const second = searchCatalogue(many, { kind: "material", query: "", facets: {}, page: 2 });
    expect(first.assets).toHaveLength(24);
    expect(second.assets).toHaveLength(6);
    expect(second.assets[0]!.id).toBe("texture_24");
  });

  it("draws a card from the store's record, with its own host nowhere in the image link", () => {
    const card = cardOf(rawOf(records()[0]!, "material"));
    expect(card).toEqual({
      id: "church_bricks_02",
      title: "Church Bricks 02",
      subtitle: "Brick & Block · CC0 · 2020",
      image: "/v1/assets/church_bricks_02/preview.png",
      tags: ["brick", "red", "old"],
    });
  });
});

describe("Poly Haven's files", () => {
  it("picks the 1K JPEG colour map and refuses one above the editor's budget", () => {
    expect(
      pickDiff({ diff_png: { "1k": { jpg: { url: "https://dl/x.jpg", size: 787261 } } } }),
    ).toEqual({ url: "https://dl/x.jpg", size: 787261 });

    // FX14/F30: the cap is the storable data URL, not the 4 MB file budget, so the sentence can name the real limit.
    expect(() =>
      pickDiff({ diff_png: { "1k": { jpg: { url: "https://dl/x.jpg", size: MAX_IMAGE_BYTES + 1 } } } }),
    ).toThrow(/material library stores at most \d+ KB per image/);
    expect(MAX_IMAGE_BYTES).toBeLessThan(3_000_000);

    // A 2K that fits is honoured (measured: church_bricks_02 is 2,772,609 B), and one that does not is refused by name
    // with its own size, before anything is fetched.
    const measured = {
      diff_png: {
        "1k": { jpg: { url: "https://dl/1k.jpg", size: 787_261 } },
        "2k": { jpg: { url: "https://dl/2k.jpg", size: 2_772_609 } },
      },
    };
    expect(pickDiff(measured, "2K")).toEqual({ url: "https://dl/2k.jpg", size: 2_772_609 });
    expect(() => pickDiff({ ...measured, diff_png: { ...measured.diff_png, "2k": { jpg: { url: "https://dl/big.jpg", size: 4_337_453 } } } }, "2K")).toThrow(
      /2K colour map for this texture is 4236 KB; .*import the 1K size instead/,
    );
    expect(() => pickDiff({ diff_png: {} })).toThrow(/no 1K or 2K JPEG colour map/);
    expect(() => pickDiff({})).toThrow(/no colour map/);

    // F31: older textures list the colour map under `Diffuse`, so one spelling alone refused most of the catalogue.
    expect(
      pickDiff({ Diffuse: { "1k": { jpg: { url: "https://dl/old.jpg", size: 640_000 } }, nor_dx: {} } }),
    ).toEqual({ url: "https://dl/old.jpg", size: 640_000 });
    expect(pickDiff({ Diffuse: { "2k": { jpg: { url: "https://dl/old2k.jpg", size: 2_100_000 } } } }, "2K")).toEqual({
      url: "https://dl/old2k.jpg",
      size: 2_100_000,
    });
    // `diff_png` wins when a texture carries both, so a new listing is not served its old map.
    expect(
      pickDiff({
        Diffuse: { "1k": { jpg: { url: "https://dl/old.jpg", size: 1 } } },
        diff_png: { "1k": { jpg: { url: "https://dl/new.jpg", size: 2 } } },
      }),
    ).toEqual({ url: "https://dl/new.jpg", size: 2 });
    expect(() => pickDiff({ nor_dx: {}, arm: {} })).toThrow(/`diff_png` or `Diffuse`/);

    // FX14: a 2K request takes the 2K file, and a texture without one is refused rather than served at 1K.
    const both = {
      diff_png: {
        "1k": { jpg: { url: "https://dl/1k.jpg", size: 787261 } },
        "2k": { jpg: { url: "https://dl/2k.jpg", size: 2_400_000 } },
      },
    };
    expect(pickDiff(both, "2K")).toEqual({ url: "https://dl/2k.jpg", size: 2_400_000 });
    expect(pickDiff(both, "1K")).toEqual({ url: "https://dl/1k.jpg", size: 787261 });
    expect(() => pickDiff({ diff_png: { "1k": { jpg: { url: "https://dl/1k.jpg", size: 787261 } } } }, "2K")).toThrow(
      /no 2K colour map/,
    );
  });

  it("serves the glTF normal, the unpacked roughness and AO, and refuses what a texture lacks", () => {
    // The measured shape of `church_bricks_02` (F36): both normal spellings, unpacked Rough/AO, and the packed maps.
    const measured = {
      diff_png: { "1k": { jpg: { url: "https://dl/diff.jpg", size: 787261 } } },
      nor_gl: {
        "1k": { jpg: { url: "https://dl/nor.jpg", size: 924550 } },
        "2k": { jpg: { url: "https://dl/nor2k.jpg", size: 3391297 } },
      },
      nor_dx: { "1k": { jpg: { url: "https://dl/nordx.jpg", size: 935301 } } },
      Rough: { "1k": { jpg: { url: "https://dl/rough.jpg", size: 369775 } } },
      AO: { "1k": { jpg: { url: "https://dl/ao.jpg", size: 516013 } } },
    };
    // `nor_gl` is the glTF tangent space; `nor_dx` is never served.
    expect(pickMap(measured, "normalMap")).toEqual({ url: "https://dl/nor.jpg", size: 924550 });
    expect(pickMap(measured, "roughnessMap")).toEqual({ url: "https://dl/rough.jpg", size: 369775 });
    expect(pickMap(measured, "aoMap")).toEqual({ url: "https://dl/ao.jpg", size: 516013 });
    // A 2K normal map is 3,391,297 B, over the 2,999,982 B envelope: refused by name, naming the 1K it can serve.
    expect(() => pickMap(measured, "normalMap", "2K")).toThrow(/2K normal map .* 1K normal map instead/);
    // A texture with only the DirectX spelling has no normal map this editor can use.
    expect(() => pickMap({ nor_dx: measured.nor_dx }, "normalMap")).toThrow(/lists no normal map/);
    expect(() => pickMap({ nor_gl: measured.nor_gl }, "aoMap")).toThrow(/lists no ambient occlusion map/);
  });

  it("reads a colour map and a thumbnail through the editor's own header checks", async () => {
    const fake = store();
    const subject = adapter(fake);
    const texture = await subject.material("church_bricks_02");
    expect(texture.format).toBe("jpeg");
    expect(texture.width).toBe(1024);
    expect(texture.height).toBe(1024);

    const thumb = await subject.preview("church_bricks_02");
    expect(thumb.format).toBe("webp");
    expect(thumb.width).toBe(256);

    // Two files requests at most: the catalogue is one, the file list is another, and the bytes are the third.
    expect(fake.calls.filter((url) => url.includes("/assets?t=textures"))).toHaveLength(1);
  });

  it("answers a missing texture with a sentence, not a stack", async () => {
    const subject = adapter(store());
    await expect(subject.detail("no_such_texture")).rejects.toBeInstanceOf(ProviderNotFound);
    await expect(subject.detail("no_such_texture")).rejects.toThrow("Poly Haven has no texture “no_such_texture”.");
  });

  it("refuses every sky by measurement, because none fits the editor", async () => {
    const subject = adapter(store());
    await expect(subject.sky("lot_01")).rejects.toThrow(/16,384×8,192 or wider/);
    await expect(subject.sky("lot_01")).rejects.toThrow(/4,000,000 characters/);
  });

  it("blames the store, not the caller, when the API fails", async () => {
    const subject = adapter(store({ "/assets?t=textures": reply("down", 502) }));
    await expect(subject.detail("church_bricks_02")).rejects.toThrow(/Poly Haven answered 502/);
  });
});
