/**
 * FX06 — the adapter's own rules, offline.
 *
 * No test here touches `ambientcg.com`: the API answer, the ZIP and the tokenised redirects are all built in the test,
 * so a failure is this adapter's logic and not the store's mood. The live half is `build.ts --sample`, whose output is
 * in `docs/EVIDENCE.md`.
 */
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  categoryOf,
  cardOf,
  createAmbientCgAdapter,
  memberMatcher,
  parseSearch,
  pickDownload,
  searchUrl,
  tokenOf,
  type StoreDownload,
} from "./adapter.js";

const COLOR = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0x00, 0x04, 0x00, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff,
  0xd9,
]);

/** A ZIP with one deflated member, built here so the extractor runs against bytes rather than a mock of itself. */
function zipOf(name: string, bytes: Uint8Array): Uint8Array {
  const u16 = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff];
  const u32 = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff];
  const payload = [...new Uint8Array(deflateRawSync(bytes))];
  const entry = [...new TextEncoder().encode(name)];
  const local = [
    ...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(8), ...u16(0), ...u16(0), ...u32(0),
    ...u32(payload.length), ...u32(bytes.length), ...u16(entry.length), ...u16(0), ...entry, ...payload,
  ];
  const central = [
    ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(8), ...u16(0), ...u16(0), ...u32(0),
    ...u32(payload.length), ...u32(bytes.length), ...u16(entry.length), ...u16(0), ...u16(0), ...u16(0),
    ...u16(0), ...u32(0), ...u32(0), ...entry,
  ];
  const end = [...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(1), ...u16(1), ...u32(central.length), ...u32(local.length), ...u16(0)];
  return new Uint8Array([...local, ...central, ...end]);
}

interface Fake {
  readonly response: { status: number; ok: boolean; url: string; headers: Headers; arrayBuffer(): Promise<ArrayBuffer>; json(): Promise<unknown> };
}

const reply = (status: number, body: Uint8Array | string, url = ""): Fake["response"] => {
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  return {
    status,
    ok: status >= 200 && status < 300,
    url,
    headers: new Headers(),
    arrayBuffer: async () => bytes.slice().buffer,
    json: async () => JSON.parse(new TextDecoder().decode(bytes)) as unknown,
  };
};

const DOWNLOAD: StoreDownload = {
  attributes: "1K-JPG",
  extension: "zip",
  url: "https://ambientcg.com/get?file=Bricks113A_1K-JPG.zip",
  size: 4096,
};

function storeFetch(): { fetch: typeof fetch; calls: string[] } {
  const calls: string[] = [];
  const archive = zipOf("Bricks113A_1K-JPG_Color.jpg", COLOR);
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/api/v3/assets")) {
      return reply(
        200,
        JSON.stringify({
          totalResults: 1,
          assets: [
            {
              id: "Bricks113A",
              title: "Bricks 113A",
              type: "material",
              maps: ["color", "normal", "roughness"],
              downloads: [DOWNLOAD],
              thumbnails: { "512-PNG": "https://acg-media.test/512-PNG/Bricks113A.png" },
            },
          ],
        }),
      ) as unknown as Response;
    }
    return reply(200, archive, "https://acg-download.test/Bricks113A_AbCdEfGh/Bricks113A_1K-JPG.zip") as unknown as Response;
  }) as unknown as typeof fetch;
  return { fetch: fetchImpl, calls };
}

const adapter = (fetchImpl: typeof fetch) => createAmbientCgAdapter({ fetch: fetchImpl, requestsPerSecond: 1000, now: () => 0 });

