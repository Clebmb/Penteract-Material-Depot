import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  cardOf,
  COLOUR_NAME,
  create3dtexturesAdapter,
  DRIVE_FILE,
  folderIn,
  MAX_IMAGE_BYTES,
  parseListing,
  parsePost,
  parsePosts,
  photonUrl,
  pickEntry,
  previewIn,
  rawOf,
} from "./adapter.js";

/**
 * PH13 — 3DTextures.me, read from answers recorded on 2026-12-08.
 *
 * `fixtures/search-wood.json` is two real posts cut from the store's own REST answer (Wood Base Walnut 001, the current
 * era, and Terracotta Bricks 002, the JPEG era); the two folder listings are the real `embeddedfolderview` pages those
 * posts link. So the file names in the cases below are the store's, not guesses — including the two naming eras the
 * store has used and the `Material_2005.png` render that must never be taken for a map.
 */

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const POSTS = fixture("search-wood.json");
const WALNUT_FOLDER = fixture("folder-wood-base-walnut-001.html");
const TERRACOTTA_FOLDER = fixture("folder-bricks-terracotta-002.html");

const POSTS_URL = "https://3dtextures.me/wp-json/wp/v2/posts";
const CATEGORIES_URL = "https://3dtextures.me/wp-json/wp/v2/categories";
const WALNUT_DRIVE = "https://drive.google.com/embeddedfolderview?id=1h9PZGyBZMnbfpgGukXIWFpebvLcv3jfZ";

const CATEGORIES = JSON.stringify([
  { id: 38180, slug: "wood" },
  { id: 1393, slug: "metal" },
  { id: 157460, slug: "tiles" },
]);

/** A PNG header of the requested size: enough for the framework's own image checks. */
const png = (width: number, height: number): Buffer => {
  const out = Buffer.alloc(45);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  out.writeUInt32BE(13, 8);
  out.set([0x49, 0x48, 0x44, 0x52], 12);
  out.writeUInt32BE(width, 16);
  out.writeUInt32BE(height, 20);
  out.set([8, 2, 0, 0, 0], 24);
  out.writeUInt32BE(crc32(out.subarray(12, 29)) >>> 0, 29);
  out.set([0x49, 0x45, 0x4e, 0x44], 37);
  out.writeUInt32BE(0xae426082, 41);
  return out;
};

const answering = (routes: readonly (readonly [string, () => Response])[]) => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    const route = routes.find(([prefix]) => url.startsWith(prefix));
    if (!route) throw new Error(`no fixture for ${url}`);
    return route[1]();
  };
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch };
};

