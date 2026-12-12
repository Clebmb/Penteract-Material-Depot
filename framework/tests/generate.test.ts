import { describe, expect, it } from "vitest";
import { generatePlugin, GenerationRefusal, pluginListing, type ProviderFile } from "../src/generate.js";

const provider = (): ProviderFile => ({
  id: "morematerials.ambientcg",
  label: "AmbientCG Materials",
  homepage: "https://ambientcg.com",
  licence: { id: "CC0-1.0", url: "https://docs.ambientcg.com/license", credit: "Created using assets from ambientCG.com, CC0 1.0." },
  source: { label: "ambientCG", icon: "icons/icon.png" },
  kinds: ["material", "sky"],
  facets: { category: [{ neutral: "bricks", value: "Bricks" }] },
  sizes: ["1k", "2k"],
  // Two slots need two declared hosts: the editor refuses two manifest services on one host (measured in FX05).
  relay: { host: "ambientcg-materials.example.com", hosts: { sky: "ambientcg-skyboxes.example.com" } },
  panels: {
    material: { title: "AmbientCG materials", search: { label: "Search materials" }, filters: [] },
    sky: { title: "AmbientCG skyboxes", search: { label: "Search skies" } },
  },
});

const refusal = (mutate: (value: ProviderFile) => unknown): string => {
  const value = { ...provider(), ...(mutate(provider()) as object) };
  try {
    generatePlugin(value as ProviderFile);
  } catch (error) {
    if (error instanceof GenerationRefusal) return error.message;
    throw error;
  }
  throw new Error("expected a refusal");
};

