/**
 * FX05 acceptance, without a browser: the generated package is read back by the **editor's own** readers.
 *
 * This is stronger than eyeballing the JSON — it is the same code path an install takes when it validates
 * `plugin.json`, `services/*`, `panels/*` and `slots/*`. A generated field the editor would refuse fails here.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { generatePlugin, type ProviderFile } from "../src/generate.js";

/**
 * These four readers belong to the **editor**, so this suite runs only where the editor is above the checkout. In the
 * plugin's own clone (where `src/` belongs to Penteract's editor checkout rather than this repository) it skips with a reason instead of failing on an import
 * that was never there — the same rule `tooling/chain.mjs` follows for its install step.
 */
const EDITOR = path.resolve(import.meta.dirname, "../../../../src/plugins");
const hasEditor = existsSync(path.join(EDITOR, "manifest.ts"));
const readers = hasEditor
  ? {
      manifest: await import("../../../../src/plugins/manifest"),
      services: await import("../../../../src/plugins/services"),
      panels: await import("../../../../src/plugins/panels"),
      slots: await import("../../../../src/plugins/slots"),
    }
  : null;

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

describe.skipIf(!readers)("FX05 generated package accepted by the editor's readers", () => {
  // In `beforeAll`: a skipped suite still runs its body while collecting, and the readers are what it would need.
  let plugin!: ReturnType<typeof generatePlugin>;
  let parsed!: ReturnType<NonNullable<typeof readers>["manifest"]["parsePluginManifest"]>;
  let manifest!: typeof parsed.manifest;
  beforeAll(() => {
    plugin = generatePlugin(provider);
    parsed = readers!.manifest.parsePluginManifest(JSON.parse(plugin.files["plugin.json"]!));
    manifest = parsed.manifest;
  });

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
      const read = readers!.services.readPluginServiceDescriptor(JSON.parse(plugin.files[path]!), path, manifest);
      expect(read.ok, read.ok ? "" : read.message).toBe(true);
    }
  });

  it("accepts every generated panel and slot", () => {
    for (const path of ["panels/materials.json", "panels/skyboxes.json"]) {
      const read = readers!.panels.readPluginPanelDescriptor(JSON.parse(plugin.files[path]!), path, manifest);
      expect(read.ok, read.ok ? "" : read.message).toBe(true);
    }
    for (const path of ["slots/materials.json", "slots/skyboxes.json"]) {
      const read = readers!.slots.readPluginSlotDescriptor(JSON.parse(plugin.files[path]!), path, manifest);
      expect(read.ok, read.ok ? "" : read.message).toBe(true);
    }
    const sky = readers!.panels.readPluginPanelDescriptor(JSON.parse(plugin.files["panels/skyboxes.json"]!), "panels/skyboxes.json", manifest);
    expect(sky.ok && sky.panel.actions.map((action) => action.action)).toEqual(["importSkybox"]);
  });
});
