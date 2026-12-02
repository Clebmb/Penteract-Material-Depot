/**
 * FX05 acceptance, without a browser: the generated package is read back by the **editor's own** readers.
 *
 * This is stronger than eyeballing the JSON — it is the same code path an install takes when it validates
 * `plugin.json`, `services/*`, `panels/*` and `slots/*`. A generated field the editor would refuse fails here.
 */
import { describe, expect, it } from "vitest";
import { parsePluginManifest } from "../../../../src/plugins/manifest";
import { readPluginServiceDescriptor } from "../../../../src/plugins/services";
import { readPluginPanelDescriptor } from "../../../../src/plugins/panels";
import { readPluginSlotDescriptor } from "../../../../src/plugins/slots";
import { generatePlugin, type ProviderFile } from "../src/generate.js";

const provider: ProviderFile = {
  id: "morematerials.ambientcg",
  label: "AmbientCG Materials",
  homepage: "https://ambientcg.com",
  licence: { id: "CC0-1.0", url: "https://docs.ambientcg.com/license", credit: "Created using assets from ambientCG.com, CC0 1.0." },
  source: { label: "ambientCG", icon: "icons/icon.png" },
  kinds: ["material", "sky"],
  facets: { category: [{ neutral: "bricks", value: "Bricks" }] },
  sizes: ["1k", "2k"],
  relay: { host: "ambientcg-materials.example.com", hosts: { sky: "ambientcg-skyboxes.example.com" } },
  panels: {
    material: {
      title: "AmbientCG materials",
      search: { label: "Search materials", placeholder: "bricks, rock…" },
      filters: [
        {
          id: "category",
          label: "Category",
          param: "category",
          choices: [
            { value: "Bricks", label: "Bricks" },
            { value: "Rock", label: "Rock" },
          ],
        },
      ],
    },
    sky: { title: "AmbientCG skyboxes", search: { label: "Search skies" } },
  },
};

describe("FX05 generated package accepted by the editor's readers", () => {
  const plugin = generatePlugin(provider);
  const parsed = parsePluginManifest(JSON.parse(plugin.files["plugin.json"]!));
  const manifest = parsed.manifest;

  it("parses as a v2 manifest with two declared services and no executable entry", () => {
    expect(parsed.warnings).toEqual([]);
    expect(manifest.manifestVersion).toBe(2);
    expect(manifest.tags).toEqual(["ui", "utility"]);
    expect(manifest.contributes).toEqual({ services: "services/", panels: "panels/", slots: "slots/" });
    expect(manifest.services.map((service) => [service.id, service.host])).toEqual([
      ["materials", "ambientcg-materials.example.com"],
      ["skyboxes", "ambientcg-skyboxes.example.com"],
    ]);
  });

  it("accepts every generated service descriptor", () => {
    for (const path of ["services/materials.json", "services/skyboxes.json"]) {
      const read = readPluginServiceDescriptor(JSON.parse(plugin.files[path]!), path, manifest);
      expect(read.ok, read.ok ? "" : read.message).toBe(true);
    }
  });

  it("accepts every generated panel and slot", () => {
    for (const path of ["panels/materials.json", "panels/skyboxes.json"]) {
      const read = readPluginPanelDescriptor(JSON.parse(plugin.files[path]!), path, manifest);
      expect(read.ok, read.ok ? "" : read.message).toBe(true);
    }
    for (const path of ["slots/materials.json", "slots/skyboxes.json"]) {
      const read = readPluginSlotDescriptor(JSON.parse(plugin.files[path]!), path, manifest);
      expect(read.ok, read.ok ? "" : read.message).toBe(true);
    }
    const sky = readPluginPanelDescriptor(JSON.parse(plugin.files["panels/skyboxes.json"]!), "panels/skyboxes.json", manifest);
    expect(sky.ok && sky.panel.actions.map((action) => action.action)).toEqual(["importSkybox"]);
  });
});
