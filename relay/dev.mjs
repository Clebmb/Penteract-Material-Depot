/**
 * FX07 — the relay without wrangler, so the end-to-end curls run on any machine.
 *
 *   npx esbuild relay/src/index.ts --bundle --platform=neutral --format=esm \
 *     --outfile=.cache/relay/worker.mjs && node relay/dev.mjs
 *
 * The Worker's own `fetch` is the only code that runs; this file only translates `node:http` to a `Request` and back.
 * The `Host` header decides which store answers, exactly as it does in production, so curl can talk to 127.0.0.1 while
 * naming either declared host.
 */
import { createServer } from "node:http";
import worker from "../.cache/relay/worker.mjs";

// `RELAY_PORT`, not `PORT`: an unrelated `PORT=0` in the environment silently asked for a random port once.
const port = Number(process.env.RELAY_PORT ?? "8787") || 8787;

createServer(async (request, response) => {
  // `x-relay-host` is this shim's own convenience: fetch cannot always set `Host`, and the Worker only ever reads the
  // hostname out of the URL. Production never sees this header.
  const host = request.headers["x-relay-host"] ?? request.headers.host ?? `127.0.0.1:${port}`;
  const url = `http://${host}${request.url ?? "/"}`;
  try {
    const answer = await worker.fetch(new Request(url, { method: request.method, headers: request.headers }), {
      MATERIAL_HOST: process.env.MATERIAL_HOST,
      SKY_HOST: process.env.SKY_HOST,
      PER_MINUTE: process.env.PER_MINUTE,
    });
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  } catch (error) {
    response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`relay on http://127.0.0.1:${port} — send a Host header naming either declared host`);
});
