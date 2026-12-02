/**
 * FX12 — `provider.json` → a folder and an archive, for any store.
 *
 * This began life inside `providers/ambientcg/package.ts`. The second store proved the leak: packaging a plugin has
 * nothing to do with a store's vocabulary, and copying 120 lines into `providers/polyhaven/` would have made the
 * framework a fiction (ROADMAP G14). So the body moved here and each provider keeps a nine-line entry point.
 *
 * The archive is packed by the editor's own `packagePlugin`, not by a second zip writer: the thing that is tested is the
 * thing that ships. The builder then reads its own bytes back with `readPluginPackage` and prints the manifest, the
 * declared hosts, the slots and the SHA-256.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { PLUGIN_PACKAGE_SUFFIX, packagePlugin, pluginImageSize, readPluginPackage } from "../../../../src/plugins/package.js";
import { generatePlugin, type ProviderFile, type ProviderPanel } from "../src/generate.js";

export interface PackOptions {
  /** The provider's folder, relative to the build root: `providers/ambientcg`. */
  readonly providerDir: string;
  /** The plugin icon, already PNG bytes. */
  readonly icon: Uint8Array;
  /** Where the icon goes inside the archive. Defaults to `icons/icon.png`. */
  readonly iconPath?: string;
}

export interface PackResult {
  readonly archive: string;
  readonly bytes: number;
  readonly sha256: string;
}

const argument = (name: string, fallback: string): string => {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1]! : fallback;
};

/**
 * Packs the provider named by `options.providerDir`.
 *
 * Run from `.plugins/AmbientCG` (the folder holding `providers/`):
 *
 *   npx esbuild providers/<id>/package.ts --bundle --platform=node --format=esm --outfile=.cache/build/package.mjs
 *   node .cache/build/package.mjs [--out dist] [--host h] [--sky-host h]
 */
export function packProvider(options: PackOptions): PackResult {
  const ROOT = process.cwd();
  const providerFile = join(ROOT, options.providerDir, "provider.json");
  if (!existsSync(providerFile)) {
    console.error(`Run the package builder from .plugins/AmbientCG with ${options.providerDir}/provider.json present, not from ${ROOT}.`);
    process.exit(1);
  }

  const outArgument = argument("--out", "dist");
  const OUT = isAbsolute(outArgument) ? outArgument : join(ROOT, outArgument);
  const FOLDER = join(ROOT, "package");
  const ICON_PATH = options.iconPath ?? "icons/icon.png";
  // The editor refuses `localhost`, `test`, `invalid`, `home.arpa` and every `*.example` host, so a manifest can only be
  // packaged for a public name. The real one is a deployment decision (FX07's open bullet); `--host`/`--sky-host` let a
  // build state it, and the default says so instead of pretending.
  const HOST = argument("--host", "");
  const SKY_HOST = argument("--sky-host", HOST);

  const declared = JSON.parse(readFileSync(providerFile, "utf8")) as ProviderFile;
  const provider: ProviderFile = HOST
    ? { ...declared, relay: { ...declared.relay, host: HOST, hosts: { ...declared.relay.hosts, sky: SKY_HOST } } }
    : declared;
  const generated = generatePlugin(provider);
  const files: Record<string, Uint8Array | string> = { ...generated.files, [ICON_PATH]: options.icon };

  // A folder as well as an archive: the tree is what an author diffs, the archive is what an editor installs.
  rmSync(FOLDER, { recursive: true, force: true });
  for (const [path, value] of Object.entries(files)) {
    const file = join(FOLDER, path);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, value);
  }

  // `packagePlugin` writes the manifest itself and refuses `plugin.json` as content, so the archive carries the one it
  // serialised from `generated.manifest`. The folder keeps the file, because that is what an author reads and diffs.
  const { "plugin.json": _manifest, ...content } = files;
  const built = packagePlugin({ manifest: generated.manifest, files: content });
  if (!built.ok) {
    for (const problem of built.problems) console.error(`REFUSED ${problem.code}: ${problem.message}`);
    process.exit(1);
  }

  mkdirSync(OUT, { recursive: true });
  const name = `${String(generated.manifest["id"])}-${String(generated.manifest["version"])}${PLUGIN_PACKAGE_SUFFIX}`;
  const archive = join(OUT, name);
  writeFileSync(archive, built.bytes);

  const readBack = readPluginPackage(new Uint8Array(readFileSync(archive)));
  const shape = pluginImageSize(options.icon);
  const manifest = built.contents.manifest;
  const panels = Object.values(provider.panels) as readonly ProviderPanel[];

  console.log(
    `PACKAGE archive=${archive} bytes=${built.bytes.length} sha256=${built.contents.sha256} files=${built.contents.report.length}`,
  );
  console.log(
    `PACKAGE manifest id=${manifest.id} version=${manifest.version} tags=${manifest.tags.join(",")} ` +
      `services=${manifest.services.length} contributes=${Object.keys(manifest.contributes).join(",")}`,
  );
  for (const service of manifest.services) console.log(`PACKAGE service ${service.id} host=${service.host}`);
  for (const file of built.contents.report) console.log(`PACKAGE file ${file.path} role=${file.role} bytes=${file.bytes}`);
  for (const panel of panels)
    console.log(
      `PACKAGE panel ${panel.title}: filters=${(panel.filters ?? []).length} ` +
        `choices=${(panel.filters ?? []).map((filter) => filter.choices.length).join("/")}`,
    );
  console.log(`PACKAGE icon ${shape ? `${shape.width}x${shape.height}` : "unreadable"} bytes=${options.icon.length}`);
  console.log(
    `PACKAGE read ${readBack.ok ? "ok" : "FAILED"} problems=${readBack.ok ? 0 : readBack.problems.length} ` +
      `warnings=${built.contents.warnings.length}`,
  );
  for (const warning of built.contents.warnings) console.log(`PACKAGE warning ${warning}`);
  if (!readBack.ok) {
    for (const problem of readBack.problems) console.error(`PACKAGE problem ${problem.code}: ${problem.message}`);
    process.exit(1);
  }

  return { archive, bytes: built.bytes.length, sha256: built.contents.sha256 };
}
