/**
 * FX12 — Poly Haven's packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/polyhaven/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package-polyhaven.mjs
 *   node .cache/build/package-polyhaven.mjs [--out dist] [--host h]
 *
 * The packer is `framework/src/pack.ts`, shared with ambientCG: a second store adds no packaging code.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { horizonIcon } from "./icon.js";

packProvider({ providerDir: "providers/polyhaven", icon: horizonIcon(256) });
