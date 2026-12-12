/**
 * FX16: the closing chain, runnable here and in CI.
 *
 *   1. the contract suite     — vitest over framework, adapters, generator and relay
 *   2. fixture drift          — every committed fixture against tooling/fixtures.lock.json
 *   3. pack                   — every store's archive, through the editor's own packager, with the fixture hosts
 *   4. install-test           — the archive installed into the real editor (`tests/ambientcg-plugin.spec.ts`)
 *
 * "Green" means the archive this chain produced is the archive the editor installed: step 3 writes where step 4 reads,
 * and step 4 fails if the archive is not there. The catalogue refresh is a fifth, separate job in CI
 * (`.github/workflows/ci.yml`), because it talks to the stores and everything here must pass without the network.
 *
 *   node tooling/chain.mjs              # all four steps
 *   node tooling/chain.mjs --skip-e2e   # steps 1–3, no browser
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const PLUGIN = path.resolve(import.meta.dirname, "..");

/**
 * The install-test needs the editor, and the editor is not in this repository: the Playwright specs live in the host tree
 * and `.plugins/` is ignored there. So the editor root is *discovered* — the nearest ancestor holding
 * `tests/ambientcg-plugin.spec.ts` — and step 4 skips with a reason when there is none, instead of failing a checkout that
 * was never able to run it. This is the difference between the two places this script runs: locally inside the editor,
 * and in CI from the plugin's own repository.
 */
const findEditor = (from) => {
  let at = from;
  for (let up = 0; up < 6; up += 1) {
    if (fs.existsSync(path.join(at, "tests/ambientcg-plugin.spec.ts"))) return at;
    const parent = path.dirname(at);
    if (parent === at) break;
    at = parent;
  }
  return null;
};
const REPO = findEditor(PLUGIN);
const OUT = path.join(PLUGIN, ".cache", "chain");
const skipE2E = process.argv.includes("--skip-e2e");
const AMBIENT = "morematerials.ambientcg";
const POLY = "morematerials.polyhaven";
const TEXTURE = "morematerials.texturecan";
const CGBOOK = "morematerials.cgbookcase";
const THREED = "morematerials.3dtextures";
const OPENVERSE = "morematerials.openverse";
const PIXABAY = "morematerials.pixabay";
const PEXELS = "morematerials.pexels";
const AMBIENT_HOST = "ambientcg-materials.fixture-plugins.com";
const AMBIENT_SKY = "ambientcg-skyboxes.fixture-plugins.com";
const POLY_HOST = "polyhaven-materials.fixture-plugins.com";
const TEXTURE_HOST = "texturecan-materials.fixture-plugins.com";
const CGBOOK_HOST = "cgbookcase-materials.fixture-plugins.com";
const THREED_HOST = "3dtextures-materials.fixture-plugins.com";
const OPENVERSE_HOST = "openverse-materials.fixture-plugins.com";
const PIXABAY_HOST = "pixabay-materials.fixture-plugins.com";
const PEXELS_HOST = "pexels-materials.fixture-plugins.com";

const started = Date.now();
const step = (index, title) => console.log(`\n[${index}/4] ${title}`);

const run = (label, command, cwd, extraEnv = {}) => {
  console.log(`  $ ${command}`);
  const done = spawnSync(command, {
    cwd,
    shell: true,
    stdio: "inherit",
    env: { ...process.env, CI: "1", ...extraEnv },
  });
  if (done.status !== 0) {
    console.error(`\n${label} failed with exit ${done.status ?? "unknown"}.`);
    process.exit(done.status ?? 1);
  }
};

step(1, "the contract suite");
run("the contract suite", "npx vitest run --root .", PLUGIN);

step(2, "fixture drift");
run("fixture drift", "node tooling/fixture-digests.mjs", PLUGIN);

if (!REPO) {
  // Packing is not ours to do: `framework/tooling/pack.ts` calls the **editor's** `packagePlugin`, deliberately, so the
  // archive is built by the thing that will install it. Without an editor there is nothing to pack with, and inventing a
  // second zip writer here would test something that never ships.
  console.log("\n[3/4] pack skipped: no editor checkout above this directory.");
  console.log("      packing is the editor's own packager; run this from Penteract for the full chain.");
  console.log("[4/4] install-test skipped: same reason.\n");
  console.log(`chain: 2 of 4 steps ran in ${Math.round((Date.now() - started) / 1000)} s — steps 3–4 need the editor.`);
  process.exit(0);
}

