/**
 * FX08 — the package, checked by the editor's own packager and reader.
 *
 * `packagePlugin` runs the real `checkPluginManifest` and the real icon/screenshot inspection, and `readPluginPackage`
 * is the reader an install uses, so this suite is the install decision without a browser. FX08's three findings came
 * from exactly this: `.example` hosts are refused, a purpose may not exceed 140 characters, and `plugin.json` may not
 * be supplied as content because the packager writes it.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { generatePlugin, type ProviderFile } from "../../framework/src/generate.js";
import { materialSwatchIcon } from "./icon.js";

/**
 * The packager and reader here are the **editor's**, so this suite runs only where the editor is above the checkout;
 * in the plugin's own repository it skips with a reason (`tooling/chain.mjs`'s install step follows the same rule).
 */
const EDITOR = path.resolve(import.meta.dirname, "../../../../src/plugins");
const editor = existsSync(path.join(EDITOR, "package.ts")) ? await import("../../../../src/plugins/package") : null;

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as T;

const provider = read<ProviderFile>("./provider.json");
const HOSTS: ProviderFile["relay"] = {
  host: "ambientcg-materials.fixture-plugins.com",
  hosts: { sky: "ambientcg-skyboxes.fixture-plugins.com" },
  label: provider.relay.label,
  purpose: provider.relay.purpose,
};

/** A public host, because the editor refuses the `.example` placeholder the provider file ships with. */
const installable: ProviderFile = { ...provider, relay: { ...provider.relay, ...HOSTS } };

const pack = (file: ProviderFile) => {
  const generated = generatePlugin(file);
  const icon = materialSwatchIcon(256);
  // `plugin.json` is the packager's to write; handing it in is refused, which the builder handles the same way.
  const { "plugin.json": _manifest, ...content } = generated.files;
  const built = editor!.packagePlugin({
    manifest: generated.manifest,
    files: { ...content, "icons/icon.png": icon },
  });
  return { generated, icon, built };
};

