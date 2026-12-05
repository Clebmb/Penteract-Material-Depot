/**
 * PH11 — TextureCan's packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/texturecan/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package-texturecan.mjs
 *   node .cache/build/package-texturecan.mjs [--out dist] [--host h]
 *
 * The packer is `framework/tooling/pack.ts`, shared by every store: a third store adds no packaging code.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { tileIcon } from "./icon.js";

packProvider({ providerDir: "providers/texturecan", icon: tileIcon(256) });
