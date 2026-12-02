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
    expect(Object.keys(service.search.fields)).toEqual(["id", "title", "subtitle", "image", "tags"]);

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
    expect(refusal(() => ({ tileUnits: 65 }))).toContain("whole number from 1 to 64");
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