describe.skipIf(!editor)("FX08 the ambientCG package", () => {
  // Packing lives in `beforeAll`, not in the body: a skipped suite still executes its body while collecting, and there
  // the editor's packager is exactly what is missing.
  let built!: ReturnType<typeof pack>["built"];
  let generated!: ReturnType<typeof pack>["generated"];
  let icon!: ReturnType<typeof pack>["icon"];
  beforeAll(() => {
    ({ built, generated, icon } = pack(installable));
  });

  it("packs and reads back with no problems", () => {
    expect(built.ok, built.ok ? "" : built.problems.map((problem) => problem.message).join("\n")).toBe(true);
    if (!built.ok) return;
    expect(built.contents.sha256).toMatch(/^[0-9a-f]{64}$/);
    const back = editor!.readPluginPackage(built.bytes);
    expect(back.ok, back.ok ? "" : back.problems.map((problem) => problem.message).join("\n")).toBe(true);
    if (!back.ok) return;
    expect(back.contents.manifest.id).toBe(provider.id);
    const paths = back.contents.report.map((file) => file.path).sort();
    expect(paths).toEqual([
      "NOTICE.txt",
      "icons/icon.png",
      "panels/materials.json",
      "panels/skyboxes.json",
      "plugin.json",
      "services/materials.json",
      "services/skyboxes.json",
      "slots/materials.json",
      "slots/skyboxes.json",
    ]);
  });

  it("declares what the manifest should and nothing it should not", () => {
    const manifest = generated.manifest as Record<string, unknown>;
    expect(manifest["manifestVersion"]).toBe(2);
    expect(manifest["tags"]).toEqual(["ui", "utility"]);
    expect(manifest["contributes"]).toEqual({ services: "services/", panels: "panels/", slots: "slots/" });
    expect(manifest["settings"]).toBeUndefined();
    expect(manifest["entry"]).toBeUndefined();
    const services = manifest["services"] as readonly { id: string; host: string; purpose: string }[];
    expect(services.map((service) => service.host)).toEqual(["ambientcg-materials.fixture-plugins.com", "ambientcg-skyboxes.fixture-plugins.com"]);
    for (const service of services) {
      expect(service.purpose.length).toBeGreaterThan(0);
      expect(service.purpose.length).toBeLessThanOrEqual(140);
      expect(service.purpose).not.toMatch(/[<>]/);
    }
  });

  it("ships an icon the editor accepts", () => {
    const shape = editor!.pluginImageSize(icon);
    expect(shape).toEqual({ format: "png", width: 256, height: 256 });
    expect(icon.length).toBeLessThanOrEqual(editor!.PLUGIN_ICON_BYTES);
    expect([...icon.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it("keeps every panel inside the editor's filter and choice limits", () => {
    const panels = (Object.keys(generated.files) as string[])
      .filter((path) => path.startsWith("panels/"))
      .map((path) => JSON.parse(generated.files[path]!) as { id: string; filters: readonly { id: string; param: string; choices: readonly { value: string }[] }[] });
    expect(panels.map((panel) => panel.id).sort()).toEqual(["materials", "skyboxes"]);
    for (const panel of panels) {
      expect(panel.filters.length).toBeLessThanOrEqual(4);
      for (const filter of panel.filters) {
        expect(filter.choices.length).toBeLessThanOrEqual(12);
        expect(new Set(filter.choices.map((choice) => choice.value)).size).toBe(filter.choices.length);
        expect(filter.param).toMatch(/^[a-z][a-z0-9-]*$/);
        // Every filter names a facet that exists, which is what `generate.ts` refused to generate otherwise.
        expect(Object.keys(provider.facets ?? {})).toContain(filter.id);
      }
    }
    const materials = panels.find((panel) => panel.id === "materials");
    const skyboxes = panels.find((panel) => panel.id === "skyboxes");
    expect(materials?.filters.map((filter) => filter.id)).toEqual(["category", "maps", "sort"]);
    expect(skyboxes?.filters.map((filter) => filter.id)).toEqual(["category", "sort"]);
    expect(skyboxes?.filters[0]?.choices.length).toBe(8);
  });

  it("offers only facet values the catalogues can actually answer", () => {
    const facets = provider.facets ?? {};
    const values = (id: string): Set<string> => new Set((facets[id] ?? []).map((entry) => entry.value));
    const material = read<{ assets: readonly { category: string; maps: readonly string[] }[] }>("../../catalogue/material.json");
    const sky = read<{ assets: readonly { category: string }[] }>("../../catalogue/sky.json");

    // The store has 95 material categories and the panel curates 12 of them, so the facet is a selection: every value
    // it offers must exist in the catalogue, and the selection must be a real share of it rather than a rounding error.
    const categories = values("category");
    const materialCategories = new Map<string, number>();
    for (const asset of material.assets) materialCategories.set(asset.category, (materialCategories.get(asset.category) ?? 0) + 1);
    const curated = [...categories].filter((value) => !value.endsWith("HDRI"));
    expect(curated.length).toBe(12);
    for (const value of curated) expect(materialCategories.has(value)).toBe(true);
    // Measured 2026-12-01: the 12 curated categories hold 1,192 of 2,047 assets (58%). The rest are in the other 83
    // categories and are still reachable by text query; the suite guards the share rather than pretending it is all.
    const covered = curated.reduce((total, value) => total + (materialCategories.get(value) ?? 0), 0);
    expect(covered).toBeGreaterThan(material.assets.length * 0.5);
    const skyCategories = new Set(sky.assets.map((asset) => asset.category));
    expect(new Set([...categories].filter((value) => value.endsWith("HDRI")))).toEqual(skyCategories);

    // The `maps` facet lists what a panel filters on; `color` is on every material and `scattering` on three, so
    // neither is a filter a person would use, and the suite says so rather than leaving them to drift.
    const maps = values("maps");
    const used = new Set(material.assets.flatMap((asset) => asset.maps));
    expect([...used].filter((map) => !maps.has(map)).sort()).toEqual(["color", "scattering"]);
    for (const map of maps) expect(used.has(map)).toBe(true);
  });

  it("refuses a reserved host, which is why the build takes one on the command line", () => {
    const reserved = pack(provider);
    expect(reserved.built.ok).toBe(false);
    if (reserved.built.ok) return;
    expect(reserved.built.problems[0]?.message).toContain("private or reserved name");
    expect(reserved.built.problems[0]?.message).toContain("ambientcg-materials.penteract.example");
  });
});