step(3, "pack every archive");
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(PLUGIN, ".cache/build"), { recursive: true });
const bundles = [
  ["providers/ambientcg/package.ts", ".cache/build/chain-ambient.mjs"],
  ["providers/polyhaven/package.ts", ".cache/build/chain-poly.mjs"],
  ["providers/texturecan/package.ts", ".cache/build/chain-texturecan.mjs"],
  ["providers/cgbookcase/package.ts", ".cache/build/chain-cgbookcase.mjs"],
  ["providers/3dtextures/package.ts", ".cache/build/chain-3dtextures.mjs"],
  ["providers/openverse/package.ts", ".cache/build/chain-openverse.mjs"],
  ["providers/pixabay/package.ts", ".cache/build/chain-pixabay.mjs"],
  ["providers/pexels/package.ts", ".cache/build/chain-pexels.mjs"],
];
for (const [entry, outfile] of bundles) {
  await build({
    entryPoints: [path.join(PLUGIN, entry)],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: path.join(PLUGIN, outfile),
    logLevel: "silent",
  });
}
run(
  "ambientCG pack",
  `node .cache/build/chain-ambient.mjs --host ${AMBIENT_HOST} --sky-host ${AMBIENT_SKY} --out "${OUT}"`,
  PLUGIN,
);
run("Poly Haven pack", `node .cache/build/chain-poly.mjs --host ${POLY_HOST} --out "${OUT}"`, PLUGIN);
run("TextureCan pack", `node .cache/build/chain-texturecan.mjs --host ${TEXTURE_HOST} --out "${OUT}"`, PLUGIN);
run("cgbookcase pack", `node .cache/build/chain-cgbookcase.mjs --host ${CGBOOK_HOST} --out "${OUT}"`, PLUGIN);
run("3DTextures.me pack", `node .cache/build/chain-3dtextures.mjs --host ${THREED_HOST} --out "${OUT}"`, PLUGIN);
run("Openverse pack", `node .cache/build/chain-openverse.mjs --host ${OPENVERSE_HOST} --out "${OUT}"`, PLUGIN);
run("Pixabay pack", `node .cache/build/chain-pixabay.mjs --host ${PIXABAY_HOST} --out "${OUT}"`, PLUGIN);
run("Pexels pack", `node .cache/build/chain-pexels.mjs --host ${PEXELS_HOST} --out "${OUT}"`, PLUGIN);
for (const archive of [
  `${AMBIENT}-0.2.0.penteract-plugin.zip`,
  `${POLY}-0.2.0.penteract-plugin.zip`,
  `${TEXTURE}-0.2.0.penteract-plugin.zip`,
  `${CGBOOK}-0.2.0.penteract-plugin.zip`,
  `${THREED}-0.2.0.penteract-plugin.zip`,
  `${OPENVERSE}-0.2.0.penteract-plugin.zip`,
  `${PIXABAY}-0.2.0.penteract-plugin.zip`,
  `${PEXELS}-0.2.0.penteract-plugin.zip`,
]) {
  const file = path.join(OUT, archive);
  const size = fs.existsSync(file) ? fs.statSync(file).size : 0;
  if (!size) {
    console.error(`\npack failed: no archive at ${file}`);
    process.exit(1);
  }
  console.log(`  packed ${archive} — ${size} bytes`);
}
// The sizes and digests `docs/EVIDENCE.md` quotes are facts about this build output, so they are checked here rather than
// remembered: one of them (12,939 B → 12,996 B) had already gone stale before anything noticed.
run("archive digests", "node tooling/archive-digests.mjs", PLUGIN);

if (skipE2E || !REPO) {
  const why = skipE2E ? "--skip-e2e" : "no editor checkout above this directory (standalone plugin repo)";
  console.log(`\n[4/4] install-test skipped: ${why}.`);
  console.log("      the archives are in .cache/chain/; in the editor, run `node .plugins/AmbientCG/tooling/chain.mjs`.");
  process.exit(0);
}

step(4, "install-test the archive in the real editor");
// The spec honours PLUGIN_ARCHIVE, so it installs the file step 3 wrote rather than packing a second one.
const packedForTest = path.join(OUT, `${AMBIENT}-0.2.0.penteract-plugin.zip`);
run(
  "install-test",
  `npx playwright test tests/ambientcg-plugin.spec.ts --reporter=line`,
  REPO,
  { PLUGIN_ARCHIVE: path.relative(REPO, packedForTest) },
);

console.log(`\nchain: 4 of 4 steps passed in ${Math.round((Date.now() - started) / 1000)} s`);
