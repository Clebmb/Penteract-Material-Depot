/**
 * PH18 — Pexels' relay without wrangler, beside the other seven.
 *
 * The bundle is built first, and the shim refuses to run one older than this store's sources. `PEXELS_API_KEY` is passed
 * through and **never** printed: a shim that echoes a key into a log is a leak in a harness.
 *
 *   npx esbuild providers/pexels/relay.ts --bundle --platform=neutral --format=esm \
 *     --outfile=.plugins/AmbientCG/.cache/relay/pexels-worker.mjs
 *   PEXELS_API_KEY=… RELAY_PORT=8811 MATERIAL_HOST=pexels-materials.fixture-plugins.com \
 *     node .plugins/AmbientCG/providers/pexels/dev.mjs
 */
import fs from "node:fs";
import path from "node:path";

const here = import.meta.dirname;
const bundle = path.join(here, "../../.cache/relay/pexels-worker.mjs");
const newest = Math.max(
  ...fs
    .readdirSync(here)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => fs.statSync(path.join(here, name)).mtimeMs),
);
if (!fs.existsSync(bundle)) {
  console.error("providers/pexels/dev.mjs: no bundle at .cache/relay/pexels-worker.mjs — build it first:");
  console.error(
    "  npx esbuild providers/pexels/relay.ts --bundle --platform=neutral --format=esm --outfile=.cache/relay/pexels-worker.mjs",
  );
  process.exit(1);
}
if (fs.statSync(bundle).mtimeMs < newest) {
  console.error(
    "providers/pexels/dev.mjs: the bundle is older than providers/pexels/*.ts, so it would answer with old code — rebuild it.",
  );
  process.exit(1);
}

const { createServer } = await import("node:http");
const { default: worker } = await import("../../.cache/relay/pexels-worker.mjs");

const port = Number(process.env.RELAY_PORT ?? "8811") || 8811;

createServer(async (request, response) => {
  const host = request.headers["x-relay-host"] ?? request.headers.host ?? `127.0.0.1:${port}`;
  const url = `http://${host}${request.url ?? "/"}`;
  try {
    const answer = await worker.fetch(new Request(url, { method: request.method, headers: request.headers }), {
      MATERIAL_HOST: process.env.MATERIAL_HOST,
      PER_MINUTE: process.env.PER_MINUTE,
      PEXELS_API_KEY: process.env.PEXELS_API_KEY,
    });
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  } catch (error) {
    response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Pexels relay on http://127.0.0.1:${port} — send a Host header naming the declared host`);
  // A sentence, never the value.
  console.log(
    process.env.PEXELS_API_KEY
      ? "Pexels API key: set (from PEXELS_API_KEY)"
      : "Pexels API key: NOT SET — every request will answer with a sentence naming PEXELS_API_KEY",
  );
});