describe("FX06 ambientCG vocabulary", () => {
  it("derives the category by longest prefix, not first hit", () => {
    expect(categoryOf("PavingStones036", "material")).toBe("PavingStones");
    expect(categoryOf("Rocks025", "material")).toBe("Rocks");
    expect(categoryOf("Rock023", "material")).toBe("Rock");
    expect(categoryOf("WoodFloor001", "material")).toBe("WoodFloor");
    expect(categoryOf("Bricks113A", "material")).toBe("Bricks");
    expect(categoryOf("DiamondPlate005A", "material")).toBe("DiamondPlate");
    expect(categoryOf("DaySkyHDRI070B", "sky")).toBe("DaySkyHDRI");
    expect(categoryOf("DaySkyHDRI070B", "material")).toBeUndefined();
  });

  it("builds the store's own query: paged at the editor's size, with its own filter value", () => {
    const material = new URL(searchUrl({ kind: "material", query: " brick ", facets: { category: "Bricks" }, page: 2 }));
    expect(material.searchParams.get("type")).toBe("material");
    expect(material.searchParams.get("q")).toBe("brick");
    expect(material.searchParams.get("category")).toBe("Bricks");
    expect(material.searchParams.get("limit")).toBe("24");
    expect(material.searchParams.get("offset")).toBe("24");
    expect(material.searchParams.get("include")).toContain("type");

    const sky = new URL(searchUrl({ kind: "sky", query: "", facets: {}, page: 1 }));
    expect(sky.searchParams.get("type")).toBe("hdri");
    expect(sky.searchParams.get("q")).toBeNull();
    expect(sky.searchParams.get("offset")).toBe("0");
  });

  it("never sends a facet value the store did not declare", () => {
    const url = new URL(searchUrl({ kind: "material", query: "", facets: { category: "'; drop table" }, page: 1 }));
    expect(url.searchParams.get("category")).toBeNull();
  });

  it("maps a record to a card the editor can draw, with every link on the relay", () => {
    const answer = parseSearch(
      { totalResults: 2, assets: [{ id: "Bricks113A", title: "Bricks 113A", type: "material", maps: ["color", "normal"], extra: 1 }] },
      "material",
    );
    expect(answer.total).toBe(2);
    const card = cardOf(answer.assets[0]!);
    expect(card).toEqual({
      id: "Bricks113A",
      title: "Bricks 113A",
      subtitle: "Bricks · CC0 · 1K",
      image: "/v1/assets/Bricks113A/preview.png",
      tags: ["color", "normal"],
    });
    expect(card).not.toHaveProperty("extra");
    expect(card).not.toHaveProperty("detailUrl");
  });

  it("carries the store's own size as the card's scale (PH09)", () => {
    // Measured rows: Carpet016 170 cm = the site's “ca. 1.7 m”, Tiles105 100 cm = 1 m, and a row with no size.
    const answer = parseSearch(
      {
        totalResults: 4,
        assets: [
          { id: "Carpet016", title: "Carpet 016", type: "material", dimensionX: 170, dimensionY: 170 },
          { id: "Tiles105", title: "Tiles 105", type: "material", dimensionX: 100 },
          { id: "Plain", title: "Plain", type: "material" },
          // Below the editor's 0.25 minimum, so the descriptor's value stays in force rather than an invented clamp.
          { id: "Flake", title: "Flake", type: "material", dimensionX: 20 },
        ],
      },
      "material",
    );
    expect(answer.assets.map((raw) => raw["tileUnits"])).toEqual([1.7, 1, undefined, undefined]);
    expect(cardOf(answer.assets[0]!).tileUnits).toBe(1.7);
    expect(cardOf(answer.assets[1]!).tileUnits).toBe(1);
    expect(cardOf(answer.assets[2]!)).not.toHaveProperty("tileUnits");
    expect(cardOf(answer.assets[3]!)).not.toHaveProperty("tileUnits");
    // Every existing field is unchanged beside it.
    expect(cardOf(answer.assets[0]!)).toMatchObject({
      id: "Carpet016",
      subtitle: "Carpet · CC0 · 1K",
      image: "/v1/assets/Carpet016/preview.png",
    });
  });

  it("picks the resolution a panel imports, and names the store when there is none", () => {
    const many: StoreDownload[] = [
      { attributes: "2K-JPG", extension: "zip", url: "2k-jpg", size: 2 },
      { attributes: "1K-PNG", extension: "zip", url: "1k-png", size: 3 },
      { attributes: "1K-JPG", extension: "zip", url: "1k-jpg", size: 1 },
    ];
    expect(pickDownload(many, "material").url).toBe("1k-jpg");
    expect(pickDownload([many[1]!], "material").url).toBe("1k-png");
    // FX14: a 2K request is the store's own 2K archive, and an asset that has none is refused by name rather than
    // answered with the 1K file the person did not ask for.
    expect(pickDownload(many, "material", "2K").url).toBe("2k-jpg");
    expect(() => pickDownload([many[1]!], "material", "2K")).toThrow(/lists no 2K archive/);
    // Skies prefer 2K: its tone-mapped panorama is 2048×1024 at 1.14 MB (measured, FX06), which is exactly the size
    // FX07 wants to serve — so the 1K archive is the fallback, not the default.
    const skies: StoreDownload[] = [
      { attributes: "1K", extension: "zip", url: "1k", size: 1 },
      { attributes: "2K", extension: "zip", url: "2k", size: 9 },
    ];
    expect(pickDownload(skies, "sky").url).toBe("2k");
    expect(pickDownload([skies[0]!], "sky").url).toBe("1k");
    expect(() => pickDownload([], "material")).toThrow(/lists no 1K archive/);
    expect(() => pickDownload(undefined, "sky")).toThrow(/lists none/);
  });

  it("matches the member a kind needs, and refuses the look-alikes", () => {
    const material = memberMatcher("material");
    expect(material("Bricks113A_1K-JPG_Color.jpg")).toBe(true);
    expect(material("Bricks113A_1K-JPG_SQ_Color.jpg")).toBe(false);
    expect(material("Bricks113A.png")).toBe(false);
    expect(material("Bricks113A_1K-JPG_NormalDX.jpg")).toBe(false);
    const sky = memberMatcher("sky");
    expect(sky("DaySkyHDRI070B_1K_TONEMAPPED.jpg")).toBe(true);
    expect(sky("DaySkyHDRI070B_1K_HDR.exr")).toBe(false);
  });

  it("reads the token out of a resolved link", () => {
    expect(tokenOf("https://acg-download.test/file/ambientCG-Web/download/Bricks113A_PbQRcKaT/Bricks113A_1K-JPG.zip")).toBe(
      "PbQRcKaT",
    );
    expect(tokenOf("https://acg-download.test/Bricks113A_1K-JPG.zip")).toBe("");
  });
});