describe("FX05 generator", () => {
  it("refuses a credit tag the panel could never draw (F33/PH06)", () => {
    expect(refusal((value) => ({ licence: { ...value.licence, tag: "x".repeat(41) } }))).toContain("allows 40");
  });

  it("lets one kind state its own service purpose", () => {
    const value = provider();
    const plugin = generatePlugin({
      ...value,
      relay: { ...value.relay!, purposes: { sky: "ambientCG skies arrive as tone-mapped LDR JPEG: no true HDR." } },
    });
    const services = (plugin.manifest as { services: { id: string; purpose: string }[] }).services;
    expect(services.map((service) => [service.id, service.purpose])).toEqual([
      ["materials", "Search AmbientCG Materials and fetch what you choose to import."],
      ["skyboxes", "ambientCG skies arrive as tone-mapped LDR JPEG: no true HDR."],
    ]);
  });

  it("writes a keyed store's disclosure into the purpose the consent screen shows (PH15)", () => {
    const plugin = generatePlugin({
      ...provider(),
      key: { env: "PIXABAY_API_KEY", disclosure: "Searches use the relay operator's free Pixabay key.", tag: "operator's key" },
    });
    const services = (plugin.manifest as { services: { purpose: string }[] }).services;
    for (const service of services) {
      expect(service.purpose).toBe(
        "Search AmbientCG Materials and fetch what you choose to import. Searches use the relay operator's free Pixabay key.",
      );
      // The editor's cap, measured by FX08, still holds with the sentence appended.
      expect(service.purpose.length).toBeLessThanOrEqual(140);
    }
  });

  it("refuses a keyed store whose disclosure would overflow the purpose (PH15)", () => {
    const long = "Searches use the relay operator's own free key and the operator's quota is shared by every user of it now.";
    expect(refusal((value) => ({ key: { env: "PIXABAY_API_KEY", disclosure: long, tag: "operator's key" } }))).toContain(
      "characters together; the editor allows 140",
    );
  });

  it("refuses a key name that is not an environment variable (PH15)", () => {
    expect(refusal((value) => ({ key: { env: "pixabay-api-key", disclosure: "Keyed.", tag: "key" } }))).toContain(
      "must look like PIXABAY_API_KEY",
    );
    expect(refusal((value) => ({ key: { env: "PIXABAY_API_KEY", disclosure: "Keyed.", tag: "x".repeat(41) } }))).toContain(
      "allows 40",
    );
  });

  it("writes one service, panel and slot per declared kind", () => {
    const plugin = generatePlugin(provider());
    expect(Object.keys(plugin.files).sort()).toEqual([
      "panels/materials.json",
      "panels/skyboxes.json",
      "plugin.json",
      "services/materials.json",
      "services/skyboxes.json",
      "slots/materials.json",
      "slots/skyboxes.json",
    ]);
    const manifest = plugin.manifest as Record<string, any>;
    expect(manifest.manifestVersion).toBe(2);
    expect(manifest.id).toBe("morematerials.ambientcg");
    expect(manifest.tags).toEqual(["ui", "utility"]);
    expect(manifest.contributes).toEqual({ services: "services/", panels: "panels/", slots: "slots/" });
    expect(manifest.services).toEqual([
      {
        id: "materials",
        host: "ambientcg-materials.example.com",
        label: "AmbientCG Materials",
        purpose: "Search AmbientCG Materials and fetch what you choose to import.",
      },
      {
        id: "skyboxes",
        host: "ambientcg-skyboxes.example.com",
        label: "AmbientCG Materials",
        purpose: "Search AmbientCG Materials and fetch what you choose to import.",
      },
    ]);
    expect(manifest).not.toHaveProperty("settings");
    expect(manifest).not.toHaveProperty("entry");

    const service = JSON.parse(plugin.files["services/materials.json"]!);
    expect(service).toMatchObject({
      id: "materials",
      service: "materials",
      search: {
        path: "/v1/search",
        query: "q",
        page: { param: "page", size: 24 },
        resultPath: "assets",
      },
      // FX14: two declared sizes become a selector, so the path carries the choice and the sizes are declared.
      download: { path: "/v1/assets/{id}/material.jpg?size={size}", tileUnits: 4, sizes: ["1k", "2k"] },
    });
    expect(Object.keys(service.search.fields)).toEqual(["id", "title", "subtitle", "image", "tags", "tileUnits"]);

    const skyService = JSON.parse(plugin.files["services/skyboxes.json"]!);
    expect(skyService.download.path).toBe("/v1/assets/{id}/sky.jpg");

    const skyPanel = JSON.parse(plugin.files["panels/skyboxes.json"]!);
    expect(skyPanel.actions).toEqual([{ id: "import-skybox", label: "Import sky", action: "importSkybox" }]);
    expect(JSON.parse(plugin.files["slots/skyboxes.json"]!)).toEqual({
      id: "store",
      slot: "skyboxes",
      panel: "skyboxes",
      source: { label: "ambientCG", icon: "icons/icon.png" },
    });
  });

  it("writes an archive descriptor for a store that ships one zip (PH10)", () => {
    const service = JSON.parse(
      generatePlugin({
        ...provider(),
        materialArchive: { color: "_color_", maps: { normalMap: "_normal_opengl_" } },
      }).files["services/materials.json"]!,
    );
    expect(service.download).toEqual({
      path: "/v1/assets/{id}/set.zip?size={size}",
      tileUnits: 4,
      sizes: ["1k", "2k"],
      archive: { color: "_color_", maps: { normalMap: "_normal_opengl_" } },
    });
    // The two shapes are one answer each: an archive store has no per-map templates to fetch.
    expect(service.download).not.toHaveProperty("maps");
  });

  it("refuses an archive beside per-map templates, and an empty entry (PH10)", () => {
    expect(
      refusal(() => ({ materialArchive: { color: "_color_" }, materialMaps: ["normalMap"] })),
    ).toContain("either one image per map or one archive");
    expect(refusal(() => ({ materialArchive: { color: "   " } }))).toContain(
      "The archive's colour entry is missing",
    );
  });

  it("writes one download template per declared map, and refuses a channel it does not know", () => {
    const plugin = generatePlugin({ ...provider(), materialMaps: ["normalMap", "aoMap"] });
    const service = JSON.parse(plugin.files["services/materials.json"]!);
    // PH03: the same `{size}` choice as the colour map, one template per channel.
    expect(service.download.maps).toEqual({
      normalMap: "/v1/assets/{id}/map/normalMap?size={size}",
      aoMap: "/v1/assets/{id}/map/aoMap?size={size}",
    });
    // A sky has no maps, so its descriptor never carries them even when the provider is a material store too.
    expect(JSON.parse(plugin.files["services/skyboxes.json"]!).download).not.toHaveProperty("maps");
    // A provider that declares no maps produces exactly the descriptor it always did.
    expect(JSON.parse(generatePlugin(provider()).files["services/materials.json"]!).download).not.toHaveProperty("maps");
    expect((refusal((value) => ({ ...value, materialMaps: ["bumpMap"] } as any))) as string).toContain("A material map must be one of");
  });

  it("is deterministic: the same provider in, byte-identical files out", () => {
    expect(pluginListing(generatePlugin(provider()))).toBe(pluginListing(generatePlugin(provider())));
  });

  it("drops only what the editor would refuse, with a sentence", () => {
    expect(refusal(() => ({ id: "AmbientCG" }))).toContain("must look like");
    expect(refusal(() => ({ id: "penteract.materials" }))).toContain("reserved");
    expect(refusal(() => ({ kinds: [] }))).toContain("no kinds");
    expect(refusal(() => ({ kinds: ["decal"] }))).toContain("not an asset kind");
    expect(refusal(() => ({ relay: { host: "https://example.com/api", hosts: {} } }))).toContain("bare https host");
    // One deployment can serve both slots only under two names; one host cannot carry two panels.
    expect(refusal(() => ({ relay: { host: "one.example.com", hosts: { sky: "one.example.com" } } }))).toContain(
      "same relay host",
    );
    expect(refusal(() => ({ source: { label: "x".repeat(41) } }))).toContain("allows 40");
    expect(refusal(() => ({ tileUnits: 65 }))).toContain("number from 0.25 to 64");
    // U11: a store whose whole catalogue is one measured size may declare it as a decimal.
    expect(
      JSON.parse(generatePlugin({ ...provider(), tileUnits: 1.7 }).files["services/materials.json"]!).download.tileUnits,
    ).toBe(1.7);
    expect(
      refusal((value) => ({
        panels: { ...value.panels, material: { ...value.panels.material, filters: Array(5).fill({ id: "category", label: "Category", param: "category", choices: [] }) } },
      })),
    ).toContain("allows 4");
    expect(
      refusal((value) => ({
        panels: {
          ...value.panels,
          material: {
            ...value.panels.material,
            filters: [{ id: "category", label: "Category", param: "category", choices: Array(13).fill({ value: "Bricks", label: "Bricks" }) }],
          },
        },
      })),
    ).toContain("allows 12");
    expect(
      refusal((value) => ({
        panels: {
          ...value.panels,
          material: {
            ...value.panels.material,
            filters: [{ id: "colour", label: "Colour", param: "colour", choices: [{ value: "red", label: "Red" }] }],
          },
        },
      })),
    ).toContain("no entry under “facets”");
    expect(
      refusal((value) => ({ actions: { material: ["importMaterial", "runScript"] as any, sky: value.actions?.sky } })),
    ).toContain("not an editor action");
    expect(refusal((value) => ({ actions: { sky: ["importMaterial"], material: value.actions?.material } }))).toContain(
      "cannot offer “importMaterial”",
    );
    expect(refusal((value) => ({ panels: { sky: value.panels.sky } as any }))).toContain("no material panel");
  });
});
