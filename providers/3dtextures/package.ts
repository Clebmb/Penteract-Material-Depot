/**
 * PH13 — 3DTextures.me's packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/3dtextures/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package-3dtextures.mjs
 *   node .cache/build/package-3dtextures.mjs [--out dist] [--host h]
 *
 * The packer is `framework/tooling/pack.ts`, shared by every store: a fifth store adds no packaging code.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { stampIcon } from "./icon.js";

packProvider({ providerDir: "providers/3dtextures", icon: stampIcon(256) });
