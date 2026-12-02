/**
 * FX08 — ambientCG's packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/ambientcg/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package.mjs
 *   node .cache/build/package.mjs [--out dist] [--host h] [--sky-host h]
 *
 * FX12 moved the body to `framework/src/pack.ts`: packing has nothing to do with a store's vocabulary, and the second
 * provider must not copy it.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { materialSwatchIcon } from "./icon.js";

packProvider({ providerDir: "providers/ambientcg", icon: materialSwatchIcon(256) });
