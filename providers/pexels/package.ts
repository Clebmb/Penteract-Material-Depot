/**
 * PH18 — Pexels' packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/pexels/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package-pexels.mjs
 *   node .cache/build/package-pexels.mjs [--out dist] [--host h]
 *
 * The packer is `framework/tooling/pack.ts`, shared by every store: an eighth store adds no packaging code. The `key` block
 * in `provider.json` is what makes the consent sentence name whose key it uses.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { cameraIcon } from "./icon.js";

packProvider({ providerDir: "providers/pexels", icon: cameraIcon(256) });
