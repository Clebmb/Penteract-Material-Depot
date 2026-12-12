/**
 * PH17 — Pixabay's packaging entry point.
 *
 * Run from `.plugins/AmbientCG`:
 *
 *   npx esbuild providers/pixabay/package.ts --bundle --platform=node --format=esm \
 *     --outfile=.cache/build/package-pixabay.mjs
 *   node .cache/build/package-pixabay.mjs [--out dist] [--host h]
 *
 * The packer is `framework/tooling/pack.ts`, shared by every store: a seventh store adds no packaging code. The `key`
 * block in `provider.json` is what makes this the first archive whose consent sentence names whose key it uses.
 */
import { packProvider } from "../../framework/tooling/pack.js";
import { frameIcon } from "./icon.js";

packProvider({ providerDir: "providers/pixabay", icon: frameIcon(256) });
