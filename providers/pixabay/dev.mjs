/**
 * PH17 — Pixabay's relay without wrangler, beside the other six.
 *
 * This shim serves this store's own bundle — the same `node:http` glue as the others, which is the local harness's code
 * rather than a store's. It is the first one that needs a secret, so `PIXABAY_API_KEY` is passed through and **never**
 * printed: a shim that echoes a key into a log is a leak in a harness.
 *
 *   npx esbuild providers/pixabay/relay.ts --bundle --platform=neutral --format=esm \
 *     --outfile=.plugins/AmbientCG/.cache/relay/pixabay-worker.mjs
 *   PIXABAY_API_KEY=… RELAY_PORT=8810 MATERIAL_HOST=pixabay-materials.fixture-plugins.com \
 *     node .plugins/AmbientCG/providers/pixabay/dev.mjs
 */
import fs from "node:fs";
import path from "node:path";

// A shim answers with whatever the last build said, which makes a stale bundle invisible. A bundle older than this store's
// own sources stops the shim instead of lying through it.
const here = import.meta.dirname;
const bundle = path.join(here, "../../.cache/relay/pixabay-worker.mjs");
const newest = Math.max(
  ...fs
    .readdirSync(here)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => fs.statSync(path.join(here, name)).mtimeMs),
);
if (!fs.existsSync(bundle)) {
  console.error("providers/pixabay/dev.mjs: no bundle at .cache/relay/pixabay-worker.mjs — build it first:");
  console.error(
    "  npx esbuild providers/pixabay/relay.ts --bundle --platform=neutral --format=esm --outfile=.cache/relay/pixabay-worker.mjs",
  );
  process.exit(1);
}
if (fs.statSync(bundle).mtimeMs < newest) {
  console.error(
    "providers/pixabay/dev.mjs: the bundle is older than providers/pixabay/*.ts, so it would answer with old code — rebuild it.",
  );
  process.exit(1);
}

const { createServer } = await import("node:http");
const { default: worker } = await import("../../.cache/relay/pixabay-worker.mjs");

const port = Number(process.env.RELAY_PORT ?? "8810") || 8810;

createServer(async (request, response) => {
  const host = request.headers["x-relay-host"] ?? request.headers.host ?? `127.0.0.1:${port}`;
  const url = `http://${host}${request.url ?? "/"}`;
  try {
    const answer = await worker.fetch(new Request(url, { method: request.method, headers: request.headers }), {
      MATERIAL_HOST: process.env.MATERIAL_HOST,
      PER_MINUTE: process.env.PER_MINUTE,
      PIXABAY_API_KEY: process.env.PIXABAY_API_KEY,
    });
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  } catch (error) {
    response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Pixabay relay on http://127.0.0.1:${port} — send a Host header naming the declared host`);
  // A sentence, never the value.
  console.log(
    process.env.PIXABAY_API_KEY
      ? "Pixabay API key: set (from PIXABAY_API_KEY)"
      : "Pixabay API key: NOT SET — every request will answer with a sentence naming PIXABAY_API_KEY",
  );
});
