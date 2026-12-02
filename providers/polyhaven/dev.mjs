/**
 * FX12 — Poly Haven's relay without wrangler, beside ambientCG's.
 *
 * `relay/dev.mjs` serves the bundle at `.cache/relay/worker.mjs`, the name both stores' builds use. Two shims cannot share
 * that file, so this one serves this store's own bundle: `relay/dev.mjs` unchanged, a different file — a copy of 30 lines
 * of `node:http` glue, which is not a store's code but the local harness's.
 *
 *   npx esbuild providers/polyhaven/relay.ts --bundle --platform=neutral --format=esm \
 *     --outfile=.plugins/AmbientCG/.cache/relay/poly-worker.mjs
 *   RELAY_PORT=8803 MATERIAL_HOST=polyhaven-materials.example.com \
 *     node .plugins/AmbientCG/providers/polyhaven/dev.mjs
 */
import fs from "node:fs";
import path from "node:path";

// This shim serves a bundle built earlier, which makes a stale bundle invisible: the relay answers with whatever the last
// build said. It cost a wrong number once (`/v1/health` reported 873 textures after the store had 874), so a bundle older
// than this store's own sources now stops the shim instead of lying through it.
const here = import.meta.dirname;
const bundle = path.join(here, "../../.cache/relay/poly-worker.mjs");
const newest = Math.max(
  ...fs
    .readdirSync(here)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => fs.statSync(path.join(here, name)).mtimeMs),
);
if (!fs.existsSync(bundle)) {
  console.error("providers/polyhaven/dev.mjs: no bundle at .cache/relay/poly-worker.mjs — build it first:");
  console.error("  npx esbuild providers/polyhaven/relay.ts --bundle --platform=neutral --format=esm --outfile=.cache/relay/poly-worker.mjs");
  process.exit(1);
}
if (fs.statSync(bundle).mtimeMs < newest) {
  console.error("providers/polyhaven/dev.mjs: the bundle is older than providers/polyhaven/*.ts, so it would answer with old code — rebuild it:");
  console.error("  npx esbuild providers/polyhaven/relay.ts --bundle --platform=neutral --format=esm --outfile=.cache/relay/poly-worker.mjs");
  process.exit(1);
}

const { createServer } = await import("node:http");
const { default: worker } = await import("../../.cache/relay/poly-worker.mjs");

const port = Number(process.env.RELAY_PORT ?? "8803") || 8803;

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
  console.log(`Poly Haven relay on http://127.0.0.1:${port} — send a Host header naming the declared host`);
});
