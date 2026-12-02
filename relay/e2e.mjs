/**
 * FX07 — the relay, end to end, against a running instance (`node relay/dev.mjs` or `wrangler dev`).
 *
 * Every check is a real HTTP request to the real handler: search → detail → both images → the card preview, the
 * refusals, the cache header and the per-client cap. Images are measured by their own headers, not by eye, and the
 * script exits non-zero if anything fails.
 *
 *   node relay/e2e.mjs [baseUrl]
 *
 * The last check spends the per-client budget on purpose, so a second run within the same minute would 429 from its first
 * request onward (ten cascading failures that look like ten bugs). The script therefore waits out any `retry-after` the
 * relay reports before it starts, once, for at most a minute and a half.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:8787";
const MATERIAL = process.env.MATERIAL_HOST ?? "ambientcg-materials.penteract.example";
const SKY = process.env.SKY_HOST ?? "ambientcg-skyboxes.penteract.example";

let failures = 0;
const results = [];

const check = (ok, label, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  results.push(`${label}=${ok ? "ok" : "fail"}`);
  if (!ok) failures += 1;
};

const ask = (host, path, init = {}) =>
  fetch(`${BASE}${path}`, { ...init, headers: { ...(init.headers ?? {}), "x-relay-host": host } });

const dims = (bytes) => {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { format: "png", width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 9 < bytes.length) {
      const marker = bytes[at + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return { format: "jpeg", height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
      }
      at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    }
  }
  return { format: "unknown", width: 0, height: 0 };
};

// A spent bucket is state, not a defect: wait it out before the first real check. `/v1/health` is deliberately not
// rate-limited (it is how a client asks whether the relay is alive at all), so the probe has to touch a counted route.
{
  const probe = await ask(MATERIAL, "/v1/search?q=");
  if (probe.status === 429) {
    const wait = Math.min(Number(probe.headers.get("retry-after") ?? 60) || 60, 90) + 1;
    console.log(`waiting ${wait}s — the previous run spent the per-client budget`);
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  }
}

const json = async (host, path, init) => {
  const response = await ask(host, path, init);
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { response, body };
};

const image = async (host, path) => {
  const response = await ask(host, path);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { response, bytes, ...dims(bytes) };
};

// 1. Health, with the snapshot's own counts and aggregate-only usage.
{
  const { response, body } = await json(MATERIAL, "/v1/health");
  check(
    response.status === 200 && body?.catalogue?.count === 2047 && body?.kind === "material" && body?.usage,
    "health",
    `status=${response.status} count=${body?.catalogue?.count} kind=${body?.kind} generatedAt=${body?.catalogue?.generatedAt}`,
  );
}

// 2. Search: a card, CORS, the cache header and the card's own preview path.
let wood = [];
{
  const { response, body } = await json(MATERIAL, "/v1/search?q=wood");
  wood = (body?.assets ?? []).map((asset) => asset.id);
  check(
    response.status === 200 &&
      response.headers.get("access-control-allow-origin") === "*" &&
      body.assets.length === 24 &&
      body.total > 24 &&
      body.assets.every((asset) => asset.image?.endsWith("/preview.png") && asset.subtitle),
    "search",
    `status=${response.status} total=${body?.total} page=${body?.assets?.length} first=${body?.assets?.[0]?.id}/${body?.assets?.[0]?.subtitle} cors=${response.headers.get("access-control-allow-origin")} cache-control=${response.headers.get("cache-control")}`,
  );
  const again = await ask(MATERIAL, "/v1/search?q=wood");
  check(again.headers.get("x-relay-cache") === "hit", "cache-hit", `header=${again.headers.get("x-relay-cache")}`);
}

// 3. Two queries differ; a facet narrows and every card carries it.
{
  const { body: metal } = await json(MATERIAL, "/v1/search?q=metal");
  const metalIds = (metal?.assets ?? []).map((asset) => asset.id);
  check(metalIds.length === 24 && metalIds.every((id) => !wood.includes(id)), "two-queries", `metal=${metalIds?.length} overlap=${metalIds.filter((id) => wood.includes(id)).length}`);
  const { body: bricks } = await json(MATERIAL, "/v1/search?q=&category=Bricks");
  // A card's subtitle is `category · licence · size` (`Bricks · CC0 · 1K`), so this asserts the shape rather than the bare
  // word it used to be. Asserting `subtitle === "Bricks"` was a check that had quietly rotted into a red herring: the
  // facet itself was fine, every card carried `Bricks · CC0 · 1K`, and the only thing wrong was the expectation.
  const subtitles = new Set((bricks?.assets ?? []).map((asset) => asset.subtitle));
  const categories = new Set([...subtitles].map((subtitle) => String(subtitle).split(" · ")[0]));
  check(
    bricks?.assets?.length > 0 && categories.size === 1 && categories.has("Bricks"),
    "facet",
    `category=Bricks total=${bricks?.total} page=${bricks?.assets?.length} subtitles=${[...subtitles].join(",")}`,
  );
}

// 4. Detail.
{
  const { response, body } = await json(MATERIAL, "/v1/assets/Bricks113A");
  check(
    response.status === 200 && body?.id === "Bricks113A" && body?.subtitle === "Bricks · CC0 · 1K" && body?.generatedAt,
    "detail",
    `status=${response.status} title=${body?.title} tags=${(body?.tags ?? []).join(",")}`,
  );
}

// 5. The material image: a real 1024 px JPEG the editor would accept.
let materialId = wood[0] ?? "Bricks113A";
{
  const img = await image(MATERIAL, `/v1/assets/${materialId}/material.jpg`);
  check(
    img.response.status === 200 &&
      img.format === "jpeg" &&
      img.width === 1024 &&
      img.height === 1024 &&
      img.bytes.length <= 2 * 1024 * 1024 &&
      img.response.headers.get("content-type") === "image/jpeg" &&
      img.response.headers.get("access-control-allow-origin") === "*",
    "material.jpg",
    `id=${materialId} status=${img.response.status} ${img.width}x${img.height} ${img.bytes.length}B type=${img.response.headers.get("content-type")}`,
  );
}

// 6. The sky image: 2048×1024, under 2.5 MB.
{
  const { body } = await json(SKY, "/v1/search?q=sky");
  const skyId = body?.assets?.[0]?.id ?? "DaySkyHDRI029A";
  const img = await image(SKY, `/v1/assets/${skyId}/sky.jpg`);
  check(
    img.response.status === 200 &&
      img.format === "jpeg" &&
      img.width === 2048 &&
      img.height === 1024 &&
      img.bytes.length <= 2.5 * 1024 * 1024,
    "sky.jpg",
    `id=${skyId} status=${img.response.status} ${img.width}x${img.height} ${img.bytes.length}B type=${img.response.headers.get("content-type")}`,
  );
}

// 7. The card preview: 256 px, small enough for a grid.
{
  const img = await image(MATERIAL, `/v1/assets/${materialId}/preview.png`);
  check(
    img.response.status === 200 && img.format === "png" && img.width === 256 && img.bytes.length <= 512 * 1024,
    "preview.png",
    `id=${materialId} status=${img.response.status} ${img.width}x${img.height} ${img.bytes.length}B`,
  );
}

// 8. Refusals, each with a sentence.
{
  const wrongFile = await json(MATERIAL, `/v1/assets/${materialId}/colour.png`);
  const wrongHost = await json(MATERIAL, `/v1/assets/${materialId}/sky.jpg`);
  const unknownStore = await json("nope.penteract.example", "/v1/search");
  const posted = await ask(MATERIAL, "/v1/search", { method: "POST" });
  check(
    wrongFile.response.status === 404 &&
      wrongHost.response.status === 404 &&
      unknownStore.response.status === 404 &&
      posted.status === 405,
    "refusals",
    `file=${wrongFile.response.status} wrongHost=${wrongHost.response.status} unknownStore=${unknownStore.response.status} post=${posted.status}`,
  );
}

// 9. An image is reused from the cache, so a second import of the same material costs nothing upstream.
{
  const first = await image(MATERIAL, `/v1/assets/${materialId}/material.jpg`);
  const second = await image(MATERIAL, `/v1/assets/${materialId}/material.jpg`);
  check(
    first.response.status === 200 && second.response.status === 200 && second.response.headers.get("x-relay-cache") === "hit",
    "image-cached",
    `first=${first.response.headers.get("x-relay-cache") ?? "miss"} second=${second.response.headers.get("x-relay-cache")} bytes=${second.bytes.length}`,
  );
}

// 10. The per-client cap, last: search until it answers 429.
{
  let allowed = 0;
  let limited = 0;
  let retryAfter = "";
  for (let index = 0; index < 80; index += 1) {
    const { response } = await json(SKY, `/v1/search?q=dawn&page=${index + 1}`);
    if (response.status === 429) {
      limited += 1;
      retryAfter = response.headers.get("retry-after") ?? "";
      break;
    }
    allowed += 1;
  }
  check(limited === 1 && allowed <= 30, "rate-limit", `allowed=${allowed} then 429 retry-after=${retryAfter}`);
}

console.log(`E2E ${results.join(" ")}`);
console.log(`E2E_RESULT failures=${failures}`);
process.exit(failures ? 1 : 0);
