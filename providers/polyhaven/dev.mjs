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
import { createServer } from "node:http";
import worker from "../../.cache/relay/poly-worker.mjs";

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
