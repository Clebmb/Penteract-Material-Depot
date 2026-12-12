/**
 * PH13 — 3DTextures.me's relay without wrangler, beside the other four.
 *
 * `relay/dev.mjs` serves `.cache/relay/worker.mjs`, and five stores cannot share that file, so this shim serves this
 * store's own bundle — the same 30 lines of `node:http` glue as the others, which is the local harness's code rather
 * than a store's.
 *
 *   npx esbuild providers/3dtextures/relay.ts --bundle --platform=neutral --format=esm \
 *     --outfile=.plugins/AmbientCG/.cache/relay/3dtextures-worker.mjs
 *   RELAY_PORT=8807 MATERIAL_HOST=3dtextures-materials.fixture-plugins.com \
 *     node .plugins/AmbientCG/providers/3dtextures/dev.mjs
 */
import fs from "node:fs";
import path from "node:path";

// A shim answers with whatever the last build said, which makes a stale bundle invisible. A bundle older than this store's
// own sources stops the shim instead of lying through it.
const here = import.meta.dirname;
const bundle = path.join(here, "../../.cache/relay/3dtextures-worker.mjs");
const newest = Math.max(
  ...fs
    .readdirSync(here)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => fs.statSync(path.join(here, name)).mtimeMs),
);
if (!fs.existsSync(bundle)) {
  console.error("providers/3dtextures/dev.mjs: no bundle at .cache/relay/3dtextures-worker.mjs — build it first:");
  console.error(
    "  npx esbuild providers/3dtextures/relay.ts --bundle --platform=neutral --format=esm --outfile=.cache/relay/3dtextures-worker.mjs",
  );
  process.exit(1);
}
if (fs.statSync(bundle).mtimeMs < newest) {
  console.error(
    "providers/3dtextures/dev.mjs: the bundle is older than providers/3dtextures/*.ts, so it would answer with old code — rebuild it.",
  );
  process.exit(1);
}

const { createServer } = await import("node:http");
const { default: worker } = await import("../../.cache/relay/3dtextures-worker.mjs");

const port = Number(process.env.RELAY_PORT ?? "8807") || 8807;

createServer(async (request, response) => {
  const host = request.headers["x-relay-host"] ?? request.headers.host ?? `127.0.0.1:${port}`;
  const url = `http://${host}${request.url ?? "/"}`;
  try {
    const answer = await worker.fetch(new Request(url, { method: request.method, headers: request.headers }), {
      MATERIAL_HOST: process.env.MATERIAL_HOST,
      PER_MINUTE: process.env.PER_MINUTE,
    });
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  } catch (error) {
    response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`3DTextures.me relay on http://127.0.0.1:${port} — send a Host header naming the declared host`);
});