describe("PH13 3DTextures.me adapter", () => {
  it("reads the posts the store really answered", () => {
    const posts = parsePosts(JSON.parse(POSTS));
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({
      id: "24906",
      title: "Wood Base Walnut 001",
      released: "2026-11-02",
      folder: "1h9PZGyBZMnbfpgGukXIWFpebvLcv3jfZ",
    });
    expect(posts[1]!.title).toBe("Terracotta Bricks 002");
    // The 2018-era posts link `/open?id=`, which is the same folder.
    expect(posts[1]!.folder).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    // The preview is the studio render, never the banner above it.
    expect(posts[0]!.preview).toMatch(/\/wp-content\/uploads\/.*Material_2005\.png/);
  });

  it("refuses an answer that is not a list of posts", () => {
    expect(() => parsePosts({ error: "nope" })).toThrow("3DTextures.me's posts answer is no longer a list.");
    expect(parsePosts([])).toEqual([]);
    expect(parsePost({ id: 1 })).toBeNull();
  });

  it("finds the folder in both link shapes, and none when a post links none", () => {
    expect(folderIn('<a href="https://drive.google.com/drive/folders/1h9PZGyBZMnbfpgGukXIWFpebvLcv3jfZ?usp=sharing">')).toBe(
      "1h9PZGyBZMnbfpgGukXIWFpebvLcv3jfZ",
    );
    expect(folderIn('<a href="https://drive.google.com/open?id=1Nfyk8HIaA85QWogGDMD13ehQEk8-2Hzb">')).toBe(
      "1Nfyk8HIaA85QWogGDMD13ehQEk8-2Hzb",
    );
    expect(folderIn("<p>No download link here.</p>")).toBe("");
  });

  it("takes the studio render as the preview and the CDN's 256 px copy as its URL", () => {
    const html =
      '<img src="https://i0.wp.com/3dtextures.me/wp-content/uploads/2020/10/Banner_Post_V1-1.jpg?resize=800%2C240&amp;ssl=1">' +
      '<img src="https://i0.wp.com/3dtextures.me/wp-content/uploads/2026/11/Material_2005.png?resize=600%2C800&amp;ssl=1">';
    const found = previewIn(html);
    expect(found).toContain("Material_2005.png");
    expect(photonUrl(found)).toBe(
      "https://i0.wp.com/3dtextures.me/wp-content/uploads/2026/11/Material_2005.png?resize=256%2C256&ssl=1",
    );
    // A plain store URL is routed through the same CDN.
    expect(photonUrl("https://3dtextures.me/wp-content/uploads/2026/11/Material_2005.png")).toBe(
      "https://i0.wp.com/3dtextures.me/wp-content/uploads/2026/11/Material_2005.png?resize=256%2C256&ssl=1",
    );
    expect(photonUrl("")).toBe("");
  });

  it("lists the folder the store's page really answered", () => {
    const entries = parseListing(WALNUT_FOLDER);
    expect(entries.map((entry) => entry.name)).toEqual([
      "Material_2005.png",
      "Wood_Base_Walnut_001_ambientOcclusion.png",
      "Wood_Base_Walnut_001_basecolor.png",
      "Wood_Base_Walnut_001_height.png",
      "Wood_Base_Walnut_001_normal.png",
      "Wood_Base_Walnut_001_roughness.png",
    ]);
    expect(entries[1]!.id).toBe("1Sq-t3aW2XgzI0NUM8augXhYGJxFsG7C0");
    expect(entries).toHaveLength(6);
  });

  it("picks each map by a whole token, across the store's three naming eras", () => {
    const walnut = parseListing(WALNUT_FOLDER);
    expect(pickEntry(walnut, "colour", "24906").name).toBe("Wood_Base_Walnut_001_basecolor.png");
    expect(pickEntry(walnut, "normalMap", "24906").name).toBe("Wood_Base_Walnut_001_normal.png");
    expect(pickEntry(walnut, "roughnessMap", "24906").name).toBe("Wood_Base_Walnut_001_roughness.png");
    expect(pickEntry(walnut, "aoMap", "24906").name).toBe("Wood_Base_Walnut_001_ambientOcclusion.png");
    // 2020-era names, JPEG: `Bricks_Terracotta_002_basecolor.jpg`.
    const terracotta = parseListing(TERRACOTTA_FOLDER);
    expect(pickEntry(terracotta, "colour", "5741").name).toBe("Bricks_Terracotta_002_basecolor.jpg");
    expect(pickEntry(terracotta, "normalMap", "5741").name).toBe("Bricks_Terracotta_002_normal.jpg");
    // 2016-era names: `Wood_002_COLOR.jpg`, `_NORM`, `_ROUGH`, `_OCC`.
    const oldest = [
      { id: "a", name: "Wood_002_COLOR.jpg" },
      { id: "b", name: "Wood_002_DISP.png" },
      { id: "c", name: "Wood_002_NORM.jpg" },
      { id: "d", name: "Wood_002_OCC.jpg" },
      { id: "e", name: "Wood_002_ROUGH.jpg" },
    ];
    expect(pickEntry(oldest, "colour", "2325").id).toBe("a");
    expect(pickEntry(oldest, "normalMap", "2325").id).toBe("c");
    expect(pickEntry(oldest, "aoMap", "2325").id).toBe("d");
    expect(pickEntry(oldest, "roughnessMap", "2325").id).toBe("e");
    // The render and the height map are in the folder and must never be picked.
    expect(COLOUR_NAME.test("Material_2005.png")).toBe(false);
    expect(COLOUR_NAME.test("Wood_Base_Walnut_001_height.png")).toBe(false);
  });

  it("refuses a map the set does not carry, and one it carries twice, by name", () => {
    const noAo = [
      { id: "a", name: "Stylized_Cliff_Rock_006_basecolor.png" },
      { id: "b", name: "Stylized_Cliff_Rock_006_normal.png" },
    ];
    expect(() => pickEntry(noAo, "aoMap", "10885")).toThrow(
      "3DTextures.me's folder for “10885” holds no file whose name marks it as the ambient occlusion map; it holds Stylized_Cliff_Rock_006_basecolor.png, Stylized_Cliff_Rock_006_normal.png.",
    );
    const twice = [...noAo, { id: "c", name: "Stylized_Cliff_Rock_006_normal_2.png" }];
    expect(() => pickEntry(twice, "normalMap", "10885")).toThrow(
      "3DTextures.me's folder for “10885” holds 2 files whose names mark them as the normal map (Stylized_Cliff_Rock_006_normal.png, Stylized_Cliff_Rock_006_normal_2.png), so this set cannot be imported without a guess.",
    );
  });

  it("draws cards on the relay's host, from what the store said", () => {
    const post = parsePosts(JSON.parse(POSTS))[0]!;
    const card = cardOf(rawOf(post));
    expect(card.image).toBe("/v1/assets/24906/preview.png");
    expect(card.subtitle).toBe("CC0 · 2026");
    expect(card.title).toBe("Wood Base Walnut 001");
  });

  it("searches the store's own API, and filters by the category's term id", async () => {
    const { calls, fetch } = answering([
      [CATEGORIES_URL, () => new Response(CATEGORIES)],
      [POSTS_URL, () => new Response(POSTS, { headers: { "x-wp-total": "171" } })],
    ]);
    const adapter = create3dtexturesAdapter({ fetch });
    const answer = await adapter.search({ kind: "material", query: "wood", facets: { category: "wood" }, page: 2 });
    expect(answer.total).toBe(171);
    expect(answer.assets).toHaveLength(2);
    expect(calls[0]!.url).toBe("https://3dtextures.me/wp-json/wp/v2/categories?per_page=100&_fields=id,slug");
    const post = calls[1]!.url;
    expect(post).toContain("search=wood");
    expect(post).toContain("per_page=24");
    expect(post).toContain("page=2");
    expect(post).toContain("categories=38180");
    // An undeclared slug is ignored rather than emptying the shelf.
    const ignored = await adapter.search({ kind: "material", query: "wood", facets: { category: "not-a-category" }, page: 1 });
    expect(ignored.total).toBe(171);
    expect(calls[2]!.url).not.toContain("categories=");
  });

  it("imports the colour map and each extra map from the post's folder, one request each", async () => {
    const { calls, fetch } = answering([
      [POSTS_URL, () => new Response(POSTS, { headers: { "x-wp-total": "2" } })],
      [WALNUT_DRIVE, () => new Response(WALNUT_FOLDER)],
      [DRIVE_FILE, () => new Response(new Uint8Array(png(1024, 1024)))],
    ]);
    const adapter = create3dtexturesAdapter({ fetch });
    expect(adapter.materialMaps).toEqual(["normalMap", "roughnessMap", "aoMap"]);
    await adapter.search({ kind: "material", query: "wood", facets: {}, page: 1 });
    const colour = await adapter.material("24906");
    expect(colour).toMatchObject({ format: "png", width: 1024, height: 1024 });
    const normal = await adapter.materialMap!("24906", "normalMap");
    expect(normal.bytes.byteLength).toBe(45);
    // One listing for the whole set, then one file per map — no archive exists to fetch.
    expect(calls.map((call) => call.url.split("?")[0])).toEqual([
      POSTS_URL,
      "https://drive.google.com/embeddedfolderview",
      "https://drive.google.com/uc",
      "https://drive.google.com/uc",
    ]);
    expect(calls[3]!.url).toBe(`${DRIVE_FILE}1NmQ3mQZ8h3iki9R8_1JGnlB6Ollbu7ED`);
  });

  it("refuses a set with no folder, and a map the folder does not hold", async () => {
    const noFolder = JSON.stringify([
      {
        id: 2318,
        link: "https://3dtextures.me/2018/03/26/plastic-001/",
        title: { rendered: "Plastic 001" },
        date: "2018-03-26T10:00:00",
        content: { rendered: "<p>No folder here.</p>" },
      },
    ]);
    const { fetch } = answering([
      [POSTS_URL, () => new Response(noFolder)],
      [WALNUT_DRIVE, () => new Response(WALNUT_FOLDER)],
    ]);
    const adapter = create3dtexturesAdapter({ fetch });
    await adapter.search({ kind: "material", query: "wood", facets: {}, page: 1 });
    await expect(adapter.material("2318")).rejects.toThrow(
      "3DTextures.me's page for “2318” links no download folder, so this set cannot be imported.",
    );
    // A folder that lists nothing is a sentence, not an empty set.
    const empty = answering([
      [POSTS_URL, () => new Response(POSTS)],
      [WALNUT_DRIVE, () => new Response("<html><body>No entries</body></html>")],
    ]);
    const other = create3dtexturesAdapter({ fetch: empty.fetch });
    await other.search({ kind: "material", query: "wood", facets: {}, page: 1 });
    await expect(other.material("24906")).rejects.toThrow(
      "3DTextures.me's folder for “24906” listed no files, so the set's maps cannot be named. It may have been made private.",
    );
  });

  it("refuses a file over the library's per-image ceiling with its own byte count", async () => {
    const oversized = new Uint8Array(MAX_IMAGE_BYTES + 1);
    const { fetch } = answering([
      [POSTS_URL, () => new Response(POSTS, { headers: { "x-wp-total": "2" } })],
      [WALNUT_DRIVE, () => new Response(WALNUT_FOLDER)],
      [DRIVE_FILE, () => new Response(oversized)],
    ]);
    const adapter = create3dtexturesAdapter({ fetch });
    await adapter.search({ kind: "material", query: "wood", facets: {}, page: 1 });
    await expect(adapter.material("24906")).rejects.toThrow(
      `3DTextures.me's “Wood_Base_Walnut_001_basecolor.png” is ${MAX_IMAGE_BYTES + 1} bytes; the material library stores at most ${MAX_IMAGE_BYTES} bytes per image (base64 adds a third).`,
    );
  });

  it("serves the card image from the store's resizing CDN", async () => {
    const { calls, fetch } = answering([
      [POSTS_URL, () => new Response(POSTS, { headers: { "x-wp-total": "2" } })],
      ["https://i0.wp.com/", () => new Response(new Uint8Array(png(256, 256)))],
    ]);
    const adapter = create3dtexturesAdapter({ fetch });
    await adapter.search({ kind: "material", query: "wood", facets: {}, page: 1 });
    const card = await adapter.preview!("24906");
    expect(card).toMatchObject({ format: "png", width: 256, height: 256 });
    expect(calls[1]!.url).toMatch(/^https:\/\/i0\.wp\.com\/.*resize=256%2C256&ssl=1$/);
  });

  it("answers 404 for an id it does not hold, and has no skies", async () => {
    const { fetch } = answering([["https://3dtextures.me/wp-json/wp/v2/posts/", () => new Response("{}")]]);
    const adapter = create3dtexturesAdapter({ fetch });
    await expect(adapter.detail("999")).rejects.toThrow("3DTextures.me has no texture “999”.");
    await expect(adapter.material("999")).rejects.toThrow("3DTextures.me has no texture “999”.");
    await expect(adapter.sky("24906")).rejects.toThrow(
      "3DTextures.me is a texture site: it publishes no sky panoramas, so there is no sky to import.",
    );
  });
});