describe("FX06 ambientCG fetching", () => {
  it("answers a material with the colour map out of the archive", async () => {
    const { fetch: fetchImpl } = storeFetch();
    const image = await adapter(fetchImpl).material("Bricks113A");
    expect(image).toMatchObject({ format: "jpeg", width: 1024, height: 1024 });
    expect([...image.bytes.slice(0, 2)]).toEqual([0xff, 0xd8]);
  });

  it("answers detail with the store's own record, and names a missing id", async () => {
    const { fetch: fetchImpl } = storeFetch();
    const raw = await adapter(fetchImpl).detail("Bricks113A");
    expect(raw).toMatchObject({ id: "Bricks113A", kind: "material", category: "Bricks" });
    await expect(adapter(fetchImpl).detail("nope")).resolves.toBeTruthy();
  });

  it("re-resolves an expired CDN link once instead of failing the import", async () => {
    const archive = zipOf("Bricks113A_1K-JPG_Color.jpg", COLOR);
    const calls: string[] = [];
    let forbidResolved = false;
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("/api/v3/assets"))
        return reply(
          200,
          JSON.stringify({
            totalResults: 1,
            assets: [{ id: "Bricks113A", title: "Bricks 113A", type: "material", maps: [], downloads: [DOWNLOAD] }],
          }),
        ) as unknown as Response;
      if (forbidResolved && url.includes("acg-download.test"))
        return reply(403, "expired", "https://acg-download.test/Bricks113A_AbCdEfGh/Bricks113A_1K-JPG.zip") as unknown as Response;
      return reply(200, archive, "https://acg-download.test/Bricks113A_AbCdEfGh/Bricks113A_1K-JPG.zip") as unknown as Response;
    }) as unknown as typeof fetch;
    const store = adapter(fetchImpl);
    await store.material("Bricks113A");
    forbidResolved = true;
    calls.length = 0;
    const image = await store.material("Bricks113A");
    expect(image.width).toBe(1024);
    // First the cached token link (403), then the stable `get?file=` handle the store re-resolves.
    expect(calls.filter((url) => url.includes("acg-download.test"))).toHaveLength(1);
    expect(calls.some((url) => url.includes("ambientcg.com/get?file="))).toBe(true);
  });

  it("refuses an image the editor would not accept, with a sentence", async () => {
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/api/v3/assets"))
        return reply(
          200,
          JSON.stringify({
            totalResults: 1,
            assets: [{ id: "Bricks113A", title: "Bricks 113A", type: "material", maps: [], downloads: [DOWNLOAD] }],
          }),
        ) as unknown as Response;
      // A valid archive whose member is a web page: the ZIP reader must hand it over and the image reader must refuse
      // it, which is the path the relay's 502 sentence comes from.
      return reply(200, zipOf("Bricks113A_1K-JPG_Color.jpg", new TextEncoder().encode("<!doctype html><html>blocked</html>"))) as unknown as Response;
    }) as unknown as typeof fetch;
    await expect(adapter(fetchImpl).material("Bricks113A")).rejects.toThrow(/not PNG, WebP or JPEG/);
  });
});
