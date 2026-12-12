/**
 * PH12 — cgbookcase's packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/cgbookcase/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package-cgbookcase.mjs
 *   node .cache/build/package-cgbookcase.mjs [--out dist] [--host h]
 *
 * The packer is `framework/tooling/pack.ts`, shared by every store: a fourth store adds no packaging code.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { tileIcon } from "./icon.js";

packProvider({ providerDir: "providers/cgbookcase", icon: tileIcon(256) });
