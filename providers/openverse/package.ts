/**
 * PH16 — Openverse's packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/openverse/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package-openverse.mjs
 *   node .cache/build/package-openverse.mjs [--out dist] [--host h]
 *
 * The packer is `framework/tooling/pack.ts`, shared by every store: a sixth store adds no packaging code.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { lensIcon } from "./icon.js";

packProvider({ providerDir: "providers/openverse", icon: lensIcon(256) });
